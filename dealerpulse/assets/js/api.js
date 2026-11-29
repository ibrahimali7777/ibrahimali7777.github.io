/* DealerPulse API connector.
   When the dashboard is connected to a DealerPulse server (Settings → Server connection),
   this loads live data from the API and replaces the demo data sources in DP.
   Load order: core.js → api.js → agent.js → app.js */
(function () {
  'use strict';
  const DP = window.DP;
  const KEY = 'api';
  const local = {
    buildDaily: DP.buildDaily, buildConversations: DP.buildConversations, buildAppointments: DP.buildAppointments,
    buildLeads: DP.buildLeads, setApptStatus: DP.setApptStatus, setLeadStage: DP.setLeadStage, saveSettings: DP.saveSettings
  };
  let data = null; // live data cache after bootstrap

  const conn = () => DP.storage.get(KEY, null);
  const connected = () => { const c = conn(); return !!(c && c.base && c.token); };
  const rate = () => (DP.CURRENCIES[DP.settings.currency] || DP.CURRENCIES.USD).rate;

  async function request(method, path, body) {
    const c = conn();
    if (!c) throw new Error('Not connected');
    let res;
    try {
      res = await fetch(c.base.replace(/\/+$/, '') + path, {
        method,
        headers: Object.assign({ Authorization: 'Bearer ' + c.token }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new Error('Could not reach the server at ' + c.base);
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) { logout(); throw new Error('Your session expired — please sign in again.'); }
    if (!res.ok) throw new Error(json.error || ('Request failed (' + res.status + ')'));
    return json;
  }

  async function login(base, email, password) {
    base = String(base || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(base)) throw new Error('Server URL must start with https://');
    let res;
    try {
      res = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    } catch (e) {
      throw new Error('Could not reach ' + base + ' — check the URL and that CORS_ORIGINS on the server includes this site.');
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Sign-in failed');
    DP.storage.set(KEY, { base, token: json.token, email: json.user.email, name: json.user.name });
  }

  function logout() {
    DP.storage.remove(KEY);
    data = null;
    Object.assign(DP, local);
    DP.resetSettings();
  }

  // ---------- mapping API → dashboard shapes (dashboard keeps money in USD internally) ----------
  function toLocalSettings(s) {
    const r = (DP.CURRENCIES[s.settings.currency] || DP.CURRENCIES.USD).rate;
    const base = DP.DEFAULT_SETTINGS;
    return Object.assign({}, base, s.settings, {
      dealerName: s.name,
      avgRepairOrder: s.settings.avgRepairOrder / r,
      services: s.settings.services.map((x) => {
        const known = base.services.find((b) => b.id === x.id);
        return Object.assign({}, x, { price: x.price == null ? null : x.price / r, kw: known ? known.kw : x.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3) });
      }),
      _remote: { slug: s.slug, timezone: s.timezone, whatsappPhoneNumberId: s.whatsappPhoneNumberId, bays: s.settings.bays }
    });
  }
  function toRemoteSettings(next) {
    const r = (DP.CURRENCIES[next.currency] || DP.CURRENCIES.USD).rate;
    const round = (v) => Math.round(v * 100) / 100;
    return {
      name: next.dealerName,
      settings: {
        currency: next.currency, agentName: next.agentName, address: next.address, city: next.city, phone: next.phone,
        handoffNumber: next.handoffNumber, languages: next.languages, avgRepairOrder: round(next.avgRepairOrder * r),
        bays: (next._remote && next._remote.bays) || 4, hours: next.hours,
        services: next.services.map((x) => ({ id: x.id, name: x.name, price: x.price == null ? null : round(x.price * r), minutes: x.minutes, ...(x.ur ? { ur: x.ur } : {}), ...(x.ar ? { ar: x.ar } : {}) }))
      }
    };
  }
  const ts = (v) => new Date(v).getTime();

  async function bootstrap() {
    const [me, settings, convos, appts, leads, stats] = await Promise.all([
      request('GET', '/api/me'), request('GET', '/api/settings'), request('GET', '/api/conversations?withMessages=true&limit=100'),
      request('GET', '/api/appointments'), request('GET', '/api/leads'), request('GET', '/api/stats?days=30')
    ]);
    DP._useSettings(toLocalSettings(settings));
    const r = rate();
    data = {
      me,
      conversations: convos.conversations.map((c) => ({
        id: c.id, name: c.customer_name || (String(c.customer_phone).startsWith('web:') ? 'Website visitor' : '+' + c.customer_phone),
        phone: String(c.customer_phone).startsWith('web:') ? 'Website chat' : '+' + c.customer_phone,
        channel: c.channel, lang: c.lang, intent: c.intent || 'General', outcome: c.outcome, vehicle: c.vehicle || '', summary: c.summary || 'Conversation in progress.',
        ts: ts(c.last_message_at), afterHours: false, status: c.status,
        messages: (c.messages || []).filter((m) => m.role !== 'system').map((m) => ({ from: m.role === 'customer' ? 'customer' : m.role === 'staff' ? 'staff' : 'agent', text: m.text, ts: ts(m.created_at) }))
      })),
      appointments: appts.appointments.filter((a) => ['booked', 'confirmed', 'in_service', 'ready'].includes(a.status)).map((a) => ({
        id: a.id, ref: a.ref, name: a.customer_name, vehicle: a.vehicle, serviceId: a.service_id, serviceName: a.service_name,
        start: ts(a.starts_at), status: a.status, source: a.source === 'ai' ? 'AI agent' : 'Staff', channel: 'whatsapp'
      })),
      leads: leads.leads.map((l) => ({
        id: l.id, name: l.customer_name || 'Customer', model: l.model, source: l.source === 'web' ? 'Website' : l.source === 'voice' ? 'Phone' : 'WhatsApp',
        stage: l.stage, responseSec: l.first_response_sec || 0, budget: l.budget ? Number(l.budget) / r : 0, tradeIn: l.trade_in, ts: ts(l.created_at),
        score: l.test_drive_at ? 85 : 65, testDriveAt: l.test_drive_at ? ts(l.test_drive_at) : null
      })),
      daily: stats.days.map((d) => {
        const date = new Date(d.date + 'T00:00:00');
        return { date, calls: d.conversations, staff: 0, aiCalls: d.conversations, wa: 0, aiTotal: d.conversations, bookings: d.bookings, showed: d.showed, revenue: d.revenue / r };
      })
    };
    DP.buildDaily = () => data.daily.map((d) => Object.assign({}, d));
    DP.buildConversations = () => data.conversations;
    DP.buildAppointments = () => data.appointments;
    DP.buildLeads = () => data.leads;
    DP.setApptStatus = async (id, status) => { await request('PATCH', '/api/appointments/' + id, { status }); await bootstrap(); };
    DP.setLeadStage = async (id, stage) => { await request('PATCH', '/api/leads/' + id, { stage }); await bootstrap(); };
    DP.saveSettings = async (next) => { await request('PUT', '/api/settings', toRemoteSettings(next)); await bootstrap(); };
    return data;
  }

  DP.api = {
    connected, conn, login, logout, bootstrap, request,
    get me() { return data && data.me; },
    async reply(id, text) { const r = await request('POST', '/api/conversations/' + id + '/reply', { text }); await bootstrap(); return r; },
    async release(id) { await request('POST', '/api/conversations/' + id + '/release'); await bootstrap(); },
    /** Sends a website-chat message to the live Claude agent. */
    async chat(sessionId, text) {
      const c = conn();
      const slug = DP.settings._remote && DP.settings._remote.slug;
      const res = await fetch(c.base + '/public/' + encodeURIComponent(slug) + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId, text }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'The agent could not reply');
      return json;
    }
  };
})();
