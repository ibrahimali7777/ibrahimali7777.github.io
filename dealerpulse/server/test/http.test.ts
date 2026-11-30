import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClaudeEngine } from '../src/agent/agent.js';
import { buildApp } from '../src/app.js';
import { LogSender } from '../src/channels/sender.js';
import type { Db } from '../src/db.js';
import { freshDb, msg, NOW, ScriptedLlm, seedDealer, sign, text, toolUse, waPayload } from './helpers.js';

const SECRET = 'app-secret';
let db: Db;
let app: FastifyInstance;
let llm: ScriptedLlm;
let sender: LogSender;
let dealer: Awaited<ReturnType<typeof seedDealer>>;
let token: string;

beforeAll(async () => {
  db = await freshDb();
  dealer = await seedDealer(db);
  await seedDealer(db, { slug: 'other', wa: 'PNID2' });
  llm = new ScriptedLlm([]);
  sender = new LogSender();
  app = await buildApp({ db, engine: createClaudeEngine(llm, { model: 'claude-opus-5-5', effort: 'low' }), sender, jwtSecret: 'test', corsOrigins: ['http://localhost'], whatsapp: { verifyToken: 'vtok', appSecret: SECRET }, now: () => NOW });
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: dealer.email, password: dealer.password } });
  token = r.json().token;
});
afterAll(async () => { await app.close(); await db.end(); });

const auth = () => ({ authorization: `Bearer ${token}` });
async function postWa(payload: unknown, secret = SECRET) {
  const body = JSON.stringify(payload);
  return app.inject({ method: 'POST', url: '/webhooks/whatsapp', payload: body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body, secret) } });
}

describe('WhatsApp webhook', () => {
  it('answers the verification challenge only with the right token', async () => {
    const ok = await app.inject({ url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=vtok&hub.challenge=123' });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe('123');
    expect((await app.inject({ url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=1' })).statusCode).toBe(403);
  });

  it('rejects bad signatures', async () => {
    expect((await postWa(waPayload('923001112222', 'hi', 'wamid.0'), 'wrong')).statusCode).toBe(401);
  });

  it('replies through the agent, dedupes retries, and stops when staff take over', async () => {
    llm.push(() => msg([text('Hi Ahmed! How can I help?')]));
    const r = await postWa(waPayload('923001112222', 'Assalam o alaikum', 'wamid.1'));
    expect(r.statusCode).toBe(200);
    await app.drain();
    expect(sender.sent.at(-1)).toMatchObject({ target: { phoneNumberId: 'PNID1', to: '923001112222' }, text: 'Hi Ahmed! How can I help?' });

    // Meta retries the same message id: no second reply
    await postWa(waPayload('923001112222', 'Assalam o alaikum', 'wamid.1'));
    await app.drain();
    expect(sender.sent).toHaveLength(1);
    expect(llm.calls).toHaveLength(1);

    // second message continues the same conversation, sending history back
    llm.push(() => msg([toolUse('handoff_to_staff', { reason: 'complaint' })], 'tool_use'), () => msg([text('An advisor will call you.')]));
    await postWa(waPayload('923001112222', 'I have a complaint', 'wamid.2'));
    await app.drain();
    expect(llm.calls[1].messages.length).toBe(3);
    const { rows: convos } = await db.query(`select * from conversations where channel = 'whatsapp'`);
    expect(convos).toHaveLength(1);
    expect(convos[0]).toMatchObject({ status: 'staff', outcome: 'handoff', lang: 'en' });

    // staff mode: customer messages are stored, the AI stays quiet
    await postWa(waPayload('923001112222', 'hello?', 'wamid.3'));
    await app.drain();
    expect(llm.calls).toHaveLength(3);
    expect(sender.sent).toHaveLength(2);
    const { rows: m } = await db.query(`select role, text from messages where conversation_id = $1 order by seq`, [convos[0].id]);
    expect(m.map((x) => x.role)).toEqual(['customer', 'agent', 'customer', 'agent', 'customer']);
  });

  it('ignores messages for unknown numbers', async () => {
    await postWa(waPayload('923001112222', 'hi', 'wamid.9', 'UNKNOWN'));
    await app.drain();
    expect(llm.calls).toHaveLength(3);
  });
});

describe('public web chat', () => {
  it('runs the agent and returns the reply', async () => {
    llm.push(() => msg([text('Hello from the website!')]));
    const r = await app.inject({ method: 'POST', url: '/public/metro/chat', payload: { sessionId: '7f1c1d7e-1111-4a6b-9a7d-2b1f7d9c0a11', text: 'hi' } });
    expect(r.statusCode).toBe(200);
    expect(r.json().reply).toBe('Hello from the website!');
    expect((await app.inject({ method: 'POST', url: '/public/nope/chat', payload: { sessionId: '7f1c1d7e-1111-4a6b-9a7d-2b1f7d9c0a11', text: 'hi' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/public/metro/chat', payload: { sessionId: 'x', text: '' } })).statusCode).toBe(400);
  });
});

describe('dashboard API', () => {
  it('requires a valid login', async () => {
    expect((await app.inject({ url: '/api/me' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: dealer.email, password: 'nope' } })).statusCode).toBe(401);
    const me = await app.inject({ url: '/api/me', headers: auth() });
    expect(me.json().dealership).toMatchObject({ slug: 'metro', whatsappConnected: true });
  });

  it('reads and validates settings', async () => {
    const s = (await app.inject({ url: '/api/settings', headers: auth() })).json();
    expect(s.settings.services.length).toBeGreaterThan(3);
    const bad = await app.inject({ method: 'PUT', url: '/api/settings', headers: auth(), payload: { settings: { ...s.settings, bays: 0 } } });
    expect(bad.statusCode).toBe(400);
    const ok = await app.inject({ method: 'PUT', url: '/api/settings', headers: auth(), payload: { name: 'Metro Motors DHA', settings: { ...s.settings, currency: 'PKR' } } });
    expect(ok.json()).toMatchObject({ name: 'Metro Motors DHA', settings: { currency: 'PKR' } });
  });

  it('lists conversations with messages and lets staff reply and release', async () => {
    const list = (await app.inject({ url: '/api/conversations?withMessages=true&filter=handoff', headers: auth() })).json().conversations;
    expect(list).toHaveLength(1);
    expect(list[0].messages.length).toBe(5);
    const id = list[0].id;
    const r = await app.inject({ method: 'POST', url: `/api/conversations/${id}/reply`, headers: auth(), payload: { text: 'Hi, this is Kamran from service.' } });
    expect(r.json()).toEqual({ delivered: true });
    expect(sender.sent.at(-1)?.text).toBe('Hi, this is Kamran from service.');
    await app.inject({ method: 'POST', url: `/api/conversations/${id}/release`, headers: auth() });
    const one = (await app.inject({ url: `/api/conversations/${id}`, headers: auth() })).json();
    expect(one.status).toBe('ai');
    expect(one.messages.at(-1)).toMatchObject({ role: 'staff' });
    // other dealership can't see it
    const other = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'admin-other@example.com', password: 'secret123' } });
    expect((await app.inject({ url: `/api/conversations/${id}`, headers: { authorization: `Bearer ${other.json().token}` } })).statusCode).toBe(404);
  });

  it('moves an appointment to ready: syncs the job board and notifies the customer', async () => {
    const { rows: [cu] } = await db.query(`select id from customers where phone = '923001112222'`);
    const { rows: [a] } = await db.query(`insert into appointments (dealership_id, customer_id, ref, service_id, service_name, vehicle, customer_name, starts_at, duration_min, price_estimate)
      values ($1, $2, 'DP-55555', 'oil', 'Oil & filter change', 'Civic 2022', 'Ahmed', '2026-11-30T05:00:00Z', 45, 59) returning id`, [dealer.id, cu.id]);
    const list = (await app.inject({ url: '/api/appointments?from=2026-11-01T00:00:00Z', headers: auth() })).json().appointments;
    expect(list.some((x: { ref: string }) => x.ref === 'DP-55555')).toBe(true);
    await app.inject({ method: 'PATCH', url: `/api/appointments/${a.id}`, headers: auth(), payload: { status: 'in_service' } });
    const r = await app.inject({ method: 'PATCH', url: `/api/appointments/${a.id}`, headers: auth(), payload: { status: 'ready' } });
    expect(r.json().notified).toBe(true);
    expect(sender.sent.at(-1)?.text).toMatch(/Civic 2022 is ready for pickup \(ref DP-55555\)/);
    const { rows: jobs } = await db.query(`select * from jobs where ref = 'DP-55555'`);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ stage: 'ready', customer_phone: '923001112222' });
    expect((await app.inject({ method: 'PATCH', url: `/api/appointments/${a.id}`, headers: auth(), payload: { status: 'teleported' } })).statusCode).toBe(400);
  });

  it('updates lead stages and reports daily stats', async () => {
    const { rows: [l] } = await db.query(`insert into leads (dealership_id, model) values ($1, 'Tucson') returning id`, [dealer.id]);
    const r = await app.inject({ method: 'PATCH', url: `/api/leads/${l.id}`, headers: auth(), payload: { stage: 'won' } });
    expect(r.json().lead.stage).toBe('won');
    const stats = (await app.inject({ url: '/api/stats?days=7', headers: auth() })).json();
    expect(stats.days).toHaveLength(7);
    expect(stats.currency).toBe('PKR');
  });
});
