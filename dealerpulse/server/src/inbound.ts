import { DateTime } from 'luxon';
import { detectLang, FALLBACK_REPLY } from './agent/agent.js';
import type { AgentEngine } from './agent/engine.js';
import type { AgentEvent } from './agent/tools.js';
import type { Sender } from './channels/sender.js';
import type { Db } from './db.js';
import { SettingsSchema, type Settings } from './settings.js';

export interface Deps {
  db: Db;
  engine: AgentEngine;
  sender: Sender;
  now?: () => DateTime;
}

export interface DealerRow { id: string; slug: string; name: string; timezone: string; settings: Settings; whatsapp_phone_number_id: string | null }

export async function loadDealer(db: Db, by: { id?: string; slug?: string; phoneNumberId?: string }): Promise<DealerRow | null> {
  const [col, val] = by.id ? ['id', by.id] : by.slug ? ['slug', by.slug] : ['whatsapp_phone_number_id', by.phoneNumberId];
  const { rows } = await db.query(`select id, slug, name, timezone, settings, whatsapp_phone_number_id from dealerships where ${col} = $1`, [val]);
  if (!rows[0]) return null;
  return { ...rows[0], settings: SettingsSchema.parse(rows[0].settings) };
}

/** A conversation stays open for 24h after the last message (matches WhatsApp's service window). */
export const CONVERSATION_WINDOW_HOURS = 24;

const UNSUPPORTED: Record<string, string> = {
  en: "Sorry, I can only read text messages for now — could you type your question?",
  ur: 'Maazrat, abhi main sirf text message parh sakti hoon — kya aap apna sawal likh kar bhej sakte hain?',
  ar: 'عذراً، حالياً أقدر أقرأ الرسائل النصية فقط — ممكن تكتب سؤالك؟'
};

const INTENT: Record<AgentEvent['type'], string> = { booked: 'Service booking', lead: 'Sales / test drive', handoff: 'Needs staff', status: 'Is my car ready?' };

export interface InboundInput {
  dealer: DealerRow;
  channel: 'whatsapp' | 'web' | 'voice';
  from: string;
  name: string | null;
  text: string | null;
  externalId?: string | null;
}

export interface InboundResult { conversationId: string; reply: string | null; duplicate: boolean; events: AgentEvent[] }

export async function handleInbound(deps: Deps, input: InboundInput): Promise<InboundResult> {
  const { db } = deps;
  const now = deps.now ? deps.now() : DateTime.now();
  const { dealer } = input;

  const { rows: [customer] } = await db.query<{ id: string; phone: string; name: string | null }>(
    `insert into customers (dealership_id, phone, name) values ($1, $2, $3)
     on conflict (dealership_id, phone) do update set name = coalesce(customers.name, excluded.name)
     returning id, phone, name`, [dealer.id, input.from, input.name]);

  let { rows: [convo] } = await db.query(
    `select id from conversations where dealership_id = $1 and customer_id = $2 and channel = $3 and status <> 'closed'
       and last_message_at > $4 order by last_message_at desc limit 1`,
    [dealer.id, customer.id, input.channel, now.minus({ hours: CONVERSATION_WINDOW_HOURS }).toJSDate()]);
  if (!convo) {
    ({ rows: [convo] } = await db.query(
      `insert into conversations (dealership_id, customer_id, channel, lang, last_message_at) values ($1,$2,$3,$4,$5) returning id`,
      [dealer.id, customer.id, input.channel, detectLang(input.text ?? ''), now.toJSDate()]));
  }
  const conversationId: string = convo.id;

  // One turn at a time per conversation: customers often send several messages quickly.
  const lock = await db.connect();
  try {
    await lock.query('select pg_advisory_lock(hashtext($1))', [conversationId]);

    const ins = await db.query(
      `insert into messages (conversation_id, role, text, external_id, created_at) values ($1, 'customer', $2, $3, $4)
       on conflict (external_id) do nothing returning id`,
      [conversationId, input.text ?? `[${'unsupported message'}]`, input.externalId ?? null, now.toJSDate()]);
    if (!ins.rowCount) return { conversationId, reply: null, duplicate: true, events: [] };

    const { rows: [c] } = await db.query(`select status, lang, outcome, intent, summary, llm_history, llm_provider from conversations where id = $1`, [conversationId]);
    const lang = input.text ? detectLang(input.text) : c.lang;

    if (c.status === 'staff') {
      // A person has taken over — store the message and let staff reply from the dashboard.
      await db.query('update conversations set last_message_at = $2 where id = $1', [conversationId, now.toJSDate()]);
      return { conversationId, reply: null, duplicate: false, events: [] };
    }

    let reply: string;
    let events: AgentEvent[] = [];
    // Histories are provider-specific: if the AI engine changed, start the AI's memory fresh.
    let history: unknown[] = c.llm_provider === deps.engine.provider ? (c.llm_history as unknown[]) : [];

    // Tell the AI what staff said to the customer since its last reply.
    const { rows: staffMsgs } = await db.query<{ text: string }>(
      `select text from messages where conversation_id = $1 and role = 'staff'
         and seq > coalesce((select max(seq) from messages where conversation_id = $1 and role = 'agent'), 0) order by seq`, [conversationId]);
    const staffNote = staffMsgs.map((m) => `[A staff member replied to the customer: "${m.text}"]`).join('\n');

    if (!input.text) {
      reply = UNSUPPORTED[c.lang] ?? UNSUPPORTED.en;
    } else {
      try {
        const turn = await deps.engine.runTurn({
          history, customerText: staffNote ? `${staffNote}\n${input.text}` : input.text,
          ctx: { db, dealer, conversationId, customer, channel: input.channel, now }
        });
        reply = turn.reply;
        events = turn.events;
        history = turn.history;
      } catch (e) {
        console.error('[inbound] agent turn failed', e);
        reply = FALLBACK_REPLY[lang];
        events = [{ type: 'handoff', reason: 'assistant error', summary: 'Escalated to staff: the assistant hit an error.' }];
        // keep history valid for the next turn; the customer's words stay in the message log
        history = c.llm_provider === deps.engine.provider ? history : [];
      }
    }

    const last = events[events.length - 1];
    const priority = { answered: 0, lead: 1, booked: 2, handoff: 3 } as const;
    let outcome = c.outcome as keyof typeof priority;
    for (const ev of events) {
      const o = ev.type === 'status' ? 'answered' : ev.type;
      if (priority[o] >= priority[outcome]) outcome = o;
    }
    const handoff = events.some((e) => e.type === 'handoff');
    await db.query(
      `update conversations set llm_history = $2, lang = $3, outcome = $4, intent = coalesce($5, intent, 'General'), summary = coalesce($6, summary),
         status = case when $7 then 'staff' else status end, last_message_at = $8, llm_provider = $9 where id = $1`,
      [conversationId, JSON.stringify(history), lang, outcome, last ? INTENT[last.type] : null, last?.summary ?? null, handoff, now.toJSDate(), deps.engine.provider]);
    await db.query(`insert into messages (conversation_id, role, text, created_at) values ($1, 'agent', $2, $3)`, [conversationId, reply, now.plus({ milliseconds: 1 }).toJSDate()]);

    if (input.channel === 'whatsapp') {
      try {
        await deps.sender.sendText({ phoneNumberId: dealer.whatsapp_phone_number_id, to: input.from }, reply);
      } catch (e) {
        console.error('[inbound] failed to deliver reply', e);
        await db.query(`insert into messages (conversation_id, role, text) values ($1, 'system', $2)`, [conversationId, 'Reply could not be delivered: ' + (e as Error).message]);
      }
    }
    return { conversationId, reply, duplicate: false, events };
  } finally {
    await lock.query('select pg_advisory_unlock(hashtext($1))', [conversationId]).catch(() => {});
    lock.release();
  }
}
