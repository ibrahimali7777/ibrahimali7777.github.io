// NextChair server: one live queue shared by every phone and the salon desk,
// plus push notifications when a customer is nearly up and when it's their turn.
import { DurableObject } from 'cloudflare:workers';
import '../../salon/js/core.js';
import { sendPush, pushReady, validSubscription } from './push.js';

const Core = globalThis.NextChairCore;
const DESK_ACTIONS = ['walkin', 'start', 'done', 'noshow', 'break', 'move', 'remove', 'open', 'settings', 'reset'];

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    if (!url.pathname.startsWith('/api/')) return new Response('NextChair server is running.', { headers: cors(env) });
    const stub = env.QUEUE.get(env.QUEUE.idFromName('main'));
    const res = await stub.fetch(req);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors(env))) out.headers.set(k, v);
    out.headers.set('Cache-Control', 'no-store');
    return out;
  }
};

function json(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
}
function sameText(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export class Queue extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.S = null;
    this.hits = new Map();
  }

  tz() { return this.env.TIMEZONE || 'UTC'; }

  async load() {
    const now = Date.now();
    if (!this.S) this.S = (await this.ctx.storage.get('s')) || Core.fresh(null, now, this.tz());
    if (this.S.day !== Core.dayOf(now, this.tz())) { this.S = Core.fresh(this.S, now, this.tz()); await this.save(); }
    return this.S;
  }
  async save() { await this.ctx.storage.put('s', this.S); }

  deskView() {
    const out = JSON.parse(JSON.stringify(this.S));
    out.tickets.forEach((t) => { t.hasPush = !!t.push; delete t.key; delete t.push; delete t.sent; });
    return out;
  }
  view(desk) {
    const v = desk ? this.deskView() : Core.publicView(this.S);
    v.desk = !!desk;
    v.push = pushReady(this.env) ? this.env.VAPID_PUBLIC_KEY : null;
    v.serverNow = Date.now();
    return v;
  }

  /* null = no key sent, true = right key, false = wrong key */
  deskAuth(req) {
    const h = req.headers.get('Authorization') || '';
    if (!h) return null;
    const key = h.replace(/^Bearer\s+/i, '');
    return !!this.env.DESK_KEY && sameText(key, this.env.DESK_KEY);
  }

  limited(req, max, windowMs) {
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    const now = Date.now();
    const list = (this.hits.get(ip) || []).filter((t) => t > now - windowMs);
    list.push(now);
    this.hits.set(ip, list);
    if (this.hits.size > 5000) this.hits.clear();
    return list.length > max;
  }

  /* Send the alerts that are due. Each alert goes out once per ticket. */
  async pushDue() {
    if (!pushReady(this.env)) return;
    const S = this.S, now = Date.now(), q = Core.compute(S, now), jobs = [];
    const base = (this.env.APP_URL || '').replace(/#.*$/, '');
    for (const t of S.tickets) {
      if (!t.push) continue;
      if (['done', 'left', 'noshow'].includes(t.status)) { delete t.push; continue; }
      const ph = Core.phaseOf(S, t, q);
      t.sent = t.sent || {};
      let kind = null;
      if (ph === 'turn' && !t.sent.turn) { kind = 'turn'; t.sent.turn = t.sent.near = true; }
      else if (ph === 'near' && !t.sent.near) { kind = 'near'; t.sent.near = true; }
      if (!kind) continue;
      const m = Core.alertText(S, t, kind, q);
      jobs.push({ t, data: { title: m.title, body: m.body, tag: kind + '-' + t.id, url: base + '#/t/' + t.id } });
    }
    if (!jobs.length) return;
    await this.save();
    this.ctx.waitUntil((async () => {
      const results = await Promise.allSettled(jobs.map((j) => sendPush(j.t.push, j.data, this.env)));
      let changed = false;
      results.forEach((r, i) => {
        const status = r.status === 'fulfilled' ? r.value : 0;
        if (status === 404 || status === 410) { delete jobs[i].t.push; changed = true; }
        if (status < 200 || status >= 300) console.log('push failed', status, r.reason ? String(r.reason) : '');
      });
      if (changed) await this.save();
    })());
  }

  async body(req) {
    const text = await req.text();
    if (text.length > 20000) throw new Error('Too large');
    return text ? JSON.parse(text) : {};
  }

  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      await this.load();
      const auth = this.deskAuth(req);
      if (auth === false) return json({ error: 'Wrong desk password.' }, 401);

      if (req.method === 'GET' && path === '/api/state') return json(this.view(auth));
      if (req.method === 'GET' && path === '/api/health') return json({ ok: true, push: pushReady(this.env), desk: !!this.env.DESK_KEY });
      if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);

      const b = await this.body(req);
      const now = Date.now();

      if (path === '/api/join') {
        if (this.limited(req, 6, 10 * 60000)) return json({ error: 'Too many tickets from this connection. Please wait a few minutes.' }, 429);
        const r = Core.apply(this.S, { type: 'join', name: b.name, svc: b.svc, pref: b.pref, notifyAt: b.notifyAt }, now);
        if (r.error) return json({ error: r.error }, 400);
        await this.save();
        return json({ ticket: { id: r.ticket.id, key: r.ticket.key, name: r.ticket.name }, state: this.view(false) });
      }

      if (path === '/api/ticket') {
        const t = Core.tk(this.S, b.id);
        if (!t || !sameText(b.key, t.key)) return json({ error: 'Ticket not found.' }, 404);
        if (b.op === 'push') {
          const sub = validSubscription(b.subscription, this.env);
          if (!sub) return json({ error: 'That notification subscription can\'t be used.' }, 400);
          t.push = sub;
          await this.save();
          await this.pushDue();
          return json({ ok: true, state: this.view(false) });
        }
        if (b.op !== 'onway' && b.op !== 'leave') return json({ error: 'Unknown request.' }, 400);
        const r = Core.apply(this.S, { type: b.op, id: t.id }, now);
        if (r.error) return json({ error: r.error }, 400);
        await this.save();
        await this.pushDue();
        return json({ ok: true, state: this.view(false) });
      }

      if (path === '/api/desk') {
        if (auth !== true) return json({ error: this.env.DESK_KEY ? 'Please sign in to the desk.' : 'The desk password hasn\'t been set on the server yet.' }, 401);
        const a = b.action || {};
        if (!DESK_ACTIONS.includes(a.type)) return json({ error: 'Unknown action.' }, 400);
        if (a.type === 'reset') { a.demo = false; a.tz = this.tz(); }
        const r = Core.apply(this.S, a, now);
        if (r.error) return json({ error: r.error, state: this.view(true) }, 400);
        await this.save();
        await this.pushDue();
        return json({ ok: true, ticket: r.ticket ? { id: r.ticket.id, num: r.ticket.num } : null, state: this.view(true) });
      }

      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      console.log('error', e && e.stack || e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  }
}
