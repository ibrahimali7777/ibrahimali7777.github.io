import type { Content, GenerateContentParameters, Part } from '@google/genai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClaudeEngine } from '../src/agent/agent.js';
import { createGeminiEngine, GEMINI_FUNCTIONS, type GeminiClient } from '../src/agent/gemini.js';
import type { ToolContext } from '../src/agent/tools.js';
import { LogSender } from '../src/channels/sender.js';
import type { Db } from '../src/db.js';
import { handleInbound, loadDealer } from '../src/inbound.js';
import { freshDb, msg, NOW, ScriptedLlm, seedDealer, text, TZ } from './helpers.js';

class ScriptedGemini implements GeminiClient {
  calls: GenerateContentParameters[] = [];
  constructor(private steps: ((p: GenerateContentParameters) => { candidates?: { content?: Content; finishReason?: string }[]; promptFeedback?: { blockReason?: string } })[]) {}
  async generateContent(p: GenerateContentParameters) {
    this.calls.push(structuredClone(p));
    const step = this.steps.shift();
    if (!step) throw new Error('no more steps');
    return step(p) as never;
  }
}
const model = (...parts: Part[]) => ({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] });
const call = (name: string, args: Record<string, unknown>, id = 'call_' + name) => ({ functionCall: { id, name, args }, thoughtSignature: 'sig-' + name });
const lastResponses = (p: GenerateContentParameters) => ((p.contents as Content[]).at(-1)!.parts ?? []).map((x) => x.functionResponse!);

let db: Db;
let ctx: ToolContext;

beforeAll(async () => {
  db = await freshDb();
  const d = await seedDealer(db);
  const { rows: [cu] } = await db.query(`insert into customers (dealership_id, phone) values ($1, '971500000001') returning id, phone, name`, [d.id]);
  const { rows: [c] } = await db.query(`insert into conversations (dealership_id, customer_id, channel, llm_provider) values ($1, $2, 'whatsapp', 'gemini') returning id`, [d.id, cu.id]);
  ctx = { db, dealer: { id: d.id, name: 'Metro Motors', timezone: TZ, settings: d.settings }, conversationId: c.id, customer: cu, channel: 'whatsapp', now: NOW };
});
afterAll(() => db.end());

describe('Gemini engine', () => {
  it('declares the same tools with JSON schemas', () => {
    expect(GEMINI_FUNCTIONS.map((f) => f.name)).toEqual(['check_availability', 'book_appointment', 'lookup_job_status', 'create_sales_lead', 'handoff_to_staff']);
    expect(GEMINI_FUNCTIONS[0].parametersJsonSchema).toMatchObject({ type: 'object', required: ['date', 'service_id'] });
  });

  it('checks availability and books, sending model turns back unchanged', async () => {
    const g = new ScriptedGemini([
      () => model(call('check_availability', { date: '2026-12-01', service_id: 'ac' })),
      (p) => {
        const [r] = lastResponses(p);
        expect(r).toMatchObject({ id: 'call_check_availability', name: 'check_availability', response: { status: 'open' } });
        return model({ text: 'المواعيد المتاحة بكرة: 10:00 ص أو 11:30 ص' });
      }
    ]);
    const engine = createGeminiEngine(g, 'gemini-test');
    const t1 = await engine.runTurn({ ctx, history: [], customerText: 'المكيف ما يبرد في الكامري، أبي موعد بكرة' });
    expect(t1.reply).toMatch(/10:00/);
    const req = g.calls[0];
    expect(req.model).toBe('gemini-test');
    expect(String(req.config?.systemInstruction)).toContain('Service menu');
    expect(JSON.stringify(req.contents)).toContain('Monday 30 November 2026, 09:00');

    const g2 = new ScriptedGemini([
      () => model(call('book_appointment', { service_id: 'ac', vehicle: 'Camry 2020', date: '2026-12-01', time: '10:00', customer_name: 'Khalid' })),
      (p) => model({ text: 'تم الحجز! رقم المرجع ' + (lastResponses(p)[0].response as { reference: string }).reference })
    ]);
    const t2 = await createGeminiEngine(g2, 'gemini-test').runTurn({ ctx, history: t1.history, customerText: 'نعم 10' });
    expect(JSON.stringify((g2.calls[0].contents as Content[]).slice(0, 4))).toBe(JSON.stringify(t1.history)); // thought signatures preserved
    expect(t2.events[0]).toMatchObject({ type: 'booked' });
    const { rows } = await db.query(`select * from appointments where conversation_id = $1`, [ctx.conversationId]);
    expect(rows[0]).toMatchObject({ service_id: 'ac', customer_name: 'Khalid', vehicle: 'Camry 2020' });
    expect(t2.reply).toContain(rows[0].ref);
  });

  it('returns tool errors as function responses', async () => {
    const g = new ScriptedGemini([
      () => model(call('check_availability', { date: '2026-12-01', service_id: 'nope' })),
      (p) => { expect(lastResponses(p)[0].response).toHaveProperty('error'); return model({ text: 'An advisor will confirm.' }); }
    ]);
    await createGeminiEngine(g, 'm').runTurn({ ctx, history: [], customerText: 'x' });
  });

  it('falls back politely and hands off when blocked or empty', async () => {
    const blocked = await createGeminiEngine(new ScriptedGemini([() => ({ promptFeedback: { blockReason: 'SAFETY' } })]), 'm').runTurn({ ctx, history: [], customerText: 'hello there' });
    expect(blocked.refused).toBe(true);
    expect(blocked.events[0].type).toBe('handoff');
    expect((blocked.history.at(-1) as Content).role).toBe('model');
  });
});

describe('switching engines', () => {
  it('starts a fresh AI history when the provider changes, and passes on staff replies', async () => {
    const dealer = (await loadDealer(db, { slug: 'metro' }))!;
    const sender = new LogSender();
    const claude = new ScriptedLlm([() => msg([text('Hi from Claude')])]);
    await handleInbound({ db, sender, engine: createClaudeEngine(claude, { model: 'claude-opus-5-5', effort: 'low' }), now: () => NOW },
      { dealer, channel: 'whatsapp', from: '971500000009', name: 'Sara', text: 'hi', externalId: 'w1' });
    const { rows: [c] } = await db.query(`select c.id, c.llm_provider from conversations c join customers cu on cu.id = c.customer_id where cu.phone = '971500000009'`);
    expect(c.llm_provider).toBe('claude');
    await db.query(`insert into messages (conversation_id, role, text) values ($1, 'staff', 'We open at 8 tomorrow.')`, [c.id]);

    const g = new ScriptedGemini([() => model({ text: 'Hi from Gemini' })]);
    const r = await handleInbound({ db, sender, engine: createGeminiEngine(g, 'm'), now: () => NOW },
      { dealer, channel: 'whatsapp', from: '971500000009', name: 'Sara', text: 'ok thanks', externalId: 'w2' });
    expect(r.reply).toBe('Hi from Gemini');
    const sent = g.calls[0].contents as Content[];
    expect(sent).toHaveLength(1); // Claude history was not sent to Gemini
    expect(JSON.stringify(sent[0])).toContain('A staff member replied to the customer: \\"We open at 8 tomorrow.\\"');
    const { rows: [after] } = await db.query(`select llm_provider from conversations where id = $1`, [c.id]);
    expect(after.llm_provider).toBe('gemini');
  });
});
