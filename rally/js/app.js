/* Rally — table tennis scoreboard app */
(function () {
  'use strict';
  var E = window.RallyEngine, V = window.RallyVoice;
  var KEY = 'rally-v1';
  var VERSION = '1.0.0';

  // ---------------- Icons ----------------
  function ic(d, extra) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>'; }
  var I = {
    back: ic('<path d="M15 18l-6-6 6-6"/>'),
    close: ic('<path d="M18 6 6 18M6 6l12 12"/>'),
    mic: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    micOff: ic('<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.4M19 11a7 7 0 0 1-.6 2.8M12 18v3"/>'),
    undo: ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
    redo: ic('<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
    swap: ic('<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>'),
    timer: ic('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>'),
    speaker: ic('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    flag: ic('<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    minus: ic('<path d="M5 12h14"/>'),
    play: ic('<path d="M7 4v16l13-8z" fill="currentColor"/>'),
    history: ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
    chart: ic('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    paddle: ic('<circle cx="10" cy="9" r="6"/><path d="m14.2 13.3 5.3 5.3a1.4 1.4 0 0 1-2 2l-5.3-5.3"/><circle cx="19" cy="5" r="1.6" fill="currentColor"/>'),
    share: ic('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>'),
    trash: ic('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
    download: ic('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    users: ic('<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 7 0 0 1 14 0v1M16 3.5a4 4 0 0 1 0 9M22 21v-1a7 7 0 0 0-4-6.3"/>'),
    trophy: ic('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
    expand: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    coin: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5c0-1 1.3-2 3-2s3 .8 3 2-1.3 1.7-3 2.2-3 1-3 2.3 1.3 2 3 2 3-1 3-2"/>'),
    sparkle: ic('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>')
  };

  // ---------------- State ----------------
  var DEFAULT_SETTINGS = {
    theme: 'auto', announcer: true, sounds: true, haptics: true, keepAwake: true,
    wakeWord: true, autoListen: false, voiceLang: 'en-US',
    pointsToWin: 11, bestOf: 5, serveEvery: 2, winBy2: true, switchEnds: true
  };
  var S = load();
  var undoStack = [], redoStack = [];
  var view = 'play';
  var boardOpen = false;
  var installEvt = null;
  var timeoutTimer = null;
  var tick = null;
  var wakeLock = null;
  var isNative = !!(window.RallyNative && window.RallyNative.startListening);

  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
    d = d || {};
    return {
      settings: Object.assign({}, DEFAULT_SETTINGS, d.settings || {}),
      match: d.match || null,
      history: d.history || [],
      players: d.players || [],
      lastSetup: d.lastSetup || null
    };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
  }

  // ---------------- Helpers ----------------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function colorById(id) { return E.COLORS.filter(function (c) { return c.id === id; })[0] || E.COLORS[0]; }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); }
  function fmtDate(ts) {
    var d = new Date(ts), now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    var y = new Date(now); y.setDate(now.getDate() - 1);
    var time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (sameDay) return 'Today, ' + time;
    if (d.toDateString() === y.toDateString()) return 'Yesterday, ' + time;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ', ' + time;
  }
  function haptic(p) { if (S.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p || 12); } catch (e) { /* ignore */ } } }

  // ---------------- Sound (synthesised, no files) ----------------
  var ac = null;
  function audio() {
    if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, when) {
    var a = audio(); if (!a) return;
    var t = a.currentTime + (when || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  var sfx = {
    point: function () { if (!S.settings.sounds) return; tone(1250, 0.06, 'triangle', 0.25); tone(820, 0.08, 'sine', 0.18, 0.01); },
    minus: function () { if (!S.settings.sounds) return; tone(420, 0.12, 'sine', 0.15); },
    game: function () { if (!S.settings.sounds) return; [660, 880, 1100].forEach(function (f, i) { tone(f, 0.25, 'sine', 0.18, i * 0.11); }); },
    match: function () { if (!S.settings.sounds) return; [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.16, i * 0.12); }); },
    beep: function () { if (!S.settings.sounds) return; tone(880, 0.18, 'square', 0.08); },
    wake: function () { if (!S.settings.sounds) return; tone(740, 0.09, 'sine', 0.14); tone(1110, 0.12, 'sine', 0.14, 0.08); }
  };

  // ---------------- Theme ----------------
  function applyTheme() {
    var t = S.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    var dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    var m = $('meta[name="theme-color"]'); if (m) m.content = dark ? '#05070f' : '#eef1f8';
    if (isNative && window.RallyNative.setDark) { try { window.RallyNative.setDark(dark); } catch (e) { /* ignore */ } }
  }

  // ---------------- Toasts ----------------
  var toastT = null;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  var vtT = null;
  function voiceToast(title, text, ms) {
    var el = $('#voiceToast');
    el.innerHTML = '<i class="orb-mini"></i><div><b>' + esc(title) + '</b><span>' + esc(text || '') + '</span></div>';
    el.classList.add('show');
    clearTimeout(vtT); vtT = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }

  // ---------------- Sheets ----------------
  function openSheet(html, onMount, opts) {
    closeSheet();
    var scrim = document.createElement('div');
    scrim.className = 'scrim'; scrim.id = 'scrim';
    scrim.innerHTML = '<div class="sheet glass" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
    scrim.addEventListener('click', function (e) { if (e.target === scrim && !(opts && opts.modal)) closeSheet(); });
    document.body.appendChild(scrim);
    if (onMount) onMount(scrim.firstChild);
    return scrim.firstChild;
  }
  function closeSheet() {
    var s = $('#scrim'); if (s) s.remove();
    if (timeoutTimer) { clearInterval(timeoutTimer); timeoutTimer = null; }
  }

  // ---------------- Confetti ----------------
  function confetti() {
    var c = document.createElement('canvas'); c.id = 'confetti'; document.body.appendChild(c);
    var x = c.getContext('2d'), W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio;
    c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
    var cols = ['#ff4d5e', '#3b8cff', '#ffd166', '#3ddc97', '#9b6bff', '#ffffff', '#ff9a3c'];
    var ps = []; for (var i = 0; i < 180; i++) ps.push({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .45, vx: (Math.random() - .5) * 26 * devicePixelRatio, vy: (-Math.random() * 26 - 8) * devicePixelRatio, r: (Math.random() * 6 + 4) * devicePixelRatio, c: cols[i % cols.length], a: Math.random() * 6, va: (Math.random() - .5) * .4 });
    var start = performance.now();
    (function f(now) {
      var t = now - start; x.clearRect(0, 0, W, H);
      ps.forEach(function (p) { p.vy += .55 * devicePixelRatio; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.globalAlpha = Math.max(0, 1 - t / 3200); x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
      if (t < 3200) requestAnimationFrame(f); else c.remove();
    })(start);
  }

  // ---------------- Wake lock ----------------
  function keepAwake(on) {
    if (isNative && window.RallyNative.keepScreenOn) { try { window.RallyNative.keepScreenOn(!!on); } catch (e) { /* ignore */ } return; }
    if (!('wakeLock' in navigator)) return;
    if (on && S.settings.keepAwake) {
      if (!wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; l.addEventListener('release', function () { wakeLock = null; }); }).catch(function () { /* ignore */ });
    } else if (wakeLock) { wakeLock.release().catch(function () { /* ignore */ }); wakeLock = null; }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && boardOpen) keepAwake(true); });

  // ================= Rendering: shell =================
  function render() {
    applyTheme();
    var root = $('#view');
    if (view === 'play') root.innerHTML = viewPlay();
    else if (view === 'history') root.innerHTML = viewHistory();
    else if (view === 'stats') root.innerHTML = viewStats();
    else root.innerHTML = viewSettings();
    root.firstElementChild && root.firstElementChild.classList.add('view');
    $$('.tabbar button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === view); });
    mountView();
    updateMicButtons();
  }

  function micBtn() {
    return '<button class="mic-orb" data-act="mic" aria-label="Voice assistant">' + I.mic + '</button>';
  }

  // ---------- Play / setup ----------
  var setup = null;
  function defaultSetup() {
    var ls = S.lastSetup;
    return {
      doubles: ls ? ls.doubles : false,
      teams: ls ? JSON.parse(JSON.stringify(ls.teams)) : [{ name: '', color: 'red', players: ['', ''] }, { name: '', color: 'blue', players: ['', ''] }],
      bestOf: S.settings.bestOf, pointsToWin: S.settings.pointsToWin, first: 'toss'
    };
  }

  function viewPlay() {
    setup = setup || defaultSetup();
    var m = S.match, h = '';
    h += '<div><div class="view-head"><div class="brand"><img src="icons/icon-192.png" alt=""><div><div class="eyebrow">Table tennis</div><h1>Rally</h1></div></div>' + micBtn() + '</div>';
    if (m && !m.finished) {
      var w = E.gamesWon(m);
      h += '<div class="live-card glass" data-act="resume"><span class="live-dot"></span><div class="grow" style="flex:1;min-width:0"><div class="eyebrow">Live match · ' + E.fmtTime(E.elapsed(m)) + '</div>' +
        '<div style="font-weight:700;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(m.teams[0].name) + ' <span class="muted">' + w[0] + '–' + w[1] + '</span> ' + esc(m.teams[1].name) + '</div>' +
        '<div class="muted" style="font-size:14px">Game ' + (m.games.length + 1) + ': ' + m.cur.a + '–' + m.cur.b + '</div></div><button class="btn sm primary">' + I.play + 'Resume</button></div>';
    }
    h += '<div class="hero glass"><div class="eyebrow">New match</div><h2>Who’s playing?</h2><p>Set up the table, then tap a side or just say “Hey Rally, point to …”.</p>';
    h += '<div class="seg" style="margin-bottom:14px" data-seg="doubles"><button data-v="0" class="' + (!setup.doubles ? 'on' : '') + '">Singles</button><button data-v="1" class="' + (setup.doubles ? 'on' : '') + '">Doubles</button></div>';
    [0, 1].forEach(function (i) {
      var t = setup.teams[i], col = colorById(t.color);
      h += '<div class="field"><label>' + (setup.doubles ? 'Team ' + (i + 1) : 'Player ' + (i + 1)) + '</label>';
      h += '<div class="team-input"><span class="swatch" style="background:' + col.hex + '"></span><input class="input" data-team="' + i + '" data-k="name" maxlength="24" autocomplete="off" placeholder="' + (setup.doubles ? (i ? 'Team B' : 'Team A') : (i ? 'Player two' : 'Player one')) + '" value="' + esc(t.name) + '"></div>';
      if (setup.doubles) {
        h += '<div class="row" style="gap:8px;margin-top:2px"><input class="input" data-team="' + i + '" data-k="p0" maxlength="20" placeholder="Player 1" value="' + esc(t.players[0] || '') + '"><input class="input" data-team="' + i + '" data-k="p1" maxlength="20" placeholder="Player 2" value="' + esc(t.players[1] || '') + '"></div>';
      }
      h += '<div class="colors" style="margin-top:4px">' + E.COLORS.map(function (c) { return '<button data-color="' + c.id + '" data-team="' + i + '" class="' + (c.id === t.color ? 'on' : '') + '" style="background:' + c.hex + '" aria-label="' + c.name + '"></button>'; }).join('') + '</div></div>';
    });
    if (S.players.length) {
      h += '<div class="field"><label>Saved players · tap to fill</label><div class="chips">' + S.players.slice(0, 16).map(function (p) { return '<button class="chip btnish" data-fill="' + esc(p.name) + '"><span class="dot" style="background:' + colorById(p.color).hex + '"></span>' + esc(p.name) + '</button>'; }).join('') + '</div></div>';
    }
    h += '<div class="field"><label>Match length</label><div class="seg" data-seg="bestOf">' + [1, 3, 5, 7].map(function (n) { return '<button data-v="' + n + '" class="' + (setup.bestOf === n ? 'on' : '') + '">' + (n === 1 ? '1 game' : 'Best of ' + n) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="field"><label>Game to</label><div class="seg" data-seg="pointsToWin">' + [11, 21].map(function (n) { return '<button data-v="' + n + '" class="' + (setup.pointsToWin === n ? 'on' : '') + '">' + n + ' points</button>'; }).join('') + '</div></div>';
    h += '<div class="field"><label>First serve</label><div class="seg" data-seg="first"><button data-v="0" class="' + (setup.first === '0' ? 'on' : '') + '">' + esc(teamLabel(0)) + '</button><button data-v="toss" class="' + (setup.first === 'toss' ? 'on' : '') + '">Coin toss</button><button data-v="1" class="' + (setup.first === '1' ? 'on' : '') + '">' + esc(teamLabel(1)) + '</button></div></div>';
    h += '<button class="btn primary block" data-act="start" style="height:54px;font-size:17px;margin-top:6px">' + I.play + 'Start match</button></div>';

    h += '<div class="voice-hint glass" data-act="voiceHelp" style="cursor:pointer;margin-bottom:14px"><i class="orb-mini"></i><div style="flex:1"><b>Hey Rally</b><div class="muted" style="font-size:14px">Your hands-free umpire. Say “Hey Rally, point to ' + esc(teamLabel(0)) + '”.</div></div>' + I.back.replace('<svg', '<svg style="transform:rotate(180deg);width:18px;opacity:.5"') + '</div>';

    if (S.history.length) {
      h += '<div class="section-title">Recent matches</div>' + S.history.slice(0, 3).map(matchItem).join('');
    }
    h += '</div>';
    return h;
  }
  function teamLabel(i) {
    var t = setup.teams[i];
    if (t.name.trim()) return t.name.trim();
    if (setup.doubles) { var p = t.players.filter(function (x) { return x && x.trim(); }); if (p.length) return p.join(' & '); return i ? 'Team B' : 'Team A'; }
    return i ? 'Player two' : 'Player one';
  }

  // ---------- History ----------
  var histQuery = '';
  function matchItem(m) {
    var w = E.gamesWon(m);
    var gs = m.games.map(function (g) { return g.a + '–' + g.b; }).join(', ');
    return '<div class="match-item glass" data-open="' + m.id + '"><div class="teams">' +
      [0, 1].map(function (i) {
        return '<div class="t ' + (m.winner === i ? 'win' : 'lose') + '"><span class="dot" style="background:' + colorById(m.teams[i].color).hex + '"></span><span>' + esc(m.teams[i].name) + '</span></div><div class="gs">' + w[i] + '</div>';
      }).join('') + '</div><div class="foot"><span>' + esc(gs) + '</span><span>' + fmtDate(m.startedAt) + ' · ' + E.fmtTime(E.elapsed(m)) + '</span></div></div>';
  }
  function viewHistory() {
    var list = S.history.filter(function (m) { return !histQuery || (m.teams[0].name + ' ' + m.teams[1].name + ' ' + m.teams[0].players.join(' ') + ' ' + m.teams[1].players.join(' ')).toLowerCase().indexOf(histQuery.toLowerCase()) >= 0; });
    var h = '<div><div class="view-head"><h1>History</h1>' + micBtn() + '</div>';
    if (!S.history.length) return h + '<div class="glass empty">' + I.history + '<div>No matches yet. Finished matches show up here with every game score.</div></div></div>';
    h += '<div class="field"><input class="input" id="histSearch" placeholder="Search players" value="' + esc(histQuery) + '"></div>';
    h += list.length ? list.map(matchItem).join('') : '<div class="glass empty">No matches with that name.</div>';
    return h + '</div>';
  }

  // ---------- Stats ----------
  var h2h = [null, null];
  function aggregate() {
    var P = {};
    function get(n) { var k = n.trim().toLowerCase(); return P[k] || (P[k] = { name: n.trim(), color: null, m: 0, w: 0, g: 0, gw: 0, pf: 0, pa: 0, streak: 0, best: 0, form: [] }); }
    S.history.slice().reverse().forEach(function (m) {
      var w = E.gamesWon(m);
      [0, 1].forEach(function (i) {
        var p = get(m.teams[i].name); p.color = p.color || m.teams[i].color;
        p.m++; if (m.winner === i) { p.w++; p.streak++; p.best = Math.max(p.best, p.streak); } else p.streak = 0;
        p.g += m.games.length; p.gw += w[i];
        m.games.forEach(function (g) { p.pf += i ? g.b : g.a; p.pa += i ? g.a : g.b; });
        p.form.push(m.winner === i ? 'W' : 'L');
      });
    });
    return Object.keys(P).map(function (k) { return P[k]; }).sort(function (a, b) { return (b.w / b.m) - (a.w / a.m) || b.w - a.w || b.m - a.m; });
  }
  function viewStats() {
    var h = '<div><div class="view-head"><h1>Stats</h1>' + micBtn() + '</div>';
    if (!S.history.length) return h + '<div class="glass empty">' + I.chart + '<div>Play a match to see the leaderboard, win rates and head-to-head records.</div></div></div>';
    var pts = 0, games = 0, longest = 0;
    S.history.forEach(function (m) { games += m.games.length; m.games.forEach(function (g) { pts += g.a + g.b; }); longest = Math.max(longest, E.elapsed(m)); });
    h += '<div class="stat-grid"><div class="stat glass"><b>' + S.history.length + '</b><span>Matches</span></div><div class="stat glass"><b>' + games + '</b><span>Games</span></div><div class="stat glass"><b>' + pts + '</b><span>Points</span></div></div>';
    var agg = aggregate();
    h += '<div class="section-title">Leaderboard</div><div class="glass list">' + agg.map(function (p, i) {
      var pct = Math.round(100 * p.w / p.m);
      return '<div class="item"><span class="rank">' + (i + 1) + '</span><span class="avatar" style="background:' + colorById(p.color).hex + '">' + esc(initials(p.name)) + '</span><div class="grow"><div class="row between"><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(p.name) + '</b><span style="font-weight:700;font-variant-numeric:tabular-nums">' + pct + '%</span></div>' +
        '<div class="sub">' + p.w + 'W · ' + (p.m - p.w) + 'L · games ' + p.gw + '/' + p.g + ' · pts ' + p.pf + ':' + p.pa + (p.best > 1 ? ' · best streak ' + p.best : '') + '</div><div class="bar"><i style="width:' + pct + '%"></i></div></div></div>';
    }).join('') + '</div>';
    if (agg.length >= 2) {
      if (!h2h[0] || !agg.some(function (p) { return p.name === h2h[0]; })) h2h[0] = agg[0].name;
      if (!h2h[1] || !agg.some(function (p) { return p.name === h2h[1]; }) || h2h[1] === h2h[0]) h2h[1] = agg.filter(function (p) { return p.name !== h2h[0]; })[0].name;
      var r = headToHead(h2h[0], h2h[1]);
      var opts = function (sel) { return agg.map(function (p) { return '<option' + (p.name === sel ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); };
      h += '<div class="section-title">Head to head</div><div class="card glass"><div class="row" style="gap:8px;margin-bottom:14px"><select class="input" data-h2h="0">' + opts(h2h[0]) + '</select><select class="input" data-h2h="1">' + opts(h2h[1]) + '</select></div>' +
        '<div class="h2h"><div><div class="big">' + r.w[0] + '</div><div class="muted">' + esc(h2h[0]) + '</div></div><div class="muted">matches</div><div><div class="big">' + r.w[1] + '</div><div class="muted">' + esc(h2h[1]) + '</div></div></div>' +
        '<div class="h2h" style="margin-top:10px"><div><b>' + r.g[0] + '</b></div><div class="muted" style="font-size:13px">games</div><div><b>' + r.g[1] + '</b></div><div><b>' + r.p[0] + '</b></div><div class="muted" style="font-size:13px">points</div><div><b>' + r.p[1] + '</b></div></div></div>';
    }
    return h + '</div>';
  }
  function headToHead(a, b) {
    var r = { w: [0, 0], g: [0, 0], p: [0, 0] };
    a = a.toLowerCase(); b = b.toLowerCase();
    S.history.forEach(function (m) {
      var n0 = m.teams[0].name.toLowerCase(), n1 = m.teams[1].name.toLowerCase(), map;
      if (n0 === a && n1 === b) map = [0, 1]; else if (n0 === b && n1 === a) map = [1, 0]; else return;
      var w = E.gamesWon(m);
      r.w[map[m.winner]]++;
      r.g[map[0]] += w[0]; r.g[map[1]] += w[1];
      m.games.forEach(function (g) { r.p[map[0]] += g.a; r.p[map[1]] += g.b; });
    });
    return r;
  }

  // ---------- Settings ----------
  var LANGS = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-IN', 'English (India)'], ['en-PK', 'English (Pakistan)'], ['en-AU', 'English (Australia)']];
  function sw(key, label, sub) {
    return '<div class="item"><div class="grow"><div>' + label + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><label class="switch"><input type="checkbox" data-set="' + key + '"' + (S.settings[key] ? ' checked' : '') + ' aria-label="' + esc(label) + '"><span></span></label></div>';
  }
  function viewSettings() {
    var s = S.settings;
    var h = '<div><div class="view-head"><h1>Settings</h1>' + micBtn() + '</div>';
    h += '<div class="section-title">Appearance</div><div class="card glass"><div class="seg" data-seg="theme">' + [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']].map(function (o) { return '<button data-v="' + o[0] + '" class="' + (s.theme === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    h += '<div class="section-title">Voice assistant</div><div class="glass list">' +
      sw('announcer', 'Announce the score', 'Rally reads the score, serve, deuce and game points out loud') +
      sw('wakeWord', 'Require “Hey Rally”', 'Off: every command is heard without the wake word') +
      sw('autoListen', 'Listen when a match starts', 'Turns the mic on as soon as the scoreboard opens') +
      '<div class="item"><div class="grow">Voice language</div><select class="input" style="width:auto;height:40px" data-set="voiceLang">' + LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (s.voiceLang === l[0] ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="item"><div class="grow">Voice commands</div><button class="btn sm" data-act="voiceHelp">See list</button></div>' +
      '<div class="item"><div class="grow">Test the announcer</div><button class="btn sm" data-act="testVoice">' + I.speaker + 'Play</button></div></div>';
    h += '<div class="section-title">Feedback</div><div class="glass list">' + sw('sounds', 'Sounds') + sw('haptics', 'Vibration') + sw('keepAwake', 'Keep screen on during a match') + '</div>';
    h += '<div class="section-title">Default rules</div><div class="card glass">' +
      '<div class="field"><label>Serve changes every</label><div class="seg" data-seg="serveEvery">' + [2, 5].map(function (n) { return '<button data-v="' + n + '" class="' + (s.serveEvery === n ? 'on' : '') + '">' + n + ' points</button>'; }).join('') + '</div></div>' +
      '<div class="glass list" style="border-radius:18px;box-shadow:none">' + sw('winBy2', 'Win by two', 'Games past 10–10 go on until someone leads by 2') + sw('switchEnds', 'Switch ends', 'After every game and at 5 in the deciding game') + '</div></div>';
    h += '<div class="section-title">Players</div><div class="card glass"><div class="row" style="gap:8px"><input class="input" id="newPlayer" maxlength="24" placeholder="Add a player"><button class="icon-btn" data-act="addPlayer" aria-label="Add player">' + I.plus + '</button></div>' +
      (S.players.length ? '<div class="chips" style="margin-top:12px">' + S.players.map(function (p, i) { return '<span class="chip"><span class="dot" style="background:' + colorById(p.color).hex + '"></span>' + esc(p.name) + '<button data-delplayer="' + i + '" aria-label="Remove ' + esc(p.name) + '" style="border:0;background:none;padding:0 0 0 4px;color:var(--muted)">✕</button></span>'; }).join('') + '</div>' : '') + '</div>';
    h += '<div class="section-title">Get the app</div><div class="glass list">' +
      (installEvt ? '<div class="item"><div class="grow">Install Rally<div class="sub">Adds Rally to your home screen. Works offline.</div></div><button class="btn sm primary" data-act="install">Install</button></div>' : '') +
      (!isNative ? '<div class="item"><div class="grow">Android app (APK)<div class="sub">Native app with background-free voice control</div></div><a class="btn sm" href="./#download">' + I.download + 'Get</a></div>' : '') +
      '<div class="item"><div class="grow">Keyboard shortcuts<div class="sub"><kbd>A</kbd>/<kbd>←</kbd> left point · <kbd>L</kbd>/<kbd>→</kbd> right · <kbd>Z</kbd> undo · <kbd>S</kbd> swap</div></div></div></div>';
    h += '<div class="section-title">Data</div><div class="glass list">' +
      '<div class="item"><div class="grow">Export history</div><button class="btn sm" data-act="export">' + I.download + 'Export</button></div>' +
      '<div class="item"><div class="grow">Import history</div><label class="btn sm" style="cursor:pointer">Import<input type="file" accept="application/json" id="importFile" hidden></label></div>' +
      '<div class="item"><div class="grow" style="color:#ff6b7a">Delete all match history</div><button class="btn sm" data-act="clearHistory">' + I.trash + '</button></div></div>';
    h += '<p class="muted" style="text-align:center;font-size:13px;margin-top:24px">Rally ' + VERSION + ' · made by RS Limited<br>Everything is saved on this device.</p>';
    return h + '</div>';
  }

  // ---------- View events ----------
  function mountView() {
    var root = $('#view');
    $$('input[data-team]', root).forEach(function (inp) {
      inp.addEventListener('input', function () {
        var t = setup.teams[+inp.dataset.team], k = inp.dataset.k;
        if (k === 'name') t.name = inp.value; else t.players[+k.slice(1)] = inp.value;
        lastFocus = inp;
        // refresh first-serve labels
        var seg = $('[data-seg="first"]', root);
        if (seg) { seg.children[0].textContent = teamLabel(0); seg.children[2].textContent = teamLabel(1); }
      });
      inp.addEventListener('focus', function () { lastFocus = inp; });
    });
    var hs = $('#histSearch'); if (hs) hs.addEventListener('input', function () { histQuery = hs.value; var pos = hs.selectionStart; render(); var n = $('#histSearch'); n.focus(); n.setSelectionRange(pos, pos); });
    $$('select[data-h2h]', root).forEach(function (s) { s.addEventListener('change', function () { h2h[+s.dataset.h2h] = s.value; render(); }); });
    $$('[data-set]', root).forEach(function (el) {
      el.addEventListener('change', function () {
        var k = el.dataset.set;
        S.settings[k] = el.type === 'checkbox' ? el.checked : el.value;
        save();
        if (k === 'wakeWord' || k === 'voiceLang') V.configure({ wakeRequired: S.settings.wakeWord, lang: S.settings.voiceLang });
        if (k === 'voiceLang' && V.isOn()) { V.stop(); startVoice(); }
      });
    });
    var np = $('#newPlayer'); if (np) np.addEventListener('keydown', function (e) { if (e.key === 'Enter') addPlayer(); });
    var imp = $('#importFile'); if (imp) imp.addEventListener('change', importFile);
  }
  var lastFocus = null;

  // Global click delegation
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-seg] button,[data-color],[data-fill],[data-open],[data-tab],[data-delplayer]');
    if (!el) return;
    if (el.dataset.tab) { view = el.dataset.tab; render(); window.scrollTo(0, 0); haptic(6); return; }
    if (el.parentElement && el.parentElement.dataset && el.parentElement.dataset.seg) { segChange(el.parentElement.dataset.seg, el.dataset.v); return; }
    if (el.dataset.color) { setup.teams[+el.dataset.team].color = el.dataset.color; var o = setup.teams[1 - el.dataset.team]; if (o.color === el.dataset.color) o.color = E.COLORS.filter(function (c) { return c.id !== el.dataset.color; })[+el.dataset.team === 0 ? 0 : 1].id; render(); return; }
    if (el.dataset.fill) { fillPlayer(el.dataset.fill); return; }
    if (el.dataset.open) { openMatch(el.dataset.open); return; }
    if (el.dataset.delplayer != null) { S.players.splice(+el.dataset.delplayer, 1); save(); render(); return; }
    var a = el.dataset.act;
    if (actions[a]) actions[a](el, e);
  });

  function segChange(seg, v) {
    haptic(6);
    if (seg === 'doubles') setup.doubles = v === '1';
    else if (seg === 'bestOf') setup.bestOf = +v;
    else if (seg === 'pointsToWin') setup.pointsToWin = +v;
    else if (seg === 'first') setup.first = v;
    else if (seg === 'theme') { S.settings.theme = v; save(); }
    else if (seg === 'serveEvery') { S.settings.serveEvery = +v; save(); }
    render();
  }
  function fillPlayer(name) {
    var target = lastFocus && document.body.contains(lastFocus) ? lastFocus : $$('input[data-team]').filter(function (i) { return !i.value.trim(); })[0];
    if (!target) target = $$('input[data-team]')[0];
    target.value = name; target.dispatchEvent(new Event('input'));
    var p = S.players.filter(function (x) { return x.name === name; })[0];
    if (p && target.dataset.k === 'name' && !setup.doubles) setup.teams[+target.dataset.team].color = p.color;
    var next = $$('input[data-team]').filter(function (i) { return !i.value.trim(); })[0];
    lastFocus = next || null;
    render();
    if (next) { var n = $('input[data-team="' + next.dataset.team + '"][data-k="' + next.dataset.k + '"]'); if (n) n.focus(); }
  }
  function addPlayer() {
    var np = $('#newPlayer'), n = np && np.value.trim();
    if (!n) return;
    rememberPlayer(n, E.COLORS[S.players.length % E.COLORS.length].id);
    render(); toast('Added ' + n);
  }
  function rememberPlayer(name, color) {
    name = String(name || '').trim(); if (!name) return;
    var ex = S.players.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0];
    if (ex) { S.players.splice(S.players.indexOf(ex), 1); S.players.unshift(ex); }
    else S.players.unshift({ name: name, color: color || 'red' });
    S.players = S.players.slice(0, 40);
    save();
  }

  // ================= Match flow =================
  function startMatchFromSetup() {
    var teams = [0, 1].map(function (i) {
      var t = setup.teams[i];
      var players = setup.doubles ? t.players.map(function (p) { return (p || '').trim(); }).filter(Boolean) : [];
      return { name: teamLabel(i), color: colorById(t.color).id, players: players };
    });
    var first = setup.first === 'toss' ? (Math.random() < .5 ? 0 : 1) : +setup.first;
    S.lastSetup = { doubles: setup.doubles, teams: JSON.parse(JSON.stringify(setup.teams)) };
    teams.forEach(function (t) { if (!setup.doubles) rememberPlayer(t.name, t.color); else t.players.forEach(function (p) { rememberPlayer(p, t.color); }); });
    beginMatch(teams, first, setup.doubles, setup.first === 'toss');
  }
  function beginMatch(teams, first, doubles, tossed) {
    S.match = E.newMatch({ teams: teams, firstServer: first, doubles: doubles, bestOf: setup ? setup.bestOf : S.settings.bestOf, pointsToWin: setup ? setup.pointsToWin : S.settings.pointsToWin, serveEvery: S.settings.serveEvery, winBy2: S.settings.winBy2, switchEnds: S.settings.switchEnds });
    undoStack = []; redoStack = [];
    save();
    openBoard();
    var srv = E.server(S.match);
    var who = srv.player || S.match.teams[srv.team].name;
    if (tossed) voiceToast('Coin toss', who + ' serves first', 3000);
    announce('Let\'s play. ' + S.match.teams[0].name + ' versus ' + S.match.teams[1].name + '. ' + who + ' to serve.');
  }
  function rematch(m) {
    m = m || S.match;
    var teams = m.teams.map(function (t) { return { name: t.name, color: t.color, players: t.players.slice() }; });
    setup = setup || defaultSetup();
    setup.bestOf = m.rules.bestOf; setup.pointsToWin = m.rules.pointsToWin;
    closeSheet();
    beginMatch(teams, 1 - m.firstServer, m.doubles, false);
  }

  function snapshot() { undoStack.push(JSON.stringify(S.match)); if (undoStack.length > 300) undoStack.shift(); redoStack = []; }

  function point(team, ev) {
    var m = S.match; if (!m) return;
    if (m.finished) { showMatchOver(); return; }
    if (m.gameOver) { showGameOver(); return; }
    var prevServer = E.server(m);
    snapshot();
    var events = E.addPoint(m, team);
    save();
    haptic(15); sfx.point();
    renderBoard(team, ev);
    handleEvents(events, prevServer);
  }
  function minus(team) {
    var m = S.match; if (!m) return;
    snapshot();
    if (!E.removePoint(m, team)) { undoStack.pop(); return; }
    if (!m.finished) removeFromHistory(m.id);
    save(); sfx.minus(); haptic([8, 40, 8]);
    renderBoard();
    announceScore();
  }
  function undo() {
    if (!undoStack.length) { toast('Nothing to undo'); return; }
    redoStack.push(JSON.stringify(S.match));
    S.match = JSON.parse(undoStack.pop());
    if (!S.match.finished) removeFromHistory(S.match.id);
    save(); closeSheet(); renderBoard(); sfx.minus(); haptic([8, 40, 8]);
    toast('Undone'); announceScore();
  }
  function redo() {
    if (!redoStack.length) { toast('Nothing to redo'); return; }
    undoStack.push(JSON.stringify(S.match));
    S.match = JSON.parse(redoStack.pop());
    if (S.match.finished) saveToHistory(S.match);
    save(); renderBoard(); toast('Redone');
  }
  function setScore(a, b) {
    var m = S.match; if (!m || m.finished) return;
    if (E.isGameWon(m, a, b) >= 0) { V.speak('That score would end the game. Add the last point instead.'); return; }
    snapshot();
    var log = []; for (var i = 0; i < Math.max(a, b); i++) { if (i < a) log.push(0); if (i < b) log.push(1); }
    m.cur.a = a; m.cur.b = b; m.cur.log = log; m.gameOver = false;
    save(); renderBoard(); announceScore();
  }
  function swapSides() {
    var m = S.match; if (!m) return;
    snapshot(); m.swapped = !m.swapped; save(); renderBoard(); haptic(10); toast('Sides switched');
  }

  function handleEvents(events, prevServer) {
    var m = S.match, types = events.map(function (e) { return e.type; });
    if (types.indexOf('match') >= 0) {
      saveToHistory(m);
      sfx.match(); confetti(); haptic([30, 60, 30, 60, 80]);
      var w = m.winner, gw = E.gamesWon(m);
      announce('Game, set and match, ' + m.teams[w].name + '! ' + Math.max(gw[0], gw[1]) + ' games to ' + Math.min(gw[0], gw[1]) + '.');
      setTimeout(showMatchOver, 700);
      return;
    }
    if (types.indexOf('game') >= 0) {
      var g = events.filter(function (e) { return e.type === 'game'; })[0];
      sfx.game(); haptic([20, 50, 20]);
      var hi = Math.max(g.a, g.b), lo = Math.min(g.a, g.b);
      announce('Game, ' + m.teams[g.team].name + '. ' + V.sayNum(hi) + ' ' + V.sayNum(lo) + '.');
      setTimeout(showGameOver, 500);
      return;
    }
    if (types.indexOf('switch') >= 0) { toast('Switch ends!'); }
    announceScore(prevServer, types.indexOf('switch') >= 0);
  }

  function scoreSentence(prevServer) {
    var m = S.match; if (!m) return '';
    var srv = E.server(m), st = srv.team;
    var a = m.cur.a, b = m.cur.b;
    var s1 = st === 0 ? a : b, s2 = st === 0 ? b : a;
    var sit = E.situation(m);
    var txt = s1 === s2 && !sit.deuce ? V.sayNum(s1) + ' all' : V.sayNum(s1) + ', ' + V.sayNum(s2);
    if (sit.deuce) txt = 'Deuce';
    if (sit.matchPoint >= 0) txt += '. Match point, ' + m.teams[sit.matchPoint].name;
    else if (sit.gamePoint >= 0) txt += '. Game point, ' + m.teams[sit.gamePoint].name;
    var changed = !prevServer || prevServer.team !== st || prevServer.player !== srv.player;
    if (changed || a + b === 0) txt += '. ' + (srv.player || m.teams[st].name) + ' to serve';
    return txt + '.';
  }
  function announceScore(prevServer, switchEnds) {
    if (!S.match) return;
    var t = scoreSentence(prevServer);
    if (switchEnds) t = 'Switch ends. ' + t;
    announce(t);
  }
  function announce(t, force) { if (S.settings.announcer || force) V.speak(t, { lang: S.settings.voiceLang }); }

  function saveToHistory(m) {
    var copy = JSON.parse(JSON.stringify(m));
    var i = S.history.findIndex(function (x) { return x.id === m.id; });
    if (i >= 0) S.history[i] = copy; else S.history.unshift(copy);
    save();
  }
  function removeFromHistory(id) {
    var i = S.history.findIndex(function (x) { return x.id === id; });
    if (i >= 0) { S.history.splice(i, 1); save(); }
  }

  function showGameOver() {
    var m = S.match; if (!m || !m.gameOver || m.finished) return;
    var w = m.cur.a > m.cur.b ? 0 : 1, gw = E.gamesWon(m); gw[w]++;
    openSheet('<div class="celebrate"><div class="eyebrow">Game ' + (m.games.length + 1) + '</div><div class="big">' + m.cur.a + '–' + m.cur.b + '</div><h3>' + esc(m.teams[w].name) + ' takes the game</h3><p class="muted">Games: ' + esc(m.teams[0].name) + ' ' + gw[0] + ' – ' + gw[1] + ' ' + esc(m.teams[1].name) + (m.rules.switchEnds ? ' · switch ends' : '') + '</p></div>' +
      '<div class="actions"><button class="btn primary" data-act="nextGame">' + I.play + 'Next game</button><button class="btn" data-act="undo">' + I.undo + 'Undo last point</button></div>', null, { modal: true });
  }
  function showMatchOver() {
    var m = S.match; if (!m || !m.finished) return;
    openSheet(matchSummaryHtml(m, true), null, { modal: true });
  }
  function matchSummaryHtml(m, live) {
    var w = m.winner, gw = E.gamesWon(m);
    var allLog = []; m.games.forEach(function (g) { allLog = allLog.concat(g.log); });
    var run = E.longestRun(allLog);
    var pts = [0, 0]; m.games.forEach(function (g) { pts[0] += g.a; pts[1] += g.b; });
    var h = '<div class="celebrate"><div class="trophy">🏆</div><div class="eyebrow" style="margin-top:8px">' + (live ? 'Match won' : fmtDate(m.startedAt)) + '</div><h3>' + esc(m.teams[w].name) + '</h3><div class="big">' + gw[0] + '–' + gw[1] + '</div></div>';
    h += '<table class="games-table"><tr><th></th>' + m.games.map(function (g, i) { return '<th>G' + (i + 1) + '</th>'; }).join('') + '</tr>' +
      [0, 1].map(function (i) { return '<tr><td><span class="row" style="gap:6px"><span class="dot" style="background:' + colorById(m.teams[i].color).hex + '"></span>' + esc(m.teams[i].name) + '</span></td>' + m.games.map(function (g) { var s = i ? g.b : g.a, o = i ? g.a : g.b; return '<td class="' + (s > o ? 'w' : '') + '">' + s + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
    h += '<div class="stat-grid" style="margin-top:14px"><div class="stat glass"><b>' + E.fmtTime(E.elapsed(m)) + '</b><span>Duration</span></div><div class="stat glass"><b>' + pts[0] + ':' + pts[1] + '</b><span>Points</span></div><div class="stat glass"><b>' + run[0] + ':' + run[1] + '</b><span>Best run</span></div></div>';
    h += '<div class="momentum" style="height:70px;margin:0 0 6px">' + momentumSvg(allLog, m) + '</div>';
    h += '<div class="actions">';
    if (live) h += '<button class="btn primary" data-act="rematch">' + I.swap + 'Rematch</button><div class="row" style="gap:10px"><button class="btn" style="flex:1" data-act="share">' + I.share + 'Share</button><button class="btn" style="flex:1" data-act="undo">' + I.undo + 'Undo</button></div><button class="btn" data-act="done">' + I.check + 'Done</button>';
    else h += '<button class="btn primary" data-act="rematchOld" data-id="' + m.id + '">' + I.swap + 'Rematch</button><div class="row" style="gap:10px"><button class="btn" style="flex:1" data-act="shareOld" data-id="' + m.id + '">' + I.share + 'Share</button><button class="btn" style="flex:1;color:#ff6b7a" data-act="deleteMatch" data-id="' + m.id + '">' + I.trash + 'Delete</button></div>';
    return h + '</div>';
  }
  function openMatch(id) {
    var m = S.history.filter(function (x) { return x.id === id; })[0];
    if (m) openSheet(matchSummaryHtml(m, false));
  }

  function showTimeout(team) {
    var m = S.match; if (!m) return;
    var who = team != null ? m.teams[team].name : '';
    if (team != null) { m.timeouts[team]++; save(); }
    announce('Time out' + (who ? ', ' + who : '') + '. One minute.');
    var total = 60, left = total, C = 2 * Math.PI * 88;
    openSheet('<div class="celebrate"><div class="eyebrow">Timeout' + (who ? ' · ' + esc(who) : '') + '</div><div class="timeout-ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" stroke="var(--sep)" stroke-width="12" fill="none"/><circle id="toRing" cx="100" cy="100" r="88" stroke="url(#tg)" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="0" style="transition:stroke-dashoffset 1s linear"/><defs><linearGradient id="tg"><stop offset="0" stop-color="#ff5a3c"/><stop offset="1" stop-color="#8b5cff"/></linearGradient></defs></svg><b id="toNum">60</b></div></div><div class="actions"><button class="btn primary" data-act="closeSheet">Resume play</button></div>');
    timeoutTimer = setInterval(function () {
      left--;
      var n = $('#toNum'), r = $('#toRing');
      if (!n) { clearInterval(timeoutTimer); timeoutTimer = null; return; }
      n.textContent = left; r.setAttribute('stroke-dashoffset', String(C * (1 - left / total)));
      if (left === 10) announce('Ten seconds.');
      if (left <= 3 && left > 0) sfx.beep();
      if (left <= 0) { sfx.game(); announce('Time. Resume play.'); closeSheet(); }
    }, 1000);
  }

  // ---------------- Share image ----------------
  function shareMatch(m) {
    var c = document.createElement('canvas'), W = 1080, H = 1350; c.width = W; c.height = H;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1b2a6b'); g.addColorStop(.55, '#0d1333'); g.addColorStop(1, '#05070f');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    [[colorById(m.teams[0].color).hex, 200, 250], [colorById(m.teams[1].color).hex, 900, 1100]].forEach(function (b) {
      var r = x.createRadialGradient(b[1], b[2], 0, b[1], b[2], 600); r.addColorStop(0, b[0] + '99'); r.addColorStop(1, b[0] + '00'); x.fillStyle = r; x.fillRect(0, 0, W, H);
    });
    function rr(X, Y, w, h, rad) { x.beginPath(); x.moveTo(X + rad, Y); x.arcTo(X + w, Y, X + w, Y + h, rad); x.arcTo(X + w, Y + h, X, Y + h, rad); x.arcTo(X, Y + h, X, Y, rad); x.arcTo(X, Y, X + w, Y, rad); x.closePath(); }
    x.fillStyle = 'rgba(255,255,255,.1)'; x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 2;
    rr(70, 300, W - 140, 860, 56); x.fill(); x.stroke();
    var font = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    x.fillStyle = '#fff'; x.textAlign = 'left';
    x.font = '800 64px ' + font; x.fillText('Rally', 200, 175);
    x.font = '600 30px ' + font; x.fillStyle = 'rgba(255,255,255,.65)'; x.fillText('Table tennis · ' + new Date(m.startedAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }), 200, 220);
    var img = new Image();
    img.onload = function () {
      x.save(); rr(70, 115, 110, 110, 26); x.clip(); x.drawImage(img, 70, 115, 110, 110); x.restore();
      finish();
    };
    img.onerror = finish;
    img.src = 'icons/icon-192.png';
    function finish() {
      var gw = E.gamesWon(m);
      x.textAlign = 'center'; x.fillStyle = '#ffd166'; x.font = '700 34px ' + font; x.fillText('🏆  ' + m.teams[m.winner].name + ' wins', W / 2, 400);
      [0, 1].forEach(function (i) {
        var cx = i ? W * .72 : W * .28;
        x.fillStyle = colorById(m.teams[i].color).hex; x.beginPath(); x.arc(cx, 500, 16, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.font = '700 44px ' + font; x.fillText(trim(m.teams[i].name, 14), cx, 580);
        x.font = '800 220px ' + font; x.fillText(String(gw[i]), cx, 800);
      });
      x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '800 120px ' + font; x.fillText('–', W / 2, 770);
      x.font = '600 40px ' + font; x.fillStyle = 'rgba(255,255,255,.85)';
      var gs = m.games.map(function (g) { return g.a + '–' + g.b; });
      x.fillText(gs.join('   '), W / 2, 930);
      x.font = '600 30px ' + font; x.fillStyle = 'rgba(255,255,255,.6)';
      x.fillText('Duration ' + E.fmtTime(E.elapsed(m)) + '  ·  Best of ' + m.rules.bestOf + '  ·  to ' + m.rules.pointsToWin, W / 2, 1010);
      x.fillText('Scored with Rally · rslimited.me/rally', W / 2, 1260);
      c.toBlob(function (blob) {
        var file = new File([blob], 'rally-match.png', { type: 'image/png' });
        var text = m.teams[0].name + ' ' + gw[0] + '–' + gw[1] + ' ' + m.teams[1].name + ' (' + gs.join(', ') + ')';
        if (isNative && window.RallyNative.shareImage) {
          var rd = new FileReader(); rd.onload = function () { try { window.RallyNative.shareImage(rd.result, text); } catch (e) { /* ignore */ } }; rd.readAsDataURL(blob); return;
        }
        if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], text: text }).catch(function () { /* cancelled */ }); }
        else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rally-match.png'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('Image saved'); }
      }, 'image/png');
    }
    function trim(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  }

  // ================= Scoreboard =================
  function openBoard() {
    boardOpen = true;
    var b = $('#board'); b.classList.remove('hidden');
    renderBoard();
    keepAwake(true);
    clearInterval(tick); tick = setInterval(updateClock, 1000);
    if (S.settings.autoListen && V.supported() && !V.isOn()) startVoice();
    try { history.pushState({ board: 1 }, ''); } catch (e) { /* ignore */ }
  }
  function closeBoard(fromPop) {
    boardOpen = false;
    $('#board').classList.add('hidden');
    keepAwake(false);
    clearInterval(tick);
    closeSheet();
    if (!fromPop) { try { if (history.state && history.state.board) history.back(); } catch (e) { /* ignore */ } }
    render();
  }
  window.addEventListener('popstate', function () { if (boardOpen) closeBoard(true); });

  function updateClock() { var el = $('#boardClock'); if (el && S.match) el.textContent = E.fmtTime(E.elapsed(S.match)); }

  function renderBoard(scoredTeam, ev) {
    var m = S.match, b = $('#board'); if (!m) return;
    var srv = E.server(m), sit = E.situation(m), gw = E.gamesWon(m), need = E.gamesNeeded(m);
    var order = m.swapped ? [1, 0] : [0, 1];
    var h = '<div class="mesh"><i></i><i></i><i></i></div>';
    h += '<div class="board-top"><button class="icon-btn" data-act="closeBoard" aria-label="Back">' + I.back + '</button>' +
      '<div class="meta"><b>Game ' + (m.games.length + (m.gameOver && !m.finished ? 1 : m.finished ? 0 : 1)) + ' · Best of ' + m.rules.bestOf + '</b><span id="boardClock">' + E.fmtTime(E.elapsed(m)) + '</span></div>' + micBtn() +
      '<button class="icon-btn" data-act="fullscreen" aria-label="Full screen">' + I.expand + '</button></div>';
    h += '<div class="courts">';
    order.forEach(function (i) {
      var t = m.teams[i], col = colorById(t.color), score = i ? m.cur.b : m.cur.a;
      var tag = sit.matchPoint === i ? 'Match point' : sit.gamePoint === i ? 'Game point' : '';
      var dots = ''; for (var k = 0; k < need; k++) dots += '<i class="' + (k < gw[i] ? 'won' : '') + '"></i>';
      h += '<div class="side' + (srv.team === i && !m.gameOver && !m.finished ? ' serving' : '') + '" style="--c:' + col.hex + '" data-act="point" data-team="' + i + '" role="button" aria-label="Point to ' + esc(t.name) + '">' +
        '<span class="tag' + (tag ? ' show' : '') + '">' + (tag || '&nbsp;') + '</span>' +
        '<span class="serve-ball">' + (srv.team === i ? esc(srv.player || 'Serve') : 'Serve') + '</span>' +
        '<div class="name">' + esc(t.name) + '</div>' + (t.players.length ? '<div class="players">' + esc(t.players.join(' · ')) + '</div>' : '') +
        '<div class="score" data-score="' + i + '">' + score + '</div><div class="games-dots">' + dots + '</div>' +
        '<button class="icon-btn minus" data-act="minus" data-team="' + i + '" aria-label="Remove point from ' + esc(t.name) + '">' + I.minus + '</button></div>';
    });
    h += '<div class="status-pill glass' + (sit.deuce ? ' show' : '') + '">Deuce</div></div>';
    h += '<div class="momentum">' + momentumSvg(m.cur.log, m) + '</div>';
    h += '<div class="board-bottom"><div class="dock glass">' +
      '<button class="icon-btn" data-act="undo" aria-label="Undo">' + I.undo + '</button>' +
      '<button class="icon-btn" data-act="redo" aria-label="Redo">' + I.redo + '</button>' +
      '<button class="icon-btn" data-act="swap" aria-label="Switch sides">' + I.swap + '</button>' +
      '<button class="icon-btn" data-act="timeout" aria-label="Timeout">' + I.timer + '</button>' +
      '<button class="icon-btn" data-act="sayScore" aria-label="Read the score">' + I.speaker + '</button>' +
      '<button class="icon-btn" data-act="endMatch" aria-label="End match">' + I.flag + '</button></div></div>';
    b.innerHTML = h;
    updateMicButtons();
    if (scoredTeam != null) {
      var sc = $('[data-score="' + scoredTeam + '"]', b); if (sc) sc.classList.add('bump');
      var side = sc && sc.closest('.side');
      if (side) {
        if (ev && ev.clientX != null) { var r = side.getBoundingClientRect(); side.style.setProperty('--fx', (ev.clientX - r.left) + 'px'); side.style.setProperty('--fy', (ev.clientY - r.top) + 'px'); }
        side.classList.add('flash');
      }
    }
  }

  function momentumSvg(log, m) {
    var s = E.leadSeries(log), W = 300, H = 40, n = Math.max(s.length - 1, 10);
    var mx = Math.max(3, Math.max.apply(null, s.map(Math.abs)));
    var c0 = colorById(m.teams[0].color).hex, c1 = colorById(m.teams[1].color).hex;
    var pts = s.map(function (v, i) { return (i / n * W).toFixed(1) + ',' + (H / 2 - v / mx * (H / 2 - 3)).toFixed(1); });
    var id = 'mg' + Math.random().toString(36).slice(2, 7);
    var area = 'M0,' + H / 2 + ' L' + pts.join(' L') + ' L' + (((s.length - 1) / n) * W).toFixed(1) + ',' + H / 2 + 'Z';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-label="Momentum chart"><defs><clipPath id="' + id + 'a"><rect width="' + W + '" height="' + H / 2 + '"/></clipPath><clipPath id="' + id + 'b"><rect y="' + H / 2 + '" width="' + W + '" height="' + H / 2 + '"/></clipPath></defs>' +
      '<line x1="0" x2="' + W + '" y1="' + H / 2 + '" y2="' + H / 2 + '" stroke="var(--sep)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>' +
      '<path d="' + area + '" fill="' + c0 + '" opacity=".35" clip-path="url(#' + id + 'a)"/><path d="' + area + '" fill="' + c1 + '" opacity=".35" clip-path="url(#' + id + 'b)"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--text)" stroke-opacity=".7" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';
  }

  // ================= Voice =================
  var voiceState = 'off';
  function updateMicButtons() {
    $$('.mic-orb').forEach(function (b) {
      b.classList.toggle('listening', voiceState === 'listening' || voiceState === 'awake');
      b.classList.toggle('awake', voiceState === 'awake');
      b.innerHTML = voiceState === 'off' || voiceState === 'denied' || voiceState === 'unsupported' ? I.micOff : I.mic;
      b.setAttribute('aria-pressed', V.isOn() ? 'true' : 'false');
    });
  }
  function voiceContext() {
    var m = S.match;
    if (!m) return null;
    return { teams: m.teams.map(function (t) { return { name: t.name, players: t.players, color: colorById(t.color) }; }), leftTeam: m.swapped ? 1 : 0 };
  }
  function startVoice() {
    if (!V.supported()) { openVoiceHelp(true); return; }
    audio(); // unlock audio on the same gesture
    V.start({ lang: S.settings.voiceLang, wakeRequired: S.settings.wakeWord });
    voiceToast('Rally is listening', S.settings.wakeWord ? 'Say “Hey Rally” and a command' : 'Say a command', 3200);
  }
  V.configure({
    lang: S.settings.voiceLang,
    wakeRequired: S.settings.wakeWord,
    getContext: voiceContext,
    onState: function (s) {
      var prev = voiceState; voiceState = s; updateMicButtons();
      if (s === 'awake' && prev !== 'awake') { sfx.wake(); haptic(10); voiceToast('Hey!', 'Listening for a command…', 6500); }
      if (s === 'denied') { toast('Microphone permission was blocked'); }
    },
    onWake: function () { /* handled in onState */ },
    onCommand: function (cmd, raw) { runVoiceCommand(cmd, raw); },
    onUnknown: function (raw) { voiceToast('Didn’t catch that', '“' + raw + '”'); announce('Sorry, I didn\'t get that.', true); }
  });

  function runVoiceCommand(cmd, raw) {
    var m = S.match, live = m && !m.finished;
    var needsMatch = ['point', 'minus', 'undo', 'redo', 'swap', 'timeout', 'score', 'whoServes', 'set', 'nextGame', 'endMatch', 'ask'];
    if (needsMatch.indexOf(cmd.action) >= 0 && !m) { voiceToast('No match running', '“' + raw + '”'); V.speak('There\'s no match running. Say: new match.'); return; }
    if (!boardOpen && m && needsMatch.indexOf(cmd.action) >= 0) openBoard();
    switch (cmd.action) {
      case 'point':
        if (!live) { showMatchOver(); return; }
        if (m.gameOver) { voiceToast('Game over', 'Say “next game” to continue'); V.speak('This game is over. Say next game.'); return; }
        voiceToast('Point · ' + m.teams[cmd.team].name, '“' + raw + '”');
        point(cmd.team);
        break;
      case 'minus': voiceToast('Point removed · ' + m.teams[cmd.team].name, '“' + raw + '”'); minus(cmd.team); break;
      case 'undo': voiceToast('Undo', '“' + raw + '”'); undo(); break;
      case 'redo': voiceToast('Redo', '“' + raw + '”'); redo(); break;
      case 'swap': voiceToast('Switching sides', '“' + raw + '”'); swapSides(); V.speak('Sides switched.'); break;
      case 'timeout': voiceToast('Timeout', '“' + raw + '”'); showTimeout(cmd.team); break;
      case 'score': voiceToast('Score', scoreSentence()); announce(fullScoreSentence(), true); break;
      case 'whoServes': var sv = E.server(m); V.speak((sv.player || m.teams[sv.team].name) + ' to serve.'); voiceToast('Serving', sv.player || m.teams[sv.team].name); break;
      case 'set': voiceToast('Score set', cmd.a + '–' + cmd.b); setScore(cmd.a, cmd.b); break;
      case 'nextGame': if (m.gameOver && !m.finished) actions.nextGame(); else if (m.finished) actions.rematch(); else V.speak('The game isn\'t over yet.'); break;
      case 'newMatch':
        if (m && m.finished) { rematch(m); voiceToast('Rematch', 'New match started'); }
        else if (m) { V.speak('A match is in progress. Say: end match, first.'); }
        else { closeSheet(); setup = setup || defaultSetup(); startMatchFromSetup(); voiceToast('New match', 'Good luck!'); }
        break;
      case 'endMatch': actions.endMatch(); break;
      case 'mute': S.settings.announcer = false; save(); voiceToast('Announcer muted', ''); if (view === 'settings') render(); break;
      case 'unmute': S.settings.announcer = true; save(); V.speak('Announcer on.'); voiceToast('Announcer on', ''); if (view === 'settings') render(); break;
      case 'sleep': V.speak('Okay, mic off.'); V.stop(); break;
      case 'help': openVoiceHelp(); V.speak('Say hey Rally, then a name, left or right to add a point. Or say undo, score, switch sides, timeout or next game.'); break;
      case 'ask': V.speak('Point to who? Say a name, left, or right.'); V.wake(); break;
    }
  }
  function fullScoreSentence() {
    var m = S.match; if (!m) return '';
    var gw = E.gamesWon(m);
    var t = m.teams[0].name + ' ' + V.sayNum(m.cur.a) + ', ' + m.teams[1].name + ' ' + V.sayNum(m.cur.b) + '.';
    if (m.games.length) t += ' Games ' + gw[0] + ' to ' + gw[1] + '.';
    var sv = E.server(m); if (!m.gameOver) t += ' ' + (sv.player || m.teams[sv.team].name) + ' to serve.';
    return t;
  }

  function openVoiceHelp(unsupported) {
    var name = S.match ? S.match.teams[0].name : (setup ? teamLabel(0) : 'Ali');
    openSheet('<h3>Hey Rally</h3><p class="muted">Your voice umpire. Tap the mic, then speak from anywhere near the table. Rally only listens while the app is open on screen.</p>' +
      (unsupported ? '<div class="card glass" style="border-color:#ffb547"><b>Voice isn’t available in this browser.</b><div class="muted" style="font-size:14px;margin-top:4px">Use Chrome on Android, Safari on iPhone, or the Rally Android app.</div></div>' : '') +
      '<div class="section-title">Score</div><div class="cmd-list"><code>Hey Rally, point to ' + esc(name) + '</code><code>Hey Rally, point left / point right</code><code>Hey Rally, point red</code><code>Hey Rally, minus one ' + esc(name) + '</code><code>Hey Rally, set score 7 5</code><code>Hey Rally, undo</code></div>' +
      '<div class="section-title">Match</div><div class="cmd-list"><code>Hey Rally, what’s the score?</code><code>Hey Rally, who’s serving?</code><code>Hey Rally, switch sides</code><code>Hey Rally, timeout ' + esc(name) + '</code><code>Hey Rally, next game</code><code>Hey Rally, new match · rematch</code><code>Hey Rally, end match</code></div>' +
      '<div class="section-title">Assistant</div><div class="cmd-list"><code>Hey Rally, mute · unmute</code><code>Hey Rally, stop listening</code></div>' +
      '<p class="muted" style="font-size:13px">Tip: say “Hey Rally”, wait for the chime, then say the command. Turn off “Require Hey Rally” in Settings to skip the wake word.</p>' +
      '<div class="actions">' + (V.supported() ? '<button class="btn primary" data-act="micStartClose">' + I.mic + (V.isOn() ? 'Listening' : 'Start listening') + '</button>' : '') + '<button class="btn" data-act="closeSheet">Close</button></div>');
  }

  // ================= Actions =================
  var actions = {
    start: function () { startMatchFromSetup(); },
    resume: function () { openBoard(); },
    closeBoard: function () { closeBoard(); },
    point: function (el, e) { if (e.target.closest('.minus')) return; point(+el.dataset.team, e); },
    minus: function (el, e) { e.stopPropagation(); minus(+el.dataset.team); },
    undo: function () { undo(); },
    redo: function () { redo(); },
    swap: function () { swapSides(); },
    timeout: function () {
      var m = S.match; if (!m) return;
      openSheet('<h3>Timeout</h3><p class="muted">Each player or team may take one 1-minute timeout per match.</p><div class="actions">' + [0, 1].map(function (i) { return '<button class="btn" data-act="timeoutFor" data-team="' + i + '"><span class="dot" style="background:' + colorById(m.teams[i].color).hex + '"></span>' + esc(m.teams[i].name) + (m.timeouts[i] ? ' · used' : '') + '</button>'; }).join('') + '<button class="btn" data-act="closeSheet">Cancel</button></div>');
    },
    timeoutFor: function (el) { showTimeout(+el.dataset.team); },
    sayScore: function () { voiceToast('Score', scoreSentence()); announce(fullScoreSentence(), true); },
    endMatch: function () {
      var m = S.match; if (!m) return;
      if (m.finished) { showMatchOver(); return; }
      openSheet('<h3>End this match?</h3><p class="muted">You can keep it in history as an unfinished match or discard it.</p><div class="actions"><button class="btn primary" data-act="abandonSave">Save to history</button><button class="btn" data-act="abandon" style="color:#ff6b7a">Discard match</button><button class="btn" data-act="closeSheet">Keep playing</button></div>');
    },
    abandonSave: function () {
      var m = S.match;
      if (m.cur.a + m.cur.b > 0 && !m.gameOver) m.games.push({ a: m.cur.a, b: m.cur.b, log: m.cur.log.slice(), ms: Date.now() - m.cur.startedAt });
      else if (m.gameOver) m.games.push({ a: m.cur.a, b: m.cur.b, log: m.cur.log.slice(), ms: Date.now() - m.cur.startedAt });
      if (!m.games.length) { actions.abandon(); return; }
      var gw = E.gamesWon(m), pts = [0, 0]; m.games.forEach(function (g) { pts[0] += g.a; pts[1] += g.b; });
      m.winner = gw[0] !== gw[1] ? (gw[0] > gw[1] ? 0 : 1) : (pts[0] >= pts[1] ? 0 : 1);
      m.finished = true; m.endedAt = Date.now(); m.unfinished = true;
      saveToHistory(m); S.match = null; save(); closeSheet(); closeBoard(); toast('Saved to history');
    },
    abandon: function () { S.match = null; save(); closeSheet(); closeBoard(); toast('Match discarded'); },
    nextGame: function () {
      var m = S.match; if (!m) return;
      snapshot(); E.nextGame(m); save(); closeSheet(); renderBoard();
      var sv = E.server(m);
      announce('Game ' + (m.games.length + 1) + '. ' + (sv.player || m.teams[sv.team].name) + ' to serve. Love all.');
      if (m.rules.switchEnds) toast('Switch ends');
    },
    rematch: function () { rematch(S.match); },
    rematchOld: function (el) { var m = S.history.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!m) return; if (S.match && !S.match.finished) { toast('Finish the live match first'); return; } rematch(m); },
    done: function () { closeSheet(); S.match = null; save(); closeBoard(); view = 'history'; render(); },
    share: function () { shareMatch(S.match); },
    shareOld: function (el) { var m = S.history.filter(function (x) { return x.id === el.dataset.id; })[0]; if (m) shareMatch(m); },
    deleteMatch: function (el) { removeFromHistory(el.dataset.id); closeSheet(); render(); toast('Match deleted'); },
    closeSheet: function () { closeSheet(); },
    mic: function () {
      if (V.isOn()) { V.stop(); toast('Voice off'); }
      else startVoice();
    },
    micStartClose: function () { closeSheet(); if (!V.isOn()) startVoice(); },
    voiceHelp: function () { openVoiceHelp(); },
    testVoice: function () { V.speak('Seven, five. Game point, ' + (S.players[0] ? S.players[0].name : 'Ali') + '.', { lang: S.settings.voiceLang }); },
    fullscreen: function () {
      var d = document.documentElement;
      if (document.fullscreenElement) document.exitFullscreen();
      else if (d.requestFullscreen) d.requestFullscreen().then(function () { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () { /* ignore */ }); }).catch(function () { toast('Full screen isn’t available here'); });
      else toast('Full screen isn’t available here');
    },
    addPlayer: function () { addPlayer(); },
    install: function () { if (!installEvt) return; installEvt.prompt(); installEvt.userChoice.finally(function () { installEvt = null; render(); }); },
    export: function () {
      var blob = new Blob([JSON.stringify({ app: 'rally', version: 1, exportedAt: new Date().toISOString(), history: S.history, players: S.players }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rally-history.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    },
    clearHistory: function () {
      openSheet('<h3>Delete all history?</h3><p class="muted">This removes ' + S.history.length + ' matches and all stats from this device. It can’t be undone.</p><div class="actions"><button class="btn" style="color:#ff6b7a" data-act="clearConfirm">Delete everything</button><button class="btn" data-act="closeSheet">Cancel</button></div>');
    },
    clearConfirm: function () { S.history = []; save(); closeSheet(); render(); toast('History deleted'); }
  };

  function importFile(e) {
    var f = e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.history)) throw new Error('bad');
        var ids = {}; S.history.forEach(function (m) { ids[m.id] = 1; });
        var added = 0;
        d.history.forEach(function (m) { if (m && m.id && m.teams && m.games && !ids[m.id]) { S.history.push(m); added++; } });
        S.history.sort(function (a, b) { return b.startedAt - a.startedAt; });
        (d.players || []).forEach(function (p) { if (p && p.name && !S.players.some(function (x) { return x.name.toLowerCase() === p.name.toLowerCase(); })) S.players.push(p); });
        save(); render(); toast('Imported ' + added + ' matches');
      } catch (err) { toast('That file isn’t a Rally export'); }
    };
    r.readAsText(f);
  }

  // Keyboard shortcuts on the scoreboard
  document.addEventListener('keydown', function (e) {
    if (!boardOpen || !S.match || e.target.matches('input,select,textarea')) return;
    var left = S.match.swapped ? 1 : 0, k = e.key.toLowerCase();
    if ($('#scrim')) { if (k === 'escape') closeSheet(); if (k === 'enter' && S.match.gameOver && !S.match.finished) actions.nextGame(); return; }
    if (k === 'arrowleft' || k === 'a') point(left);
    else if (k === 'arrowright' || k === 'l') point(1 - left);
    else if (k === 'z' || k === 'backspace') undo();
    else if (k === 'y') redo();
    else if (k === 's') swapSides();
    else if (k === ' ') { e.preventDefault(); actions.sayScore(); }
    else if (k === 'escape') closeBoard();
    else return;
    e.preventDefault();
  });

  // PWA install + service worker
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; if (view === 'settings') render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ }); });
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  // Native back button (Android app)
  window.RallyBack = function () {
    if ($('#scrim')) { closeSheet(); return true; }
    if (boardOpen) { closeBoard(true); return true; }
    if (view !== 'play') { view = 'play'; render(); return true; }
    return false;
  };

  // Boot
  render();
  if (S.match && !S.match.finished && /[?&]resume/.test(location.search)) openBoard();
  if (/[?&]voice/.test(location.search)) setTimeout(openVoiceHelp, 300);
  window.__rally = { actions: actions, S: S, point: point, undo: undo, runVoiceCommand: runVoiceCommand, render: render };
})();
