import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runAgentTurn } from '../src/agent/agent.js';
import type { ToolContext } from '../src/agent/tools.js';
import type { Db } from '../src/db.js';
import { freshDb, lastToolResults, msg, NOW, ScriptedLlm, seedDealer, text, thinking, toolUse, TZ } from './helpers.js';

let db: Db;
let ctx: ToolContext;
const opts = { model: 'claude-opus-5-5', effort: 'low' as const };

beforeAll(async () => {
  db = await freshDb();
  const d = await seedDealer(db);
  const { rows: [cu] } = await db.query(`insert into customers (dealership_id, phone, name) values ($1, '923001234567', null) returning id, phone, name`, [d.id]);
  const { rows: [c] } = await db.query(`insert into conversations (dealership_id, customer_id, channel) values ($1, $2, 'whatsapp') returning id`, [d.id, cu.id]);
  ctx = { db, dealer: { id: d.id, name: 'Metro Motors', timezone: TZ, settings: d.settings }, conversationId: c.id, customer: cu, channel: 'whatsapp', now: NOW };
});
afterAll(() => db.end());

describe('runAgentTurn', () => {
  it('checks availability, then books on a later turn with append-only history', async () => {
    const llm = new ScriptedLlm([
      () => msg([thinking(), toolUse('check_availability', { date: '2026-12-01', service_id: 'periodic' })], 'tool_use'),
      (p) => {
        const [r] = lastToolResults(p);
        const parsed = JSON.parse(r.content);
        expect(parsed.status).toBe('open');
        expect(parsed.slots).toContain('10:00');
        return msg([thinking(), text('Kal 10:00 AM ya 11:30 AM available hai. Kaunsa time?')]);
      }
    ]);
    const t1 = await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'Corolla ki 40k service karwani hai kal' });
    expect(t1.reply).toMatch(/10:00/);
    expect(t1.history).toHaveLength(4); // user, assistant(tool_use), user(tool_result), assistant(text)

    // request shape: system cached, tools strict, effort passed through
    const req = llm.calls[0];
    expect(req.model).toBe('claude-opus-5-5');
    expect(req.output_config?.effort).toBe('low');
    expect(Array.isArray(req.system) && req.system[0].cache_control).toBeTruthy();
    expect(req.tools?.every((t) => 'strict' in t && t.strict)).toBe(true);
    const firstUser = JSON.stringify(req.messages[0]);
    expect(firstUser).toContain('Monday 30 November 2026, 09:00');
    expect(firstUser).toContain('923001234567');

    const llm2 = new ScriptedLlm([
      () => msg([thinking(), toolUse('book_appointment', { service_id: 'periodic', vehicle: 'Toyota Corolla 2021', date: '2026-12-01', time: '10:00', customer_name: 'Ahmed Raza' })], 'tool_use'),
      (p) => {
        const r = JSON.parse(lastToolResults(p)[0].content);
        expect(r.booked).toBe(true);
        return msg([text(`Booking confirm! Ref ${r.reference}`)]);
      }
    ]);
    const t2 = await runAgentTurn({ llm: llm2, opts, ctx, history: t1.history, customerText: 'Haan 10 baje, naam Ahmed Raza' });
    // earlier turns are sent back byte-for-byte (thinking blocks included)
    expect(JSON.stringify(llm2.calls[0].messages.slice(0, 4))).toBe(JSON.stringify(t1.history));
    expect(t2.events[0]).toMatchObject({ type: 'booked' });
    const { rows } = await db.query('select * from appointments where conversation_id = $1', [ctx.conversationId]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ service_id: 'periodic', customer_name: 'Ahmed Raza', status: 'booked', duration_min: 120 });
    expect(new Date(rows[0].starts_at).toISOString()).toBe('2026-12-01T05:00:00.000Z'); // 10:00 Karachi
    expect(t2.reply).toContain(rows[0].ref);
  });

  it('rejects a booking for a slot that is not available and returns open slots', async () => {
    const llm = new ScriptedLlm([
      () => msg([toolUse('book_appointment', { service_id: 'oil', vehicle: 'Civic', date: '2026-12-06', time: '10:00', customer_name: 'Sara' })], 'tool_use'),
      (p) => {
        const [r] = lastToolResults(p);
        expect(r.is_error).toBe(true);
        expect(r.content).toMatch(/no longer available/);
        return msg([text("Sorry, we're closed on Sunday. Monday?")]);
      }
    ]);
    const t = await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'oil change sunday 10am' });
    expect(t.events).toHaveLength(0);
  });

  it('returns validation errors for unknown services instead of throwing', async () => {
    const llm = new ScriptedLlm([
      () => msg([toolUse('check_availability', { date: '2026-12-01', service_id: 'engine-swap' })], 'tool_use'),
      (p) => {
        expect(lastToolResults(p)[0].content).toMatch(/Unknown service_id/);
        return msg([text('An advisor will confirm that one.')]);
      }
    ]);
    await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'engine swap' });
  });

  it('runs parallel tool calls and returns all results in one message', async () => {
    const llm = new ScriptedLlm([
      () => msg([toolUse('check_availability', { date: '2026-12-01', service_id: 'oil' }), toolUse('check_availability', { date: '2026-12-02', service_id: 'oil' })], 'tool_use'),
      (p) => { expect(lastToolResults(p)).toHaveLength(2); return msg([text('ok')]); }
    ]);
    await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'tue or wed?' });
  });

  it('creates sales leads with a test drive time', async () => {
    const llm = new ScriptedLlm([
      () => msg([toolUse('create_sales_lead', { model: 'Sportage 2026', customer_name: 'Bilal', test_drive_date: '2026-12-05', test_drive_time: '17:00', budget: null, trade_in: true, notes: null })], 'tool_use'),
      () => msg([text('A sales consultant will call you shortly.')])
    ]);
    const t = await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'Sportage test drive saturday 5pm' });
    expect(t.events[0].type).toBe('lead');
    const { rows } = await db.query('select * from leads');
    expect(rows[0]).toMatchObject({ model: 'Sportage 2026', stage: 'test_drive', trade_in: true });
  });

  it('looks up job status by plate, hiding the amount from non-owners', async () => {
    await db.query(`insert into jobs (dealership_id, plate, customer_phone, vehicle, stage, amount) values ($1, 'LEA 1234', '923009999999', 'Fortuner', 'ready', 520)`, [ctx.dealer.id]);
    const llm = new ScriptedLlm([
      () => msg([toolUse('lookup_job_status', { reference_or_plate: 'lea-1234'.replace('-', ' ') })], 'tool_use'),
      (p) => {
        const r = JSON.parse(lastToolResults(p)[0].content);
        expect(r).toMatchObject({ found: true, stage: 'ready', vehicle: 'Fortuner' });
        expect(r.amount).toBeUndefined();
        return msg([text('It is ready!')]);
      }
    ]);
    await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'is LEA 1234 ready' });
  });

  it('hands off to staff and marks the conversation', async () => {
    const llm = new ScriptedLlm([
      () => msg([toolUse('handoff_to_staff', { reason: 'warranty claim' })], 'tool_use'),
      () => msg([text('An advisor will call you within 15 minutes.')])
    ]);
    const t = await runAgentTurn({ llm, opts, ctx, history: [], customerText: 'I want the manager' });
    expect(t.events[0]).toMatchObject({ type: 'handoff', reason: 'warranty claim' });
    const { rows } = await db.query('select status from conversations where id = $1', [ctx.conversationId]);
    expect(rows[0].status).toBe('staff');
    await db.query(`update conversations set status = 'ai' where id = $1`, [ctx.conversationId]);
  });

  it('handles refusals and cut-off tool calls without leaving invalid history', async () => {
    const refused = await runAgentTurn({ llm: new ScriptedLlm([() => msg([], 'refusal')]), opts, ctx, history: [], customerText: 'x' });
    expect(refused.refused).toBe(true);
    expect(refused.events[0].type).toBe('handoff');

    const cut = await runAgentTurn({ llm: new ScriptedLlm([() => msg([toolUse('book_appointment', { service_id: 'oil' })], 'max_tokens')]), opts, ctx, history: [], customerText: 'book' });
    const last = cut.history[cut.history.length - 1];
    expect(last.role).toBe('user');
    expect(JSON.stringify(last.content)).toContain('tool_result');
    const { rows } = await db.query(`select count(*)::int as n from appointments where service_id = 'oil'`);
    expect(rows[0].n).toBe(0);
  });
});
