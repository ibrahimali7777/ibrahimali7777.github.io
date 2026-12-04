/* NextChair queue rules, shared by the browser app and the Cloudflare server.
   Everything here works on a plain state object, so the same code runs in a
   page (demo mode) and in the Worker (online mode). */
(function (root) {
  'use strict';

  var MIN = 60000;
  var GRACE = 5 * MIN; // time a called customer has to reach the chair

  function rand(n) {
    var a = 'abcdefghijkmnpqrstuvwxyz23456789', out = '', buf = new Uint8Array(n);
    var c = root.crypto;
    if (c && c.getRandomValues) c.getRandomValues(buf); else for (var i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < n; j++) out += a[buf[j] % a.length];
    return out;
  }
  function uid() { return rand(10); }
  function dayOf(now, tz) {
    try { return new Date(now).toLocaleDateString('en-CA', tz ? { timeZone: tz } : undefined); }
    catch (e) { var d = new Date(now); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  }
  function clean(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max || 40); }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function tno(t) { return '#' + String(t.num).padStart(3, '0'); }

  function defaults() {
    return {
      salon: { name: 'Fade & Co. Salon', city: 'Gulberg, Lahore' },
      services: [
        { id: 's1', name: 'Haircut', mins: 25, price: 800 },
        { id: 's2', name: 'Beard trim', mins: 15, price: 400 },
        { id: 's3', name: 'Hair + beard', mins: 40, price: 1100 },
        { id: 's4', name: 'Kids cut', mins: 20, price: 600 },
        { id: 's5', name: 'Hair colour', mins: 60, price: 2500 },
        { id: 's6', name: 'Facial', mins: 30, price: 1500 }
      ],
      chairs: [
        { id: 'c1', name: 'Chair 1', stylist: 'Ayaan' },
        { id: 'c2', name: 'Chair 2', stylist: 'Sara' },
        { id: 'c3', name: 'Chair 3', stylist: 'Omar' }
      ]
    };
  }

  /* An empty queue for a new day, keeping the salon's settings. */
  function fresh(prev, now, tz) {
    var d = prev || defaults();
    return {
      v: 2, rev: (prev && prev.rev || 0) + 1, day: dayOf(now, tz), counter: 0, open: prev ? prev.open !== false : true,
      salon: d.salon, services: d.services,
      chairs: d.chairs.map(function (c) { return { id: c.id, name: c.name, stylist: c.stylist, onBreak: false, current: null }; }),
      tickets: [], served: 0
    };
  }

  /* Sample data for the in-browser demo. */
  function seed(now) {
    var s = fresh(null, now);
    function add(name, svc, extra) {
      s.counter++;
      var t = newTicket(s, { name: name, svc: svc, notifyAt: 2, source: 'online' }, now - (40 - s.counter * 4) * MIN);
      t.startAhead = 3;
      for (var k in extra) t[k] = extra[k];
      s.tickets.push(t);
      return t;
    }
    for (var i = 0; i < 6; i++) { var d = add(['Ali', 'Hamza', 'Zain', 'Usman', 'Bilal', 'Faisal'][i], 's1', { status: 'done', doneAt: now - (90 - i * 10) * MIN, source: 'walk-in' }); d.startedAt = d.doneAt - 25 * MIN; }
    s.served = 6;
    var a = add('Hassan Raza', 's3', { status: 'serving', chair: 'c1', calledAt: now - 24 * MIN, startedAt: now - 22 * MIN });
    var b = add('Ahmed Khan', 's1', { status: 'serving', chair: 'c2', calledAt: now - 11 * MIN, startedAt: now - 9 * MIN });
    var c = add('Imran Ali', 's2', { status: 'called', chair: 'c3', calledAt: now - 1 * MIN });
    s.chairs[0].current = a.id; s.chairs[1].current = b.id; s.chairs[2].current = c.id;
    add('Danish Malik', 's1', { onWay: true });
    add('Kamran Shah', 's4', { pref: 'c2' });
    add('Rizwan Ahmed', 's1', {});
    add('Yasir Iqbal', 's5', { source: 'walk-in', notifyAt: 0 });
    add('Saad Hussain', 's1', {});
    return s;
  }

  function newTicket(S, o, now) {
    return {
      id: uid(), key: rand(20), num: S.counter, name: o.name, svc: o.svc, pref: o.pref || null,
      status: 'waiting', joinedAt: now, order: nextOrder(S), notifyAt: o.notifyAt == null ? 2 : o.notifyAt, startAhead: 0,
      onWay: false, source: o.source || 'online'
    };
  }
  function nextOrder(S) { return S.tickets.reduce(function (m, t) { return Math.max(m, t.order || 0); }, 0) + 1; }

  function svcOf(S, t) { return S.services.find(function (x) { return x.id === t.svc; }) || { name: 'Service', mins: 25, price: 0 }; }
  function tk(S, id) { return S.tickets.find(function (t) { return t.id === id; }); }
  function chair(S, id) { return S.chairs.find(function (c) { return c.id === id; }); }
  function waitingList(S) { return S.tickets.filter(function (t) { return t.status === 'waiting'; }).sort(function (a, b) { return a.order - b.order; }); }

  /* Fill every free chair with the next suitable customer. */
  function advance(S, now) {
    S.chairs.forEach(function (c) {
      if (c.current) {
        var cur = tk(S, c.current);
        if (!cur || ['called', 'serving'].indexOf(cur.status) < 0) c.current = null;
      }
      if (c.onBreak || c.current) return;
      var next = waitingList(S).find(function (t) { return !t.pref || t.pref === c.id || !chair(S, t.pref); });
      if (next) { next.status = 'called'; next.chair = c.id; next.calledAt = now; c.current = next.id; }
    });
  }

  function laneFree(S, c, now) {
    var free = now, t = c.current && tk(S, c.current);
    if (t) {
      var m = svcOf(S, t).mins * MIN;
      if (t.status === 'serving') free = Math.max(now + MIN, t.startedAt + m);
      else free = Math.max(now, t.calledAt + 2 * MIN) + m;
    }
    if (c.onBreak) free = Math.max(free, now + 10 * MIN);
    return free;
  }

  /* Estimate when each waiting customer will sit down. */
  function compute(S, now) {
    var lanes = S.chairs.map(function (c) { return { id: c.id, free: laneFree(S, c, now), onBreak: c.onBreak }; });
    var open = lanes.filter(function (l) { return !l.onBreak; });
    var pool = open.length ? open : lanes;
    var info = {};
    var list = waitingList(S);
    var nextFree = pool.length ? Math.min.apply(null, pool.map(function (l) { return l.free; })) : now;
    list.forEach(function (t, i) {
      var cand = pool.filter(function (l) { return !t.pref || l.id === t.pref; });
      if (!cand.length) cand = pool;
      if (!cand.length) { info[t.id] = { ahead: i, eta: null }; return; }
      var l = cand.reduce(function (a, b) { return b.free < a.free ? b : a; });
      info[t.id] = { ahead: i, eta: l.free, chair: l.id };
      l.free += svcOf(S, t).mins * MIN;
    });
    var after = {};
    lanes.forEach(function (l) { after[l.id] = l.free; });
    return { list: list, info: info, nextFree: nextFree, after: after };
  }

  /* What someone joining now would wait. */
  function estimateFor(S, pref, now) {
    var q = compute(S, now);
    var open = S.chairs.filter(function (c) { return !c.onBreak; }).map(function (c) { return c.id; });
    var cand = pref && chair(S, pref) ? [pref] : (open.length ? open : S.chairs.map(function (c) { return c.id; }));
    var eta = cand.length ? Math.min.apply(null, cand.map(function (id) { return q.after[id] || now; })) : now;
    return { ahead: q.list.length, eta: eta };
  }

  /* "3 ahead" and "2 ahead" alert at that many people ahead; "I'm next" (1) at nobody ahead. */
  function nearAt(t) { return t.notifyAt === 1 ? 0 : (t.notifyAt || 0); }
  function phaseOf(S, t, q) {
    if (t.status === 'called') return 'turn';
    if (t.status === 'serving') return 'serving';
    if (t.status === 'waiting') { var i = q.info[t.id]; return i && i.ahead <= nearAt(t) ? 'near' : 'waiting'; }
    return t.status;
  }

  /* The words of the two alerts. */
  function alertText(S, t, kind, q) {
    if (kind === 'turn') {
      var c = chair(S, t.chair);
      return { title: 'It\'s your turn!', body: 'Please go to ' + (c ? c.name + ' · ' + c.stylist : 'the front desk') + ' at ' + S.salon.name + '.' };
    }
    var i = q.info[t.id] || { ahead: 0 };
    return { title: 'Almost your turn', body: (i.ahead === 0 ? 'You\'re next' : i.ahead + (i.ahead === 1 ? ' person' : ' people') + ' ahead of you') + '. Time to head over to ' + S.salon.name + '.' };
  }

  /* Apply one change. Returns { ok, ticket } or { error }. */
  function apply(S, a, now) {
    var res = run(S, a || {}, now);
    if (res && res.error) return res;
    advance(S, now);
    S.rev = (S.rev || 0) + 1;
    return res || { ok: true };
  }
  function run(S, a, now) {
    var t, c;
    switch (a.type) {
      case 'join':
      case 'walkin':
        if (a.type === 'join' && !S.open) return { error: 'The online queue is paused right now.' };
        if (waitingList(S).length >= 300) return { error: 'The queue is full right now.' };
        var name = clean(a.name, 40);
        if (name.length < 2) return { error: 'Please enter your name.' };
        var svc = S.services.find(function (s) { return s.id === a.svc; }) ? a.svc : (S.services[0] && S.services[0].id);
        var pref = a.pref && chair(S, a.pref) ? a.pref : null;
        var notifyAt = a.type === 'walkin' ? 0 : ([1, 2, 3].indexOf(+a.notifyAt) >= 0 ? +a.notifyAt : 2);
        var est = estimateFor(S, pref, now);
        S.counter++;
        t = newTicket(S, { name: name, svc: svc, pref: pref, notifyAt: notifyAt, source: a.type === 'join' ? 'online' : 'walk-in' }, now);
        t.startAhead = est.ahead;
        S.tickets.push(t);
        return { ok: true, ticket: t };
      case 'onway':
        t = tk(S, a.id); if (!t || t.status !== 'waiting') return { error: 'Ticket not found.' };
        t.onWay = true; return { ok: true };
      case 'leave':
      case 'remove':
        t = tk(S, a.id); if (!t || ['waiting', 'called'].indexOf(t.status) < 0) return { error: 'Ticket not found.' };
        t.status = 'left'; t.doneAt = now; return { ok: true };
      case 'start':
      case 'done':
      case 'noshow':
        c = chair(S, a.chair); t = c && c.current && tk(S, c.current);
        if (!t) return { error: 'Nobody is in that chair.' };
        if (a.type === 'start') { t.status = 'serving'; t.startedAt = now; }
        if (a.type === 'done') { if (!t.startedAt) t.startedAt = now; t.status = 'done'; t.doneAt = now; c.current = null; S.served++; }
        if (a.type === 'noshow') { t.status = 'noshow'; t.doneAt = now; c.current = null; }
        return { ok: true, ticket: t };
      case 'break':
        c = chair(S, a.chair); if (!c) return { error: 'Chair not found.' };
        c.onBreak = !c.onBreak; return { ok: true };
      case 'move':
        var list = waitingList(S), idx = list.findIndex(function (x) { return x.id === a.id; }), j = idx + (a.dir < 0 ? -1 : 1);
        if (idx >= 0 && j >= 0 && j < list.length) { var o = list[idx].order; list[idx].order = list[j].order; list[j].order = o; }
        return { ok: true };
      case 'open':
        S.open = !S.open; return { ok: true };
      case 'settings':
        var st = a.settings || {};
        if (st.salon) S.salon = { name: clean(st.salon.name, 40) || S.salon.name, city: clean(st.salon.city, 40) };
        if (Array.isArray(st.chairs) && st.chairs.length) {
          var chairs = st.chairs.slice(0, 30).map(function (x) {
            var old = chair(S, x.id) || { onBreak: false, current: null };
            return { id: clean(x.id, 24) || 'c' + uid(), name: clean(x.name, 30) || 'Chair', stylist: clean(x.stylist, 30) || 'Stylist', onBreak: !!old.onBreak, current: old.current || null };
          });
          // never drop a chair with someone in it
          S.chairs.forEach(function (x) { if (x.current && !chairs.find(function (y) { return y.id === x.id; })) chairs.push(x); });
          S.chairs = chairs;
        }
        if (Array.isArray(st.services) && st.services.length) {
          S.services = st.services.slice(0, 40).map(function (x) {
            return { id: clean(x.id, 24) || 's' + uid(), name: clean(x.name, 40) || 'Service', mins: Math.min(480, Math.max(5, Math.round(+x.mins) || 20)), price: Math.max(0, Math.round(+x.price) || 0) };
          });
        }
        return { ok: true };
      case 'reset':
        var f = a.demo ? seed(now) : fresh(S, now, a.tz);
        f.rev = (S.rev || 0) + 1;
        Object.keys(S).forEach(function (k) { delete S[k]; });
        Object.keys(f).forEach(function (k) { S[k] = f[k]; });
        return { ok: true };
      default:
        return { error: 'Unknown action.' };
    }
  }

  /* What anyone may see: no ticket keys and no surnames. */
  function publicView(S) {
    var out = JSON.parse(JSON.stringify(S));
    out.tickets = out.tickets.filter(function (t) { return ['waiting', 'called', 'serving'].indexOf(t.status) >= 0 || t.doneAt > Date.now() - 3 * 3600000; }).map(function (t) {
      var parts = String(t.name).trim().split(/\s+/);
      t.name = parts[0] + (parts[1] ? ' ' + parts[1][0] + '.' : '');
      delete t.key; delete t.push; delete t.sent;
      return t;
    });
    return out;
  }

  var api = {
    MIN: MIN, GRACE: GRACE, uid: uid, dayOf: dayOf, firstName: firstName, tno: tno,
    defaults: defaults, fresh: fresh, seed: seed, svcOf: svcOf, tk: tk, chair: chair, waitingList: waitingList,
    advance: advance, compute: compute, estimateFor: estimateFor, nearAt: nearAt, phaseOf: phaseOf, alertText: alertText,
    apply: apply, publicView: publicView
  };
  root.NextChairCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
