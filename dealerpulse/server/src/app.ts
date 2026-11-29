import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { DateTime } from 'luxon';
import { z, ZodError } from 'zod';
import type { AgentOptions } from './agent/agent.js';
import type { Llm } from './agent/llm.js';
import { checkPassword, requireAuth, tokens } from './auth.js';
import type { Sender } from './channels/sender.js';
import { parseWebhook, verifySignature } from './channels/whatsapp.js';
import type { Db } from './db.js';
import { handleInbound, loadDealer } from './inbound.js';
import { SettingsSchema } from './settings.js';

export interface AppOptions {
  db: Db;
  llm: Llm;
  sender: Sender;
  agent: AgentOptions;
  jwtSecret: string;
  corsOrigins: string[];
  whatsapp: { verifyToken: string; appSecret: string };
  now?: () => DateTime;
  logger?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance { drain(): Promise<void> }
}

const APPT_STATUSES = ['booked', 'confirmed', 'in_service', 'ready', 'completed', 'cancelled', 'no_show'] as const;
const LEAD_STAGES = ['new', 'contacted', 'test_drive', 'negotiation', 'won', 'lost'] as const;
const JOB_STAGE: Record<string, string | undefined> = { in_service: 'in_service', ready: 'ready', completed: 'delivered' };

export async function buildApp(o: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: o.logger ?? false, bodyLimit: 1_000_000, trustProxy: true });
  const { db } = o;
  const deps = { db, llm: o.llm, sender: o.sender, agent: o.agent, now: o.now };
  const jwt = tokens(o.jwtSecret);
  const auth = requireAuth(jwt.verify);
  const now = () => (o.now ? o.now() : DateTime.now());

  await app.register(cors, { origin: o.corsOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  await app.register(rateLimit, { global: false });

  // Keep the raw body so the WhatsApp signature can be verified byte-for-byte.
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    (req as unknown as { rawBody: Buffer }).rawBody = body as Buffer;
    if (!(body as Buffer).length) return done(null, {});
    try { done(null, JSON.parse((body as Buffer).toString('utf8'))); } catch (e) { (e as { statusCode?: number }).statusCode = 400; done(e as Error, undefined); }
  });

  app.setErrorHandler((err: Error, req, reply) => {
    if (err instanceof ZodError) return reply.code(400).send({ error: 'Invalid request', issues: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? 'Internal error' : err.message });
  });

  // Background work started by webhooks; tests await it with app.drain().
  const pending = new Set<Promise<unknown>>();
  const track = (p: Promise<unknown>) => { pending.add(p); p.finally(() => pending.delete(p)); };
  app.decorate('drain', async () => { while (pending.size) await Promise.allSettled([...pending]); });

  app.get('/health', async () => {
    await db.query('select 1');
    return { ok: true };
  });

  // ---------------- WhatsApp webhook ----------------
  app.get('/webhooks/whatsapp', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    if (q['hub.mode'] === 'subscribe' && o.whatsapp.verifyToken && q['hub.verify_token'] === o.whatsapp.verifyToken) {
      return reply.type('text/plain').send(q['hub.challenge'] ?? '');
    }
    return reply.code(403).send({ error: 'Verification failed' });
  });

  app.post('/webhooks/whatsapp', async (req, reply) => {
    const raw = (req as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.from('');
    if (!verifySignature(raw, req.headers['x-hub-signature-256'] as string | undefined, o.whatsapp.appSecret)) {
      return reply.code(401).send({ error: 'Bad signature' });
    }
    // Acknowledge fast (Meta retries slow webhooks); process in the background.
    for (const m of parseWebhook(req.body)) {
      track((async () => {
        const dealer = await loadDealer(db, { phoneNumberId: m.phoneNumberId });
        if (!dealer) return req.log.warn({ phoneNumberId: m.phoneNumberId }, 'message for unknown WhatsApp number');
        await handleInbound(deps, { dealer, channel: 'whatsapp', from: m.from, name: m.name, text: m.text, externalId: 'wa:' + m.messageId });
      })().catch((e) => req.log.error(e, 'failed to handle WhatsApp message')));
    }
    return reply.code(200).send({ received: true });
  });

  // ---------------- Public website chat ----------------
  const ChatBody = z.object({ sessionId: z.string().uuid(), text: z.string().trim().min(1).max(1000), name: z.string().max(80).optional() });
  app.post('/public/:slug/chat', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const body = ChatBody.parse(req.body);
    const dealer = await loadDealer(db, { slug });
    if (!dealer) return reply.code(404).send({ error: 'Unknown dealership' });
    const r = await handleInbound(deps, { dealer, channel: 'web', from: 'web:' + body.sessionId, name: body.name ?? null, text: body.text });
    return { reply: r.reply, conversationId: r.conversationId, events: r.events.map((e) => ({ type: e.type, summary: e.summary })) };
  });

  // ---------------- Auth ----------------
  const Login = z.object({ email: z.string().email(), password: z.string().min(1) });
  app.post('/api/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { email, password } = Login.parse(req.body);
    const { rows: [u] } = await db.query('select id, dealership_id, password_hash, role, name, email from users where lower(email) = lower($1)', [email]);
    if (!u || !(await checkPassword(password, u.password_hash))) return reply.code(401).send({ error: 'Wrong email or password' });
    const token = await jwt.sign({ userId: u.id, dealershipId: u.dealership_id, role: u.role });
    return { token, user: { id: u.id, name: u.name, email: u.email, role: u.role } };
  });

  // ---------------- Dashboard API (signed in) ----------------
  app.register(async (api) => {
    api.addHook('preHandler', auth);
    const did = (req: { user?: { dealershipId: string } }) => req.user!.dealershipId;

    api.get('/api/me', async (req) => {
      const { rows: [u] } = await db.query('select id, name, email, role from users where id = $1', [req.user!.userId]);
      const d = await loadDealer(db, { id: did(req) });
      return { user: u, dealership: d && { id: d.id, slug: d.slug, name: d.name, timezone: d.timezone, whatsappConnected: !!d.whatsapp_phone_number_id } };
    });

    api.get('/api/settings', async (req) => {
      const d = (await loadDealer(db, { id: did(req) }))!;
      return { name: d.name, slug: d.slug, timezone: d.timezone, whatsappPhoneNumberId: d.whatsapp_phone_number_id, settings: d.settings };
    });

    const SettingsBody = z.object({
      name: z.string().min(1).max(120).optional(),
      timezone: z.string().refine((tz) => DateTime.now().setZone(tz).isValid, 'Unknown timezone').optional(),
      whatsappPhoneNumberId: z.string().max(40).nullable().optional(),
      settings: SettingsSchema.optional()
    });
    api.put('/api/settings', async (req, reply) => {
      if (req.user!.role !== 'admin') return reply.code(403).send({ error: 'Only admins can change settings' });
      const b = SettingsBody.parse(req.body);
      await db.query(
        `update dealerships set name = coalesce($2, name), timezone = coalesce($3, timezone), settings = coalesce($4, settings),
           whatsapp_phone_number_id = case when $5 then $6 else whatsapp_phone_number_id end where id = $1`,
        [did(req), b.name ?? null, b.timezone ?? null, b.settings ? JSON.stringify(b.settings) : null, b.whatsappPhoneNumberId !== undefined, b.whatsappPhoneNumberId ?? null]);
      const d = (await loadDealer(db, { id: did(req) }))!;
      return { name: d.name, slug: d.slug, timezone: d.timezone, whatsappPhoneNumberId: d.whatsapp_phone_number_id, settings: d.settings };
    });

    const convoSelect = `select c.id, c.channel, c.status, c.lang, c.intent, c.outcome, c.summary, c.vehicle, c.last_message_at, c.created_at,
        cu.name as customer_name, cu.phone as customer_phone,
        (select text from messages m where m.conversation_id = c.id order by seq desc limit 1) as last_text
      from conversations c join customers cu on cu.id = c.customer_id`;

    api.get('/api/conversations', async (req) => {
      const q = z.object({ filter: z.enum(['all', 'whatsapp', 'web', 'voice', 'booked', 'lead', 'handoff', 'staff']).default('all'), q: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(200).default(50), withMessages: z.coerce.boolean().default(false) }).parse(req.query);
      const params: unknown[] = [did(req)];
      let where = 'c.dealership_id = $1';
      if (['whatsapp', 'web', 'voice'].includes(q.filter)) { params.push(q.filter); where += ` and c.channel = $${params.length}`; }
      else if (q.filter === 'staff') where += ` and c.status = 'staff'`;
      else if (q.filter !== 'all') { params.push(q.filter); where += ` and c.outcome = $${params.length}`; }
      if (q.q) { params.push('%' + q.q + '%'); where += ` and (cu.name ilike $${params.length} or cu.phone ilike $${params.length} or c.vehicle ilike $${params.length} or c.summary ilike $${params.length})`; }
      params.push(q.limit);
      const { rows } = await db.query(`${convoSelect} where ${where} order by c.last_message_at desc limit $${params.length}`, params);
      if (q.withMessages && rows.length) {
        const { rows: msgs } = await db.query(`select conversation_id, role, text, created_at from messages where conversation_id = any($1) order by seq`, [rows.map((r) => r.id)]);
        for (const r of rows) r.messages = msgs.filter((m) => m.conversation_id === r.id).map(({ conversation_id: _c, ...m }) => m);
      }
      return { conversations: rows };
    });

    async function ownedConvo(req: { user?: { dealershipId: string } }, id: string) {
      const { rows: [c] } = await db.query(`${convoSelect} where c.id = $1 and c.dealership_id = $2`, [id, did(req)]);
      return c ?? null;
    }

    api.get('/api/conversations/:id', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const c = await ownedConvo(req, id);
      if (!c) return reply.code(404).send({ error: 'Not found' });
      const { rows: messages } = await db.query('select role, text, created_at from messages where conversation_id = $1 order by seq', [id]);
      return { ...c, messages };
    });

    api.post('/api/conversations/:id/reply', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { text } = z.object({ text: z.string().trim().min(1).max(4000) }).parse(req.body);
      const c = await ownedConvo(req, id);
      if (!c) return reply.code(404).send({ error: 'Not found' });
      const d = (await loadDealer(db, { id: did(req) }))!;
      let delivered = true;
      let error: string | undefined;
      if (c.channel === 'whatsapp') {
        try { await o.sender.sendText({ phoneNumberId: d.whatsapp_phone_number_id, to: c.customer_phone }, text); }
        catch (e) { delivered = false; error = (e as Error).message; }
      }
      // Staff replying takes the conversation over from the AI (and tells the AI what was said).
      await db.query(`insert into messages (conversation_id, role, text, created_at) values ($1, 'staff', $2, $3)`, [id, text, now().toJSDate()]);
      await db.query(`update conversations set status = 'staff', last_message_at = $3,
          llm_history = llm_history || jsonb_build_array(jsonb_build_object('role', 'user', 'content', $2::text)) where id = $1`,
        [id, `[Staff member replied to the customer: "${text}"]`, now().toJSDate()]);
      return { delivered, error };
    });

    api.post('/api/conversations/:id/release', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { rowCount } = await db.query(`update conversations set status = 'ai' where id = $1 and dealership_id = $2`, [id, did(req)]);
      if (!rowCount) return reply.code(404).send({ error: 'Not found' });
      return { status: 'ai' };
    });

    api.get('/api/appointments', async (req) => {
      const q = z.object({ from: z.string().datetime({ offset: true }).optional(), to: z.string().datetime({ offset: true }).optional() }).parse(req.query);
      const { rows } = await db.query(
        `select a.*, cu.phone as customer_phone from appointments a left join customers cu on cu.id = a.customer_id
          where a.dealership_id = $1 and a.starts_at >= coalesce($2::timestamptz, now() - interval '30 days') and a.starts_at < coalesce($3::timestamptz, now() + interval '60 days')
          order by a.starts_at`, [did(req), q.from ?? null, q.to ?? null]);
      return { appointments: rows };
    });

    api.patch('/api/appointments/:id', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { status } = z.object({ status: z.enum(APPT_STATUSES) }).parse(req.body);
      const { rows: [a] } = await db.query(
        `update appointments a set status = $3 from customers cu where a.id = $1 and a.dealership_id = $2 and cu.id = a.customer_id
         returning a.*, cu.phone as customer_phone`, [id, did(req), status]);
      if (!a) return reply.code(404).send({ error: 'Not found' });
      // Keep the workshop job board in sync so the agent can answer "is my car ready?".
      const stage = JOB_STAGE[status];
      if (stage) {
        const upd = await db.query(`update jobs set stage = $3, updated_at = now() where dealership_id = $1 and ref = $2`, [did(req), a.ref, stage]);
        if (!upd.rowCount) await db.query(`insert into jobs (dealership_id, ref, customer_phone, vehicle, stage, amount) values ($1,$2,$3,$4,$5,$6)`, [did(req), a.ref, a.customer_phone, a.vehicle, stage, a.price_estimate]);
      }
      let notified = false;
      if (status === 'ready' && a.customer_phone && !String(a.customer_phone).startsWith('web:')) {
        const d = (await loadDealer(db, { id: did(req) }))!;
        try {
          await o.sender.sendText({ phoneNumberId: d.whatsapp_phone_number_id, to: a.customer_phone }, `✅ Good news, ${a.customer_name}! Your ${a.vehicle} is ready for pickup (ref ${a.ref}). — ${d.name}`);
          notified = true;
        } catch (e) { req.log.warn(e, 'ready notification failed'); }
      }
      return { appointment: a, notified };
    });

    api.get('/api/leads', async (req) => {
      const { rows } = await db.query(
        `select l.*, cu.phone as customer_phone, coalesce(l.customer_name, cu.name) as customer_name from leads l left join customers cu on cu.id = l.customer_id
          where l.dealership_id = $1 order by l.created_at desc limit 200`, [did(req)]);
      return { leads: rows };
    });

    api.patch('/api/leads/:id', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { stage } = z.object({ stage: z.enum(LEAD_STAGES) }).parse(req.body);
      const { rows: [l] } = await db.query('update leads set stage = $3 where id = $1 and dealership_id = $2 returning *', [id, did(req), stage]);
      if (!l) return reply.code(404).send({ error: 'Not found' });
      return { lead: l };
    });

    const JobBody = z.object({
      ref: z.string().max(40).nullable().optional(), plate: z.string().max(20).nullable().optional(), customerPhone: z.string().max(30).nullable().optional(),
      vehicle: z.string().max(80).nullable().optional(), stage: z.enum(['waiting', 'in_service', 'waiting_parts', 'ready', 'delivered']),
      eta: z.string().datetime({ offset: true }).nullable().optional(), amount: z.number().nonnegative().nullable().optional(), note: z.string().max(300).nullable().optional()
    });
    api.get('/api/jobs', async (req) => ({ jobs: (await db.query(`select * from jobs where dealership_id = $1 and stage <> 'delivered' order by updated_at desc`, [did(req)])).rows }));
    api.post('/api/jobs', async (req) => {
      const b = JobBody.parse(req.body);
      const { rows: [j] } = await db.query(
        `insert into jobs (dealership_id, ref, plate, customer_phone, vehicle, stage, eta, amount, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [did(req), b.ref ?? null, b.plate ?? null, b.customerPhone ?? null, b.vehicle ?? null, b.stage, b.eta ?? null, b.amount ?? null, b.note ?? null]);
      return { job: j };
    });
    api.patch('/api/jobs/:id', async (req, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const b = JobBody.partial().parse(req.body);
      const { rows: [j] } = await db.query(
        `update jobs set stage = coalesce($3, stage), eta = coalesce($4, eta), amount = coalesce($5, amount), note = coalesce($6, note), updated_at = now()
          where id = $1 and dealership_id = $2 returning *`, [id, did(req), b.stage ?? null, b.eta ?? null, b.amount ?? null, b.note ?? null]);
      if (!j) return reply.code(404).send({ error: 'Not found' });
      return { job: j };
    });

    api.get('/api/stats', async (req) => {
      const { days } = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
      const d = (await loadDealer(db, { id: did(req) }))!;
      const tz = d.timezone;
      const start = now().setZone(tz).startOf('day').minus({ days: days - 1 });
      const { rows: convos } = await db.query(
        `select to_char(created_at at time zone $3, 'YYYY-MM-DD') as day, count(*)::int as n from conversations
          where dealership_id = $1 and created_at >= $2 group by 1`, [d.id, start.toJSDate(), tz]);
      const { rows: appts } = await db.query(
        `select to_char(created_at at time zone $3, 'YYYY-MM-DD') as day, count(*)::int as booked,
                count(*) filter (where status in ('in_service','ready','completed'))::int as showed,
                coalesce(sum(price_estimate) filter (where status in ('in_service','ready','completed')), 0)::float as revenue
          from appointments where dealership_id = $1 and source = 'ai' and created_at >= $2 group by 1`, [d.id, start.toJSDate(), tz]);
      const out = [];
      for (let i = 0; i < days; i++) {
        const day = start.plus({ days: i }).toFormat('yyyy-MM-dd');
        const c = convos.find((r) => r.day === day); const a = appts.find((r) => r.day === day);
        out.push({ date: day, conversations: c?.n ?? 0, bookings: a?.booked ?? 0, showed: a?.showed ?? 0, revenue: a?.revenue ?? 0 });
      }
      return { currency: d.settings.currency, days: out };
    });
  });

  return app;
}
