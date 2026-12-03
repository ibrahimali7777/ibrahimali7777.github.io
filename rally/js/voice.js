/* Rally voice assistant: wake word "Hey Rally", command parsing, spoken announcements.
   Uses the Web Speech API in browsers and the native bridge (window.RallyNative) inside the Android app. */
(function () {
  'use strict';

  var NUM = { zero: 0, oh: 0, love: 0, nil: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, 'twenty one': 21 };
  var NUM_WORDS = ['love','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','twenty one','twenty two','twenty three','twenty four','twenty five'];

  // Wake phrase and common mis-hearings of "Rally"
  var WAKE_RE = /\b(?:(?:hey|hi|hay|a|ok|okay|yo)\s+)?(?:rally|rallies|ralli|rallie|ralley|raleigh|rali|really|riley|rolly|wally|holly|rawly)\b[\s,.!]*/i;
  var WAKE_STRICT_RE = /\b(?:hey|hi|hay|ok|okay|yo)\s+(?:rally|rallies|ralli|rallie|ralley|raleigh|rali|really|riley|rolly|wally|holly|rawly)\b|\brally\b/i;

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function hasWord(t, w) { return new RegExp('(^|\\s)' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)').test(t); }

  function toNum(w) {
    if (w == null) return null;
    if (/^\d+$/.test(w)) return parseInt(w, 10);
    return NUM.hasOwnProperty(w) ? NUM[w] : null;
  }

  /**
   * ctx: { teams:[{name, color:{name}, players:[]}], leftTeam: 0|1 }
   * returns { action, team?, a?, b? } or null
   */
  function parse(raw, ctx) {
    var t = norm(raw).replace(WAKE_RE, '').trim();
    if (!t) return null;

    var team = findTeam(t, ctx);

    if (/\b(undo|take (that|it) back|cancel( that)?|go back|oops|my mistake|scratch that)\b/.test(t)) return { action: 'undo' };
    if (/\bredo\b/.test(t)) return { action: 'redo' };
    var setM = t.match(/\bset (?:the )?score (?:to )?(\d+|[a-z]+)(?: (?:to|and|by|dash))? (\d+|[a-z]+)\b/);
    if (setM && toNum(setM[1]) != null && toNum(setM[2]) != null) return { action: 'set', a: toNum(setM[1]), b: toNum(setM[2]) };
    if (/\b(next game|start (the )?next game|new game|continue|carry on)\b/.test(t)) return { action: 'nextGame' };
    if (/\b(new match|rematch|restart( the)? match|start over|reset (the )?match)\b/.test(t)) return { action: 'newMatch' };
    if (/\b(end|finish|stop) (the )?match\b/.test(t)) return { action: 'endMatch' };
    if (/\b(swap|switch|change) (sides|ends|side|courts?)\b|\bswap\b/.test(t)) return { action: 'swap' };
    if (/\btime ?out\b/.test(t)) return { action: 'timeout', team: team };
    if (/\b(un ?mute|announcer on|voice on|start talking|speak up)\b/.test(t)) return { action: 'unmute' };
    if (/\b(mute|be quiet|quiet|silence|announcer off|voice off|stop talking)\b/.test(t)) return { action: 'mute' };
    if (/\b(who('s| is)? serv(e|es|ing)|whose serve|who serves)\b/.test(t)) return { action: 'whoServes' };
    if (/\b(stop listening|go to sleep|goodbye|good bye|turn off (the )?mic)\b/.test(t)) return { action: 'sleep' };
    if (/\b(help|what can (you|i) (do|say))\b/.test(t)) return { action: 'help' };

    if (/\b(minus|remove|take away|take off|subtract|deduct|wrong point|not a point|no point|delete)\b/.test(t)) {
      return team != null ? { action: 'minus', team: team } : { action: 'ask' };
    }
    if (team == null && /\b(what('s| is)? the score|what's the score|tell me the score|read (the )?score|announce|score please|current score|score)\b/.test(t)) return { action: 'score' };

    if (team != null) return { action: 'point', team: team };
    if (/\b(point|plus one|add one|score)\b/.test(t)) return { action: 'ask' };
    return null;
  }

  function findTeam(t, ctx) {
    if (!ctx || !ctx.teams) return null;
    var left = ctx.leftTeam || 0;
    // Explicit names first (longest match wins)
    var best = null, bestLen = 0;
    ctx.teams.forEach(function (tm, i) {
      var names = [tm.name].concat(tm.players || []);
      names.forEach(function (n) {
        var nn = norm(n);
        if (!nn) return;
        if (nn.length > bestLen && hasWord(t, nn)) { best = i; bestLen = nn.length; }
        nn.split(' ').forEach(function (tok) {
          if (tok.length >= 3 && !/^(team|the|and|player)$/.test(tok) && tok.length > bestLen && hasWord(t, tok)) { best = i; bestLen = tok.length; }
        });
      });
    });
    if (best != null) return best;
    // Colors
    for (var i = 0; i < ctx.teams.length; i++) {
      var c = ctx.teams[i].color;
      if (c && c.name && hasWord(t, c.name.toLowerCase())) return i;
    }
    if (/\bleft\b/.test(t)) return left;
    if (/\bright\b/.test(t)) return 1 - left;
    if (/\b(player|team|side) (one|1|won|a)\b|\bhome\b|\bfirst\b/.test(t)) return 0;
    if (/\b(player|team|side) (two|2|to|too|b|be)\b|\baway\b|\bsecond\b/.test(t)) return 1;
    if (/\b(me|mine|my point|i (won|got))\b/.test(t) && ctx.meTeam != null) return ctx.meTeam;
    return null;
  }

  function sayNum(n) { return n === 0 ? 'love' : (NUM_WORDS[n] || String(n)); }

  // ---------------- Speech output ----------------
  var speaking = false, lastSpokeAt = 0, voiceCache = null;
  function pickVoice(lang) {
    if (!('speechSynthesis' in window)) return null;
    var vs = speechSynthesis.getVoices();
    if (!vs.length) return null;
    var pref = vs.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(lang.slice(0, 2).toLowerCase()) === 0; });
    var nice = pref.filter(function (v) { return /samantha|google us english|daniel|karen|siri|natural|enhanced|premium/i.test(v.name); });
    return nice[0] || pref[0] || vs[0];
  }
  function speak(text, opts) {
    opts = opts || {};
    if (!text) return;
    speaking = true; lastSpokeAt = Date.now();
    if (window.RallyNative && window.RallyNative.speak) {
      try { window.RallyNative.speak(text); } catch (e) { /* ignore */ }
      setTimeout(function () { speaking = false; lastSpokeAt = Date.now(); }, 400 + text.length * 70);
      return;
    }
    if (!('speechSynthesis' in window)) { speaking = false; return; }
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var lang = opts.lang || 'en-US';
      u.lang = lang; u.rate = opts.rate || 1.02; u.pitch = 1;
      voiceCache = voiceCache || pickVoice(lang);
      if (voiceCache) u.voice = voiceCache;
      u.onend = u.onerror = function () { speaking = false; lastSpokeAt = Date.now(); };
      speechSynthesis.speak(u);
    } catch (e) { speaking = false; }
  }
  if ('speechSynthesis' in window) { try { speechSynthesis.onvoiceschanged = function () { voiceCache = null; }; } catch (e) { /* ignore */ } }

  // ---------------- Speech input ----------------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, want = false, running = false, opts = {}, awakeUntil = 0, restartTimer = null, lastHandled = '';

  function native() { return window.RallyNative && window.RallyNative.startListening; }
  function supported() { return !!(SR || native()); }

  function setState(s) { if (opts.onState) opts.onState(s); }

  function handleText(text, isFinal) {
    if (!text) return;
    // Ignore our own announcements being picked up by the mic
    if (speaking || Date.now() - lastSpokeAt < 700) return;
    if (opts.onHeard) opts.onHeard(text, isFinal);
    if (!isFinal) {
      if (opts.wakeRequired && WAKE_STRICT_RE.test(norm(text)) && Date.now() > awakeUntil) wake();
      return;
    }
    var t = norm(text);
    if (t === lastHandled && Date.now() - (handleText.at || 0) < 1500) return;
    lastHandled = t; handleText.at = Date.now();
    var hasWake = WAKE_STRICT_RE.test(t);
    var stripped = t.replace(WAKE_RE, '').trim();
    var isAwake = Date.now() < awakeUntil;
    if (opts.wakeRequired && !hasWake && !isAwake) return;
    if (hasWake && !stripped) { wake(); if (opts.onWake) opts.onWake(); return; }
    var ctx = opts.getContext ? opts.getContext() : null;
    var cmd = parse(stripped || t, ctx);
    awakeUntil = 0; setState('listening');
    if (cmd) { if (opts.onCommand) opts.onCommand(cmd, text); }
    else if (hasWake || isAwake) { if (opts.onUnknown) opts.onUnknown(text); }
  }
  function wake() { awakeUntil = Date.now() + 7000; setState('awake'); setTimeout(function () { if (Date.now() >= awakeUntil && want) setState('listening'); }, 7100); }

  function start(o) {
    opts = Object.assign(opts, o || {});
    want = true;
    if (native()) {
      try { window.RallyNative.startListening(opts.lang || 'en-US'); setState('listening'); return true; } catch (e) { /* fall through */ }
    }
    if (!SR) { setState('unsupported'); return false; }
    if (running) return true;
    try {
      rec = new SR();
      rec.lang = opts.lang || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = function () { running = true; setState(Date.now() < awakeUntil ? 'awake' : 'listening'); };
      rec.onresult = function (e) {
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var r = e.results[i];
          handleText(r[0].transcript, r.isFinal);
        }
      };
      rec.onerror = function (e) {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { want = false; setState('denied'); }
      };
      rec.onend = function () {
        running = false;
        if (want) { clearTimeout(restartTimer); restartTimer = setTimeout(function () { if (want) start(); }, 250); }
        else setState('off');
      };
      rec.start();
      return true;
    } catch (e) {
      running = false;
      if (want) { clearTimeout(restartTimer); restartTimer = setTimeout(function () { if (want) start(); }, 1000); }
      return false;
    }
  }
  function stop() {
    want = false; awakeUntil = 0;
    clearTimeout(restartTimer);
    if (native()) { try { window.RallyNative.stopListening(); } catch (e) { /* ignore */ } }
    if (rec) { try { rec.abort(); } catch (e) { /* ignore */ } }
    running = false; setState('off');
  }
  function isOn() { return want; }

  // Native bridge callbacks (Android app)
  window.RallyVoiceNative = {
    onResult: function (text, isFinal) { handleText(text, isFinal !== false); },
    onState: function (s) { if (s === 'denied') want = false; if (s === 'listening' && Date.now() < awakeUntil) s = 'awake'; setState(s); },
    onSpeakDone: function () { speaking = false; lastSpokeAt = Date.now(); }
  };

  window.RallyVoice = { wake: wake, parse: parse, speak: speak, start: start, stop: stop, isOn: isOn, supported: supported, sayNum: sayNum, configure: function (o) { opts = Object.assign(opts, o); } };
})();
