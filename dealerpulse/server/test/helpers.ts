import type Anthropic from '@anthropic-ai/sdk';
import { createHmac } from 'node:crypto';
import { DateTime } from 'luxon';
import type { Llm, LlmMessage, LlmParams } from '../src/agent/llm.js';
import { hashPassword } from '../src/auth.js';
import { createPool, migrate, type Db } from '../src/db.js';
import { defaultSettings, type Settings } from '../src/settings.js';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost/dealerpulse_test?host=/tmp&port=55432';

export async function freshDb(): Promise<Db> {
  const db = createPool(TEST_DB);
  await db.query('drop schema if exists public cascade; create schema public;');
  await migrate(db);
  return db;
}

export const TZ = 'Asia/Karachi';
/** Fixed "now": Monday 30 Nov 2026, 09:00 in Karachi. */
export const NOW = DateTime.fromISO('2026-11-30T09:00', { zone: TZ });

export async function seedDealer(db: Db, opts: { slug?: string; wa?: string | null; settings?: Partial<Settings>; email?: string } = {}) {
  const settings = { ...defaultSettings(), ...opts.settings };
  const { rows: [d] } = await db.query(
    `insert into dealerships (slug, name, timezone, settings, whatsapp_phone_number_id) values ($1, $2, $3, $4, $5) returning id`,
    [opts.slug ?? 'metro', 'Metro Motors', TZ, JSON.stringify(settings), opts.wa === undefined ? 'PNID1' : opts.wa]);
  const email = opts.email ?? `admin-${opts.slug ?? 'metro'}@example.com`;
  await db.query(`insert into users (dealership_id, email, name, password_hash) values ($1, $2, 'Admin', $3)`, [d.id, email, await hashPassword('secret123')]);
  return { id: d.id as string, email, password: 'secret123', settings };
}

type Block = Anthropic.Beta.Messages.BetaContentBlock;
let n = 0;
export function msg(content: Block[], stop_reason: LlmMessage['stop_reason'] = 'end_turn'): LlmMessage {
  return {
    id: 'msg_' + ++n, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content, stop_reason, stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 }
  } as unknown as LlmMessage;
}
export const text = (t: string) => ({ type: 'text', text: t, citations: null }) as unknown as Block;
export const thinking = () => ({ type: 'thinking', thinking: '', signature: 'sig' + n }) as unknown as Block;
export const toolUse = (name: string, input: unknown, id = 'tu_' + ++n) => ({ type: 'tool_use', id, name, input }) as unknown as Block;

/** Fake Claude: each call pops the next scripted step; records every request. */
export class ScriptedLlm implements Llm {
  calls: LlmParams[] = [];
  constructor(private steps: ((p: LlmParams) => LlmMessage)[]) {}
  push(...s: ((p: LlmParams) => LlmMessage)[]) { this.steps.push(...s); }
  async create(p: LlmParams) {
    this.calls.push(structuredClone(p));
    const step = this.steps.shift();
    if (!step) throw new Error('ScriptedLlm: no more steps');
    return step(p);
  }
}

export function lastToolResults(p: LlmParams): { tool_use_id: string; content: string; is_error?: boolean }[] {
  const last = p.messages[p.messages.length - 1];
  return (Array.isArray(last.content) ? last.content : []).filter((b) => b.type === 'tool_result') as never;
}

export function sign(body: string, secret: string) {
  return 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
}

export function waPayload(from: string, text: string, id: string, phoneNumberId = 'PNID1', name = 'Ahmed') {
  return {
    object: 'whatsapp_business_account',
    entry: [{ id: 'WABA', changes: [{ field: 'messages', value: {
      messaging_product: 'whatsapp', metadata: { display_phone_number: '15550100', phone_number_id: phoneNumberId },
      contacts: [{ wa_id: from, profile: { name } }],
      messages: [{ from, id, timestamp: String(Math.floor(NOW.toSeconds())), type: 'text', text: { body: text } }]
    } }] }]
  };
}
