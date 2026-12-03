/* Rally match engine: pure rules, no DOM. */
(function () {
  'use strict';

  var COLORS = [
    { id: 'red', name: 'Red', hex: '#ff4d5e' },
    { id: 'blue', name: 'Blue', hex: '#3b8cff' },
    { id: 'green', name: 'Green', hex: '#2fd18a' },
    { id: 'orange', name: 'Orange', hex: '#ff9a3c' },
    { id: 'purple', name: 'Purple', hex: '#9b6bff' },
    { id: 'pink', name: 'Pink', hex: '#ff5fb2' },
    { id: 'teal', name: 'Teal', hex: '#22c7d6' },
    { id: 'yellow', name: 'Yellow', hex: '#f5c83a' }
  ];

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function newMatch(opts) {
    return {
      id: uid(),
      createdAt: Date.now(),
      startedAt: Date.now(),
      endedAt: null,
      pausedMs: 0,
      rules: {
        pointsToWin: opts.pointsToWin || 11,
        bestOf: opts.bestOf || 5,
        winBy2: opts.winBy2 !== false,
        serveEvery: opts.serveEvery || 2,
        switchEnds: opts.switchEnds !== false
      },
      doubles: !!opts.doubles,
      teams: [0, 1].map(function (i) {
        var t = opts.teams[i];
        return { name: t.name, color: t.color, players: (t.players || []).filter(Boolean) };
      }),
      firstServer: opts.firstServer || 0,
      games: [],              // finished games: {a, b, log: [0|1...], ms}
      cur: { a: 0, b: 0, log: [], startedAt: Date.now() },
      swapped: false,         // true when team 0 is shown on the right
      timeouts: [0, 0],
      finished: false,
      winner: null,
      gameOver: false         // current game finished, waiting for next game
    };
  }

  function scoreOf(game, i) { return i === 0 ? game.a : game.b; }

  function gamesWon(m) {
    var w = [0, 0];
    m.games.forEach(function (g) { w[g.a > g.b ? 0 : 1]++; });
    return w;
  }

  function gamesNeeded(m) { return Math.floor(m.rules.bestOf / 2) + 1; }

  function isGameWon(m, a, b) {
    var p = m.rules.pointsToWin;
    if (m.rules.winBy2) {
      if (a >= p && a - b >= 2) return 0;
      if (b >= p && b - a >= 2) return 1;
    } else {
      if (a >= p) return 0;
      if (b >= p) return 1;
    }
    return -1;
  }

  // Index of serve turn within the game (each turn = serveEvery points, then every point at deuce)
  function serveTurn(m, a, b) {
    var p = m.rules.pointsToWin, s = m.rules.serveEvery, total = a + b;
    var deuce = 2 * (p - 1);
    if (!m.rules.winBy2 || total < deuce) return Math.floor(total / s);
    return Math.floor(deuce / s) + (total - deuce);
  }

  function gameStartServer(m, gameIdx) { return (m.firstServer + gameIdx) % 2; }

  function server(m) {
    var g = m.games.length;
    var turn = serveTurn(m, m.cur.a, m.cur.b);
    var team = (gameStartServer(m, g) + turn) % 2;
    var player = null;
    if (m.doubles && m.teams[0].players.length === 2 && m.teams[1].players.length === 2) {
      // Rotation A1 → B1 → A2 → B2; receiver pairing flips each game.
      var st = gameStartServer(m, g);
      var ot = 1 - st;
      var shift = Math.floor(g / 2) % 2; // alternate first server of a team every other game
      var order = [[st, shift], [ot, 0], [st, 1 - shift], [ot, 1]];
      var o = order[turn % 4];
      team = o[0];
      player = m.teams[o[0]].players[o[1]];
    }
    return { team: team, player: player };
  }

  // Situation flags for the current game
  function situation(m) {
    var a = m.cur.a, b = m.cur.b, p = m.rules.pointsToWin;
    var res = { deuce: false, gamePoint: -1, matchPoint: -1 };
    if (m.gameOver || m.finished) return res;
    if (m.rules.winBy2 && a >= p - 1 && b >= p - 1 && a === b) res.deuce = true;
    var w = gamesWon(m), need = gamesNeeded(m);
    [0, 1].forEach(function (i) {
      var na = i === 0 ? a + 1 : a, nb = i === 1 ? b + 1 : b;
      if (isGameWon(m, na, nb) === i) {
        if (w[i] + 1 >= need) res.matchPoint = i; else res.gamePoint = i;
      }
    });
    return res;
  }

  // Deciding game: switch ends when a team first reaches 5 (for 11) / half way
  function isDecider(m) { return m.games.length === m.rules.bestOf - 1; }

  /**
   * Apply a point. Returns events: {type:'point'|'game'|'match'|'switch', ...}
   */
  function addPoint(m, team) {
    var ev = [];
    if (m.finished || m.gameOver) return ev;
    var before = Math.max(m.cur.a, m.cur.b);
    if (team === 0) m.cur.a++; else m.cur.b++;
    m.cur.log.push(team);
    ev.push({ type: 'point', team: team });
    var won = isGameWon(m, m.cur.a, m.cur.b);
    if (won >= 0) {
      m.gameOver = true;
      ev.push({ type: 'game', team: won, a: m.cur.a, b: m.cur.b });
      var w = gamesWon(m); w[won]++;
      if (w[won] >= gamesNeeded(m)) {
        m.finished = true; m.winner = won; m.endedAt = Date.now();
        commitGame(m);
        ev.push({ type: 'match', team: won });
      }
    } else if (m.rules.switchEnds && isDecider(m)) {
      var half = Math.ceil(m.rules.pointsToWin / 2) - 1; // 5 for 11, 10 for 21
      var after = Math.max(m.cur.a, m.cur.b);
      if (before < half && after === half && !m.cur.switched) {
        m.cur.switched = true; m.swapped = !m.swapped;
        ev.push({ type: 'switch' });
      }
    }
    return ev;
  }

  function removePoint(m, team) {
    if (m.finished) return false;
    var s = team === 0 ? m.cur.a : m.cur.b;
    if (s <= 0) return false;
    // remove last occurrence from log
    for (var i = m.cur.log.length - 1; i >= 0; i--) { if (m.cur.log[i] === team) { m.cur.log.splice(i, 1); break; } }
    if (team === 0) m.cur.a--; else m.cur.b--;
    m.gameOver = isGameWon(m, m.cur.a, m.cur.b) >= 0;
    return true;
  }

  function commitGame(m) {
    m.games.push({ a: m.cur.a, b: m.cur.b, log: m.cur.log.slice(), ms: Date.now() - m.cur.startedAt });
  }

  function nextGame(m) {
    if (!m.gameOver || m.finished) return false;
    commitGame(m);
    m.cur = { a: 0, b: 0, log: [], startedAt: Date.now() };
    m.gameOver = false;
    if (m.rules.switchEnds) m.swapped = !m.swapped;
    return true;
  }

  function elapsed(m) { return (m.endedAt || Date.now()) - m.startedAt; }

  function fmtTime(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
    return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + String(se).padStart(2, '0');
  }

  // Lead history for momentum chart
  function leadSeries(log) {
    var d = 0, out = [0];
    log.forEach(function (t) { d += t === 0 ? 1 : -1; out.push(d); });
    return out;
  }

  // Longest run of consecutive points per team in a log
  function longestRun(log) {
    var best = [0, 0], run = 0, last = -1;
    log.forEach(function (t) { run = t === last ? run + 1 : 1; last = t; if (run > best[t]) best[t] = run; });
    return best;
  }

  window.RallyEngine = {
    COLORS: COLORS, uid: uid, newMatch: newMatch, gamesWon: gamesWon, gamesNeeded: gamesNeeded,
    server: server, situation: situation, addPoint: addPoint, removePoint: removePoint, nextGame: nextGame,
    elapsed: elapsed, fmtTime: fmtTime, leadSeries: leadSeries, longestRun: longestRun, isGameWon: isGameWon, scoreOf: scoreOf
  };
})();
