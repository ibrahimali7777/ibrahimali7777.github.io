// HireBoard application: hash router, views, drag-and-drop board and actions.
(function () {
  'use strict';
  var S = window.Store;
  var main = document.getElementById('main');
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var today = function () { return S.ymd(new Date()); };
  var state = { job: '', q: '', cq: '', cStage: 'all', cJob: 'all', jobFilter: 'open' };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function find(arr, id) { return arr.find(function (x) { return x.id === id; }); }
  function job(id) { return find(S.db.jobs, id); }
  function cand(id) { return find(S.db.candidates, id); }
  function jTitle(id) { var j = job(id); return j ? j.title : 'Removed job'; }
  function money(n) { var c = S.db.company.currency; return (c ? c + ' ' : '') + Math.round(n || 0).toLocaleString(); }
  function salary(j) { if (!j.salaryMin && !j.salaryMax) return ''; if (!j.salaryMax || j.salaryMin === j.salaryMax) return money(j.salaryMin || j.salaryMax) + ' / month'; return money(j.salaryMin) + ' to ' + Math.round(j.salaryMax).toLocaleString() + ' / month'; }
  function fmtD(s, opts) { return s ? new Date(s + 'T00:00').toLocaleDateString(undefined, opts || { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }
  function fmtShort(s) { return fmtD(s, { weekday: 'short', day: 'numeric', month: 'short' }); }
  function fmtT(t) { if (!t) return ''; var p = t.split(':').map(Number); return ((p[0] % 12) || 12) + ':' + pad(p[1]) + ' ' + (p[0] < 12 ? 'AM' : 'PM'); }
  function daysAgo(s) { var n = Math.round((new Date(today() + 'T00:00') - new Date(s + 'T00:00')) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  var LABEL = { applied: 'Applied', interview: 'Interview', offer: 'Offer', hired: 'Hired', rejected: 'Rejected', open: 'Open', draft: 'Draft', closed: 'Closed',
    scheduled: 'Scheduled', done: 'Done', overdue: 'Feedback due', 'strong-yes': 'Strong yes', yes: 'Yes', no: 'No', 'strong-no': 'Strong no' };
  var RECS = ['strong-no', 'no', 'yes', 'strong-yes'];
  function pill(s) { return '<span class="pill s-' + s + '">' + (LABEL[s] || esc(s)) + '</span>'; }
  function opts(list, sel) { return list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); }
  var STAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';

  function ivsOf(cid) { return S.db.interviews.filter(function (i) { return i.candidateId === cid; }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }); }
  function ivAvg(iv) { var v = S.CRITERIA.map(function (c) { return Number(iv.scores[c[0]]) || 0; }).filter(Boolean); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; }
  function candScore(cid) {
    var all = []; ivsOf(cid).forEach(function (iv) { if (iv.status === 'done') S.CRITERIA.forEach(function (c) { var n = Number(iv.scores[c[0]]); if (n) all.push(n); }); });
    return all.length ? all.reduce(function (a, b) { return a + b; }, 0) / all.length : 0;
  }
  function scoreTag(v) { return v ? '<span class="score" title="Average interview score out of 5">' + STAR + v.toFixed(1) + '</span>' : ''; }
  function isOverdue(iv) { if (iv.status !== 'scheduled') return false; var t = today(); if (iv.date < t) return true; if (iv.date > t) return false; var n = new Date(); return iv.time && iv.time <= pad(n.getHours()) + ':' + pad(n.getMinutes()); }
  function nextStep(cid) {
    var ivs = ivsOf(cid).filter(function (i) { return i.status === 'scheduled'; });
    var due = ivs.find(isOverdue); if (due) return { due: true, iv: due };
    return ivs.length ? { iv: ivs[0] } : null;
  }
  function pipelineOf(jobId) { return S.db.candidates.filter(function (c) { return jobId === 'all' || c.jobId === jobId; }); }
  function stageCounts(jobId) { var o = {}; S.STAGES.forEach(function (s) { o[s] = 0; }); pipelineOf(jobId).forEach(function (c) { o[c.stage]++; }); return o; }
  function log(c, text) { (c.history = c.history || []).push({ at: today(), text: text }); }

  function toast(msg) {
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    document.getElementById('toast').appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }
  function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
  function modal(o) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="overlay"><form class="modal' + (o.wide ? ' wide' : '') + '" novalidate><div class="m-head"><h2>' + esc(o.title) +
      '</h2><button type="button" class="icon-btn" data-close aria-label="Close">×</button></div><div class="m-body">' + o.body + '</div>' +
      (o.onSubmit ? '<div class="m-foot">' + (o.extra || '') + '<button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">' + esc(o.submit || 'Save') + '</button></div>' : '') +
      '</form></div>';
    var form = root.querySelector('form');
    root.querySelector('.overlay').addEventListener('mousedown', function (e) { if (e.target.classList.contains('overlay')) closeModal(); });
    form.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeModal(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (o.onSubmit && o.onSubmit(new FormData(form), form) !== false) { if (o.after) o.after(); else closeModal(); }
    });
    if (o.onMount) o.onMount(form);
    if (o.focus !== false) setTimeout(function () { var f = form.querySelector('.m-body input:not([type=hidden]):not([type=radio]), .m-body select, .m-body textarea'); if (f) f.focus(); }, 30);
    return form;
  }
  function confirmBox(title, text, yes, fn, after) {
    modal({ title: title, body: '<p style="margin:0">' + esc(text) + '</p>', submit: yes, focus: false, onSubmit: function () { fn(); }, after: after });
  }

  // ---------- nav ----------
  var ICON = {
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18"/>',
    candidates: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M22 21c0-3-2-5-5-5.5"/>',
    interviews: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 15l2.5 2.5L16 13"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
  };
  var NAV = [['board', 'Board'], ['jobs', 'Job postings'], ['candidates', 'Candidates'], ['interviews', 'Interviews'], ['settings', 'Settings']];
  function renderNav(route) {
    var due = S.db.interviews.filter(isOverdue).length;
    document.getElementById('nav').innerHTML = NAV.map(function (n) {
      return '<a href="#/' + n[0] + '" class="' + (route === n[0] ? 'active' : '') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[n[0]] + '</svg>' + n[1] +
        (n[0] === 'interviews' && due ? '<span class="badge" title="Interviews waiting for feedback">' + due + '</span>' : '') + '</a>';
    }).join('');
    var c = S.db.company;
    document.getElementById('company-name').innerHTML = esc(c.name) + '<span>' + esc(c.city) + '</span>';
    document.getElementById('theme-btn').textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode';
  }
  function kpi(label, value, sub) { return '<div class="card kpi"><div class="label">' + label + '</div><div class="value">' + value + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; }

  // ---------- board ----------
  function boardJob() {
    var jobs = S.db.jobs;
    if (state.job === 'all' || job(state.job)) return state.job;
    var first = jobs.find(function (j) { return j.status === 'open'; }) || jobs[0];
    state.job = first ? first.id : 'all';
    return state.job;
  }
  function kcard(c, showJob) {
    var ns = nextStep(c.id), sc = candScore(c.id);
    var next = ns ? (ns.due ? '<span style="color:var(--danger);font-weight:500">Feedback due</span>' : '<span class="next">' + esc(ns.iv.kind) + ' · ' + fmtShort(ns.iv.date) + '</span>') : '';
    return '<div class="kcard" tabindex="0" role="button" data-id="' + c.id + '" aria-label="' + esc(c.name) + ', ' + LABEL[c.stage] + '. Drag to move, or press Enter to open.">' +
      '<div class="top"><span class="avatar">' + esc(initials(c.name)) + '</span><div style="min-width:0;flex:1"><div class="nm">' + esc(c.name) + '</div><div class="sub">' + esc(showJob ? jTitle(c.jobId) : c.source) + '</div></div>' + scoreTag(sc) + '</div>' +
      '<div class="foot"><span>Applied ' + daysAgo(c.appliedAt) + '</span>' + (c.offer && (c.stage === 'offer' || c.stage === 'hired') ? '<span>' + money(c.offer.amount) + '</span>' : '') + next + '</div></div>';
  }
  function laneCards(stage, jobId) {
    var q = state.q.trim().toLowerCase();
    return pipelineOf(jobId).filter(function (c) { return c.stage === stage && (!q || (c.name + ' ' + c.email + ' ' + c.source).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return (a.order - b.order) || a.appliedAt.localeCompare(b.appliedAt); });
  }
  function vBoard() {
    var jobId = boardJob(), jobs = S.db.jobs;
    if (!jobs.length) return '<div class="page-head"><div><h1>Board</h1></div></div><div class="card empty">Create your first job posting to start tracking candidates.<div style="margin-top:12px"><button class="btn primary" data-act="new-job">New job posting</button></div></div>';
    var j = jobId === 'all' ? null : job(jobId), counts = stageCounts(jobId);
    var active = counts.applied + counts.interview + counts.offer;
    var wk = S.ymd(S.addDays(new Date(), 7)), t = today();
    var ivWeek = S.db.interviews.filter(function (i) { var c = cand(i.candidateId); return c && (jobId === 'all' || c.jobId === jobId) && i.status === 'scheduled' && i.date >= t && i.date <= wk; }).length;
    var lanes = S.STAGES.map(function (s) {
      var list = laneCards(s, jobId);
      return '<section class="lane ' + s + '" data-stage="' + s + '" style="--lc:var(--c-' + s + ')"><div class="lane-head"><span class="bar"></span>' + LABEL[s] + '<span class="n">' + list.length + '</span></div>' +
        '<div class="lane-body">' + (list.length ? list.map(function (c) { return kcard(c, jobId === 'all'); }).join('') : '<div class="lane-empty">' + (s === 'rejected' ? 'Drop here to reject' : 'Drop candidates here') + '</div>') + '</div></section>';
    }).join('');
    return '<div class="page-head"><div><h1>' + (j ? esc(j.title) : 'All jobs') + '</h1><p class="muted">' + (j ? [j.dept, j.location, j.workplace].filter(Boolean).map(esc).join(' · ') + ' · ' + pill(j.status) : jobs.length + ' job postings') + '</p></div>' +
      '<div class="row"><select data-change="board-job" aria-label="Job" style="width:auto;max-width:260px">' + opts([['all', 'All jobs']].concat(jobs.map(function (x) { return [x.id, x.title + (x.status !== 'open' ? ' (' + LABEL[x.status].toLowerCase() + ')' : '')]; })), jobId) + '</select>' +
      (j ? '<button class="btn" data-act="share" data-id="' + j.id + '">Share listing</button>' : '') + '<button class="btn primary" data-act="new-cand">Add candidate</button></div></div>' +
      '<div class="kpis">' + kpi('In pipeline', active, counts.applied + ' new applications') + kpi('Interviews next 7 days', ivWeek) + kpi('Offers out', counts.offer) +
      kpi(j ? 'Days open' : 'Hired', j ? Math.max(0, Math.round((new Date(t + 'T00:00') - new Date(j.createdAt + 'T00:00')) / 864e5)) : counts.hired, j ? 'Posted ' + fmtD(j.createdAt) : 'Across all jobs') + '</div>' +
      '<div class="toolbar"><input type="search" placeholder="Filter candidates on this board" value="' + esc(state.q) + '" data-input="board" aria-label="Filter candidates"><span class="faint" style="font-size:13px">Drag cards between columns. On a phone, press and hold a card first.</span></div>' +
      '<div class="kanban" id="kanban">' + lanes + '</div>';
  }

  // ---------- jobs ----------
  function vJobs() {
    var all = S.db.jobs, f = state.jobFilter;
    var list = all.filter(function (j) { return f === 'all' || j.status === f; }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
    var tabs = [['open', 'Open'], ['draft', 'Drafts'], ['closed', 'Closed'], ['all', 'All']];
    var cards = list.map(function (j) {
      var c = stageCounts(j.id), total = S.STAGES.reduce(function (a, s) { return a + c[s]; }, 0);
      var bar = total ? S.STAGES.map(function (s) { return c[s] ? '<span style="width:' + (c[s] / total * 100).toFixed(1) + '%;background:var(--c-' + s + ')" title="' + LABEL[s] + ': ' + c[s] + '"></span>' : ''; }).join('') : '';
      return '<section class="card job"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div style="min-width:0"><h2>' + esc(j.title) + '</h2><div class="meta">' + [j.dept, j.location, j.workplace, j.type].filter(Boolean).map(esc).join(' · ') + '</div></div>' + pill(j.status) + '</div>' +
        (salary(j) ? '<div class="num" style="font-weight:500">' + salary(j) + '</div>' : '') +
        '<div class="funnel" role="img" aria-label="' + S.STAGES.map(function (s) { return LABEL[s] + ' ' + c[s]; }).join(', ') + '">' + bar + '</div>' +
        '<div class="legend">' + (total ? S.STAGES.map(function (s) { return '<span><i style="background:var(--c-' + s + ')"></i>' + LABEL[s] + ' ' + c[s] + '</span>'; }).join('') : '<span>No candidates yet</span>') + '</div>' +
        '<div class="faint" style="font-size:12px">Posted ' + fmtD(j.createdAt) + ' · ' + total + ' candidates</div>' +
        '<div class="row"><a class="btn sm primary" href="#/board/' + j.id + '">Open board</a><button class="btn sm" data-act="share" data-id="' + j.id + '">Share</button><a class="btn sm" href="job.html?id=' + encodeURIComponent(j.id) + '" target="_blank" rel="noopener">View listing ↗</a><button class="btn sm ghost" data-act="edit-job" data-id="' + j.id + '">Edit</button></div></section>';
    }).join('');
    return '<div class="page-head"><div><h1>Job postings</h1><p class="muted">' + all.filter(function (j) { return j.status === 'open'; }).length + ' open · ' + all.length + ' total</p></div>' +
      '<div class="row"><a class="btn" href="job.html" target="_blank" rel="noopener">Careers page ↗</a><button class="btn primary" data-act="new-job">New job posting</button></div></div>' +
      '<div class="toolbar"><div class="tabs">' + tabs.map(function (t) { return '<button type="button" class="' + (f === t[0] ? 'on' : '') + '" data-act="job-tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      (list.length ? '<div class="jobs">' + cards + '</div>' : '<div class="card empty">No ' + (f === 'all' ? '' : LABEL[f].toLowerCase() + ' ') + 'job postings</div>');
  }

  // ---------- candidates ----------
  function candRows() {
    var q = state.cq.trim().toLowerCase();
    var list = S.db.candidates.filter(function (c) {
      if (state.cStage !== 'all' && c.stage !== state.cStage) return false;
      if (state.cJob !== 'all' && c.jobId !== state.cJob) return false;
      return !q || (c.name + ' ' + c.email + ' ' + c.phone).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return b.appliedAt.localeCompare(a.appliedAt) || a.name.localeCompare(b.name); });
    if (!list.length) return '<tr><td colspan="6" class="empty">No candidates match</td></tr>';
    return list.map(function (c) {
      var ns = nextStep(c.id);
      return '<tr class="click" data-act="cand" data-id="' + c.id + '"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">' + esc(initials(c.name)) + '</span><div style="min-width:0"><b>' + esc(c.name) + '</b><div class="faint" style="font-size:12px">' + esc(c.email) + '</div></div></div></td>' +
        '<td>' + esc(jTitle(c.jobId)) + '</td><td>' + pill(c.stage) + '</td><td>' + (scoreTag(candScore(c.id)) || '<span class="faint">—</span>') + '</td><td class="muted">' + esc(c.source) + '</td>' +
        '<td>' + fmtD(c.appliedAt) + (ns ? '<div style="font-size:12px;color:' + (ns.due ? 'var(--danger)' : 'var(--warn)') + '">' + (ns.due ? 'Feedback due' : esc(ns.iv.kind) + ' ' + fmtShort(ns.iv.date)) + '</div>' : '') + '</td></tr>';
    }).join('');
  }
  function vCandidates() {
    var tabs = [['all', 'All']].concat(S.STAGES.map(function (s) { return [s, LABEL[s]]; }));
    return '<div class="page-head"><div><h1>Candidates</h1><p class="muted">' + S.db.candidates.length + ' people across ' + S.db.jobs.length + ' jobs</p></div><div class="row"><button class="btn" data-act="export-csv">Export CSV</button><button class="btn primary" data-act="new-cand">Add candidate</button></div></div>' +
      '<section class="card"><div class="toolbar"><div class="tabs">' + tabs.map(function (t) { return '<button type="button" class="' + (state.cStage === t[0] ? 'on' : '') + '" data-act="cand-tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<select data-change="cand-job" aria-label="Job" style="width:auto;max-width:240px">' + opts([['all', 'All jobs']].concat(S.db.jobs.map(function (j) { return [j.id, j.title]; })), state.cJob) + '</select>' +
      '<input type="search" placeholder="Search name, email or phone" value="' + esc(state.cq) + '" data-input="cands" aria-label="Search candidates"></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Job</th><th>Stage</th><th>Score</th><th>Source</th><th>Applied</th></tr></thead><tbody id="ctbody">' + candRows() + '</tbody></table></div></section>';
  }

  // ---------- interviews ----------
  function ivRow(iv, mode) {
    var c = cand(iv.candidateId); if (!c) return '';
    var right = mode === 'done' ? scoreTag(ivAvg(iv)) + (iv.rec ? pill(iv.rec) : '') : mode === 'due' ? '<button class="btn sm primary" data-act="feedback" data-id="' + iv.id + '">Add feedback</button>' : pill('scheduled');
    return '<div class="li click" data-act="cand" data-id="' + c.id + '"><span class="avatar">' + esc(initials(c.name)) + '</span><div class="grow"><div class="title">' + esc(c.name) + ' · ' + esc(iv.kind) + '</div><div class="meta">' +
      fmtShort(iv.date) + (iv.time ? ', ' + fmtT(iv.time) : '') + ' · ' + esc(jTitle(c.jobId)) + (iv.interviewer ? ' · ' + esc(iv.interviewer) : '') + '</div></div><div class="row" style="flex-wrap:nowrap">' + right + '</div></div>';
  }
  function vInterviews() {
    var ivs = S.db.interviews.filter(function (i) { return cand(i.candidateId); });
    var due = ivs.filter(isOverdue).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    var upcoming = ivs.filter(function (i) { return i.status === 'scheduled' && !isOverdue(i); }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    var done = ivs.filter(function (i) { return i.status === 'done'; }).sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); });
    var since = S.ymd(S.addDays(new Date(), -30)), recent = done.filter(function (i) { return i.date >= since; });
    var avg = recent.length ? recent.reduce(function (a, i) { return a + ivAvg(i); }, 0) / recent.length : 0;
    var wk = S.ymd(S.addDays(new Date(), 7));
    return '<div class="page-head"><div><h1>Interviews</h1><p class="muted">Schedules, notes and scorecards</p></div><div class="row"><button class="btn primary" data-act="new-iv">Schedule interview</button></div></div>' +
      '<div class="kpis">' + kpi('Next 7 days', upcoming.filter(function (i) { return i.date <= wk; }).length) + kpi('Waiting for feedback', due.length, due.length ? 'Score these while they are fresh' : 'All caught up') +
      kpi('Done in last 30 days', recent.length) + kpi('Average score', avg ? avg.toFixed(1) + ' / 5' : '—', 'Last 30 days') + '</div>' +
      '<div class="grid-main"><div class="stack">' + (due.length ? '<section class="card"><h2>Waiting for feedback</h2><div class="list">' + due.map(function (i) { return ivRow(i, 'due'); }).join('') + '</div></section>' : '') +
      '<section class="card"><h2>Upcoming</h2><div class="list">' + (upcoming.length ? upcoming.map(function (i) { return ivRow(i, 'up'); }).join('') : '<div class="empty">Nothing scheduled</div>') + '</div></section></div>' +
      '<section class="card"><h2>Recent feedback</h2><div class="list">' + (done.length ? done.slice(0, 12).map(function (i) { return ivRow(i, 'done'); }).join('') : '<div class="empty">No feedback yet</div>') + '</div></section></div>';
  }

  // ---------- settings ----------
  function vSettings() {
    var c = S.db.company;
    return '<div class="page-head"><div><h1>Settings</h1><p class="muted">Company profile and data</p></div></div>' +
      '<div class="grid2"><section class="card"><h2>Company profile</h2><p class="muted" style="margin:-8px 0 14px">Shown on your public job listings.</p><form class="stack" data-form="company">' +
      '<div class="grid-2f"><label>Company name<input name="name" value="' + esc(c.name) + '" required></label><label>City<input name="city" value="' + esc(c.city) + '"></label></div>' +
      '<div class="grid-2f"><label>Website<input name="website" value="' + esc(c.website) + '"></label><label>Currency<input name="currency" value="' + esc(c.currency) + '" placeholder="Rs"></label></div>' +
      '<label>About the company<textarea name="about" rows="3">' + esc(c.about) + '</textarea></label><div><button class="btn primary">Save profile</button></div></form></section>' +
      '<section class="card"><h2>Your data</h2><p class="muted" style="margin:-8px 0 14px">Everything is stored in this browser only. Download a backup to move it to another computer.</p><div class="stack">' +
      '<div class="row"><button class="btn" data-act="backup">Download backup</button><label class="btn" style="display:inline-flex">Restore from file<input type="file" accept="application/json,.json" data-change="restore" hidden></label></div>' +
      '<div class="row"><button class="btn" data-act="reset-demo">Reload demo data</button><button class="btn danger" data-act="erase">Erase everything</button></div></div></section></div>';
  }

  // ---------- candidate detail ----------
  function openCand(id) {
    var c = cand(id); if (!c) { closeModal(); return; }
    var j = job(c.jobId), ivs = ivsOf(id), sc = candScore(id), main4 = ['applied', 'interview', 'offer', 'hired'], si = main4.indexOf(c.stage);
    var steps = main4.map(function (s, i) { return '<button type="button" class="' + (s === c.stage ? 'on' : i < si ? 'done' : '') + '" data-act="move" data-id="' + id + '" data-stage="' + s + '">' + (i < si ? '✓ ' : '') + LABEL[s] + '</button>'; }).join('');
    var ivHtml = ivs.length ? ivs.map(function (iv) {
      var overdue = isOverdue(iv);
      return '<div class="iv"><div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div style="min-width:0"><b>' + esc(iv.kind) + '</b><div class="when">' + fmtShort(iv.date) + (iv.time ? ', ' + fmtT(iv.time) : '') + (iv.interviewer ? ' · ' + esc(iv.interviewer) : '') + '</div></div>' +
        '<div class="row" style="flex-wrap:nowrap">' + (iv.status === 'done' ? scoreTag(ivAvg(iv)) + (iv.rec ? pill(iv.rec) : '') : pill(overdue ? 'overdue' : 'scheduled')) + '</div></div>' +
        (iv.status === 'done' ? '<div class="crit">' + S.CRITERIA.map(function (cr) { return '<div><span class="muted">' + cr[1] + '</span><b>' + (iv.scores[cr[0]] || '—') + '/5</b></div>'; }).join('') + '</div>' + (iv.notes ? '<div class="notes">' + esc(iv.notes) + '</div>' : '') : '') +
        '<div class="row">' + (iv.status === 'done' ? '<button type="button" class="btn sm" data-act="feedback" data-id="' + iv.id + '">Edit feedback</button>' : '<button type="button" class="btn sm' + (overdue ? ' primary' : '') + '" data-act="feedback" data-id="' + iv.id + '">Add notes and scores</button><button type="button" class="btn sm ghost" data-act="edit-iv" data-id="' + iv.id + '">Reschedule</button>') +
        '<button type="button" class="btn sm ghost danger" data-act="del-iv" data-id="' + iv.id + '">Delete</button></div></div>';
    }).join('') : '<div class="empty" style="padding:14px">No interviews yet</div>';
    var hist = (c.history || []).slice().reverse().map(function (h) { return '<div><time>' + fmtD(h.at, { day: 'numeric', month: 'short' }) + '</time><span>' + esc(h.text) + '</span></div>'; }).join('');
    var body = '<div class="cand-head"><span class="avatar lg">' + esc(initials(c.name)) + '</span><div class="grow"><div class="muted" style="font-size:13px">' + esc(j ? j.title : 'Removed job') + '</div>' +
      '<div class="row" style="margin-top:2px">' + pill(c.stage) + scoreTag(sc) + '<span class="faint" style="font-size:12px">Applied ' + fmtD(c.appliedAt) + '</span></div></div>' +
      '<div class="row"><button type="button" class="btn sm" data-act="edit-cand" data-id="' + id + '">Edit</button>' +
      (c.stage === 'rejected' ? '<button type="button" class="btn sm" data-act="move" data-id="' + id + '" data-stage="applied">Restore</button>' : '<button type="button" class="btn sm danger" data-act="move" data-id="' + id + '" data-stage="rejected">Reject</button>') + '</div></div>' +
      (c.stage !== 'rejected' ? '<div class="stage-steps" role="group" aria-label="Move to stage">' + steps + '</div>' : '') +
      '<div class="grid2" style="gap:16px"><div class="sec"><div class="sec-h"><h3>Contact</h3></div><dl class="facts"><dt>Email</dt><dd><a href="mailto:' + esc(c.email) + '">' + esc(c.email || '—') + '</a></dd><dt>Phone</dt><dd>' + esc(c.phone || '—') + '</dd><dt>Source</dt><dd>' + esc(c.source || '—') + '</dd>' +
      (c.link ? '<dt>Profile</dt><dd><a href="' + esc(/^https?:/.test(c.link) ? c.link : 'https://' + c.link) + '" target="_blank" rel="noopener noreferrer">' + esc(c.link.replace(/^https?:\/\//, '')) + '</a></dd>' : '') + '</dl></div>' +
      '<div class="sec"><div class="sec-h"><h3>Offer</h3>' + (c.stage === 'offer' || c.stage === 'hired' || c.offer ? '<button type="button" class="btn sm ghost" data-act="offer" data-id="' + id + '">' + (c.offer ? 'Edit' : 'Add') + '</button>' : '') + '</div>' +
      (c.offer ? '<dl class="facts"><dt>Salary</dt><dd class="num">' + money(c.offer.amount) + ' / month</dd><dt>Start date</dt><dd>' + fmtD(c.offer.start) + '</dd></dl>' : '<div class="faint" style="font-size:13px">' + (c.stage === 'offer' ? 'No offer details yet.' : 'Added when the candidate reaches Offer.') + '</div>') + '</div></div>' +
      '<div class="sec"><div class="sec-h"><h3>Interviews and scores</h3><button type="button" class="btn sm" data-act="new-iv" data-cand="' + id + '">Schedule interview</button></div>' + ivHtml + '</div>' +
      '<div class="sec"><div class="sec-h"><h3>Notes</h3></div><textarea rows="3" data-cand-notes="' + id + '" placeholder="Anything the team should know. Saved when you click away.">' + esc(c.notes) + '</textarea></div>' +
      (hist ? '<div class="sec"><div class="sec-h"><h3>History</h3></div><div class="history">' + hist + '</div></div>' : '') +
      '<div><button type="button" class="btn sm ghost danger" data-act="del-cand" data-id="' + id + '">Delete candidate</button></div>';
    var f = modal({ title: c.name, body: body, wide: true, focus: false });
    f.dataset.cand = id;
  }
  function refreshCand() { var f = document.querySelector('#modal-root form[data-cand]'); if (f) openCand(f.dataset.cand); }

  function moveTo(c, stage, quiet) {
    if (c.stage === stage) return;
    c.stage = stage;
    c.order = laneCards(stage, 'all').reduce(function (m, x) { return Math.max(m, x.order); }, -1) + 1;
    log(c, stage === 'rejected' ? 'Rejected' : stage === 'hired' ? 'Moved to Hired' : 'Moved to ' + LABEL[stage]);
    if (!quiet) toast(c.name + ' → ' + LABEL[stage]);
  }

  // ---------- forms ----------
  var SOURCES = ['Careers page', 'LinkedIn', 'Referral', 'Rozee.pk', 'Indeed', 'Agency', 'Other'];
  function candModal(id, preset) {
    var c = id ? cand(id) : Object.assign({ name: '', email: '', phone: '', jobId: boardJob() === 'all' ? (S.db.jobs[0] || {}).id : boardJob(), stage: 'applied', source: 'LinkedIn', link: '', notes: '', appliedAt: today() }, preset || {});
    if (!S.db.jobs.length) { toast('Create a job posting first'); return; }
    modal({
      title: id ? 'Edit candidate' : 'Add candidate', submit: id ? 'Save' : 'Add candidate',
      body: '<div class="grid-2f"><label>Full name<input name="name" value="' + esc(c.name) + '" required autocomplete="off"></label><label>Email<input type="email" name="email" value="' + esc(c.email) + '" autocomplete="off"></label></div>' +
        '<div class="grid-2f"><label>Phone<input name="phone" value="' + esc(c.phone) + '" inputmode="tel" autocomplete="off"></label><label>LinkedIn or portfolio<input name="link" value="' + esc(c.link) + '" autocomplete="off"></label></div>' +
        '<div class="grid-2f"><label>Job<select name="jobId">' + opts(S.db.jobs.map(function (j) { return [j.id, j.title]; }), c.jobId) + '</select></label><label>Stage<select name="stage">' + opts(S.STAGES.map(function (s) { return [s, LABEL[s]]; }), c.stage) + '</select></label></div>' +
        '<div class="grid-2f"><label>Source<select name="source">' + opts(SOURCES.indexOf(c.source) < 0 && c.source ? SOURCES.concat([c.source]) : SOURCES, c.source) + '</select></label><label>Applied on<input type="date" name="appliedAt" value="' + esc(c.appliedAt) + '" required></label></div>' +
        (id ? '' : '<label>Notes<textarea name="notes" rows="2"></textarea></label>'),
      onSubmit: function (fd) {
        var rec = { name: String(fd.get('name')).trim(), email: String(fd.get('email') || '').trim(), phone: String(fd.get('phone') || '').trim(), link: String(fd.get('link') || '').trim(),
          jobId: fd.get('jobId'), source: fd.get('source'), appliedAt: fd.get('appliedAt') || today() };
        var stage = fd.get('stage');
        if (id) {
          var moved = rec.jobId !== c.jobId;
          Object.assign(c, rec); if (moved) log(c, 'Moved to job: ' + jTitle(c.jobId)); moveTo(c, stage, true);
        } else {
          var n = Object.assign({ id: S.uid(), stage: stage, order: -1, notes: String(fd.get('notes') || '').trim(), history: [{ at: rec.appliedAt, text: 'Added by the hiring team' }] }, rec);
          S.db.candidates.push(n); toast(n.name + ' added to ' + LABEL[stage]);
        }
        S.save();
      },
      after: id ? function () { openCand(id); } : null
    });
  }

  function jobModal(id) {
    var j = id ? job(id) : { title: '', dept: '', location: S.db.company.city.split(',')[0], workplace: 'On-site', type: 'Full-time', salaryMin: '', salaryMax: '', status: 'open', applyEmail: '', description: '', responsibilities: '', requirements: '' };
    modal({
      title: id ? 'Edit job posting' : 'New job posting', submit: id ? 'Save' : 'Create posting', wide: true,
      body: '<div class="grid-2f"><label>Job title<input name="title" value="' + esc(j.title) + '" required placeholder="e.g. Backend Engineer"></label><label>Department<input name="dept" value="' + esc(j.dept) + '" placeholder="e.g. Engineering"></label></div>' +
        '<div class="grid-3f"><label>Location<input name="location" value="' + esc(j.location) + '"></label><label>Workplace<select name="workplace">' + opts(['On-site', 'Hybrid', 'Remote'], j.workplace) + '</select></label><label>Type<select name="type">' + opts(['Full-time', 'Part-time', 'Contract', 'Internship'], j.type) + '</select></label></div>' +
        '<div class="grid-3f"><label>Salary from (monthly)<input type="number" min="0" step="any" name="salaryMin" value="' + esc(j.salaryMin) + '"></label><label>Salary to<input type="number" min="0" step="any" name="salaryMax" value="' + esc(j.salaryMax) + '"></label><label>Status<select name="status">' + opts([['open', 'Open, accepting applications'], ['draft', 'Draft, not public'], ['closed', 'Closed']], j.status) + '</select></label></div>' +
        '<label>Applications email<input type="email" name="applyEmail" value="' + esc(j.applyEmail) + '" placeholder="careers@yourcompany.com"></label>' +
        '<label>About the role<textarea name="description" rows="3" required>' + esc(j.description) + '</textarea></label>' +
        '<div class="grid-2f"><label><span>What you will do <span class="faint">(one per line)</span></span><textarea name="responsibilities" rows="5">' + esc(j.responsibilities) + '</textarea></label>' +
        '<label><span>What we are looking for <span class="faint">(one per line)</span></span><textarea name="requirements" rows="5">' + esc(j.requirements) + '</textarea></label></div>',
      extra: id ? '<button type="button" class="btn danger" data-act="del-job" data-id="' + id + '" style="margin-right:auto">Delete</button>' : '',
      onSubmit: function (fd) {
        var rec = {}; ['title', 'dept', 'location', 'workplace', 'type', 'status', 'applyEmail', 'description', 'responsibilities', 'requirements'].forEach(function (k) { rec[k] = String(fd.get(k) || '').trim(); });
        rec.salaryMin = Number(fd.get('salaryMin')) || 0; rec.salaryMax = Number(fd.get('salaryMax')) || 0;
        if (rec.salaryMin && rec.salaryMax && rec.salaryMax < rec.salaryMin) { toast('The top of the salary range is below the bottom'); return false; }
        if (id) { Object.assign(j, rec); toast('Job posting saved'); }
        else { var n = Object.assign({ id: S.uid(), createdAt: today() }, rec); S.db.jobs.push(n); state.job = n.id; toast('Job posting created'); setTimeout(function () { location.hash = '#/board/' + n.id; }, 0); }
        S.save();
      }
    });
  }

  function ivModal(o) {
    var iv = o.id ? find(S.db.interviews, o.id) : null;
    var cands = S.db.candidates.filter(function (c) { return c.stage !== 'rejected' && c.stage !== 'hired'; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var cid = iv ? iv.candidateId : o.cand;
    var tm = new Date(); tm.setDate(tm.getDate() + 1);
    var v = iv || { kind: 'Phone screen', date: S.ymd(tm), time: '11:00', interviewer: '' };
    var savedCid = cid, known = {}; S.db.interviews.forEach(function (x) { if (x.interviewer) known[x.interviewer] = 1; });
    modal({
      title: iv ? 'Reschedule interview' : 'Schedule interview', submit: iv ? 'Save' : 'Schedule',
      body: (cid ? '<input type="hidden" name="cand" value="' + cid + '"><div class="muted">With <b style="color:var(--text)">' + esc(cand(cid).name) + '</b> · ' + esc(jTitle(cand(cid).jobId)) + '</div>' :
        '<label>Candidate<select name="cand" required><option value="">Choose a candidate…</option>' + opts(cands.map(function (c) { return [c.id, c.name + ' · ' + jTitle(c.jobId)]; }), '') + '</select></label>') +
        '<label>Interview type<input name="kind" value="' + esc(v.kind) + '" list="iv-kinds" required><datalist id="iv-kinds">' + opts(['Phone screen', 'Technical', 'Portfolio review', 'Culture and values', 'Final']) + '</datalist></label>' +
        '<div class="grid-2f"><label>Date<input type="date" name="date" value="' + esc(v.date) + '" required></label><label>Time<input type="time" name="time" value="' + esc(v.time) + '"></label></div>' +
        '<label>Interviewer<input name="interviewer" value="' + esc(v.interviewer) + '" list="iv-people" autocomplete="off"><datalist id="iv-people">' + opts(Object.keys(known)) + '</datalist></label>',
      onSubmit: function (fd) {
        var c = cand(fd.get('cand')); if (!c) { toast('Choose a candidate'); return false; }
        savedCid = c.id;
        var rec = { kind: String(fd.get('kind')).trim(), date: fd.get('date'), time: fd.get('time') || '', interviewer: String(fd.get('interviewer') || '').trim() };
        if (iv) Object.assign(iv, rec);
        else {
          S.db.interviews.push(Object.assign({ id: S.uid(), candidateId: c.id, status: 'scheduled', scores: {}, rec: '', notes: '' }, rec));
          log(c, rec.kind + ' scheduled for ' + fmtD(rec.date));
          if (c.stage === 'applied') moveTo(c, 'interview', true);
          toast(rec.kind + ' with ' + c.name + ' scheduled');
        }
        S.save();
      },
      after: o.fromCand ? function () { openCand(savedCid); } : null
    });
  }

  function feedbackModal(ivId, back) {
    var iv = find(S.db.interviews, ivId), c = cand(iv.candidateId);
    var dots = function (key, val) {
      var h = '<div class="dots" role="radiogroup" aria-label="' + key + '">';
      for (var n = 1; n <= 5; n++) h += '<input type="radio" id="sc-' + key + '-' + n + '" name="sc-' + key + '" value="' + n + '"' + (Number(val) === n ? ' checked' : '') + ' required><label for="sc-' + key + '-' + n + '">' + n + '</label>';
      return h + '</div>';
    };
    modal({
      title: 'Feedback: ' + iv.kind, submit: 'Save feedback', wide: true,
      body: '<div class="muted"><b style="color:var(--text)">' + esc(c.name) + '</b> · ' + esc(jTitle(c.jobId)) + ' · ' + fmtShort(iv.date) + (iv.interviewer ? ' · ' + esc(iv.interviewer) : '') + '</div>' +
        '<div class="sec"><div class="sec-h"><h3>Scores</h3><span class="faint" style="font-size:12px">1 = poor, 3 = meets the bar, 5 = exceptional</span></div><div class="rate">' +
        S.CRITERIA.map(function (cr) { return '<span class="lbl">' + cr[1] + '</span>' + dots(cr[0], iv.scores[cr[0]]); }).join('') + '</div></div>' +
        '<div class="sec"><div class="sec-h"><h3>Recommendation</h3></div><div class="seg">' + RECS.map(function (r) { return '<input type="radio" id="rec-' + r + '" name="rec" value="' + r + '"' + (iv.rec === r ? ' checked' : '') + ' required><label for="rec-' + r + '">' + LABEL[r] + '</label>'; }).join('') + '</div></div>' +
        '<label>Interview notes<textarea name="notes" rows="5" placeholder="What went well, concerns, questions for the next round">' + esc(iv.notes) + '</textarea></label>',
      focus: false,
      onSubmit: function (fd) {
        S.CRITERIA.forEach(function (cr) { iv.scores[cr[0]] = Number(fd.get('sc-' + cr[0])) || 0; });
        iv.rec = fd.get('rec') || ''; iv.notes = String(fd.get('notes') || '').trim();
        if (iv.status !== 'done') log(c, iv.kind + ' feedback: ' + LABEL[iv.rec] + ', ' + ivAvg(iv).toFixed(1) + '/5');
        iv.status = 'done';
        S.save(); toast('Feedback saved');
      },
      after: back ? function () { openCand(c.id); } : null
    });
  }

  function offerModal(id, back) {
    var c = cand(id), j = job(c.jobId), o = c.offer || { amount: j ? Math.round((j.salaryMin + (j.salaryMax || j.salaryMin)) / 2) : 0, start: S.ymd(S.addDays(new Date(), 30)) };
    modal({
      title: 'Offer for ' + c.name, submit: 'Save offer',
      body: '<div class="grid-2f"><label>Monthly salary<input type="number" min="0" step="any" name="amount" value="' + esc(o.amount) + '" required></label><label>Start date<input type="date" name="start" value="' + esc(o.start) + '" required></label></div>' +
        (j && salary(j) ? '<div class="faint" style="font-size:13px">Posted range: ' + salary(j) + '</div>' : ''),
      onSubmit: function (fd) { var had = !!c.offer; c.offer = { amount: Number(fd.get('amount')) || 0, start: fd.get('start') }; if (!had) log(c, 'Offer of ' + money(c.offer.amount) + ' prepared'); S.save(); },
      after: back ? function () { openCand(id); } : null
    });
  }

  function shareModal(id) {
    var j = job(id), url = S.shareUrl(j);
    modal({
      title: 'Share ' + j.title, focus: false,
      body: (j.status !== 'open' ? '<div class="alert" style="background:var(--warn-soft);color:var(--warn)">This posting is ' + LABEL[j.status].toLowerCase() + '. The listing will say it is not accepting applications.</div>' : '') +
        '<label>Public link<div class="share-url"><input readonly value="' + esc(url) + '" id="share-url" aria-label="Public link"><button type="button" class="btn primary" data-act="copy-link">Copy link</button></div></label>' +
        '<div class="row"><a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Open listing ↗</a>' +
        '<a class="btn sm" href="https://wa.me/?text=' + encodeURIComponent(j.title + ' at ' + S.db.company.name + ': ' + url) + '" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>' +
        '<a class="btn sm" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url) + '" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a></div>' +
        '<p class="faint" style="margin:0;font-size:13px">The job details travel inside the link, so it opens on any device. People who apply on this computer land straight in the Applied column. On other devices the Apply button opens an email to ' + esc(j.applyEmail || 'your applications address') + '.</p>'
    });
  }

  // ---------- drag and drop (mouse, pen and touch) ----------
  var drag = null, suppressClick = false;
  function laneAt(x, y) { var el = document.elementFromPoint(x, y); return el && el.closest('.lane'); }
  function startDrag() {
    var d = drag, r = d.card.getBoundingClientRect();
    d.started = true; d.dx = d.x0 - r.left; d.dy = d.y0 - r.top;
    d.ghost = d.card.cloneNode(true); d.ghost.classList.add('drag-ghost'); d.ghost.style.width = r.width + 'px';
    document.body.appendChild(d.ghost);
    d.card.classList.add('ghost-src'); document.body.classList.add('dragging');
    d.mark = document.createElement('div'); d.mark.className = 'drop-mark';
    if (navigator.vibrate && d.touch) try { navigator.vibrate(15); } catch (e) { /* ignore */ }
  }
  function moveDrag(x, y) {
    var d = drag;
    d.ghost.style.left = (x - d.dx) + 'px'; d.ghost.style.top = (y - d.dy) + 'px';
    var lane = laneAt(x, y);
    document.querySelectorAll('.lane.over').forEach(function (l) { if (l !== lane) l.classList.remove('over'); });
    d.lane = lane; d.before = null;
    if (!lane) { d.mark.remove(); return; }
    lane.classList.add('over');
    var body = lane.querySelector('.lane-body'), cards = [].slice.call(body.querySelectorAll('.kcard')).filter(function (k) { return k !== d.card; });
    d.before = cards.find(function (k) { var r = k.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
    var empty = body.querySelector('.lane-empty'); if (empty) empty.hidden = true;
    body.insertBefore(d.mark, d.before);
    // Scroll the board sideways and the page up or down near the edges.
    var kb = document.getElementById('kanban'), kr = kb.getBoundingClientRect();
    if (x < kr.left + 40) kb.scrollLeft -= 14; else if (x > kr.right - 40) kb.scrollLeft += 14;
    if (y < 60) window.scrollBy(0, -12); else if (y > innerHeight - 60) window.scrollBy(0, 12);
  }
  function endDrag(cancel) {
    var d = drag; drag = null;
    if (!d) return;
    clearTimeout(d.timer);
    if (!d.started) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 50);
    d.ghost.remove(); d.mark.remove(); d.card.classList.remove('ghost-src'); document.body.classList.remove('dragging');
    document.querySelectorAll('.lane.over').forEach(function (l) { l.classList.remove('over'); });
    if (cancel || !d.lane) { render(); return; }
    var c = cand(d.card.dataset.id), stage = d.lane.dataset.stage, jobId = boardJob();
    var ids = laneCards(stage, jobId).map(function (x) { return x.id; }).filter(function (x) { return x !== c.id; });
    var at = d.before ? ids.indexOf(d.before.dataset.id) : ids.length; if (at < 0) at = ids.length;
    ids.splice(at, 0, c.id);
    var from = c.stage;
    if (from !== stage) { c.stage = stage; log(c, stage === 'rejected' ? 'Rejected' : 'Moved to ' + LABEL[stage]); }
    ids.forEach(function (x, i) { cand(x).order = i; });
    S.save();
    if (from !== stage) {
      toast(c.name + ' → ' + LABEL[stage]);
      if (stage === 'offer' && !c.offer) offerModal(c.id);
      else if (stage === 'interview' && !ivsOf(c.id).some(function (i) { return i.status === 'scheduled'; })) ivModal({ cand: c.id, fromCand: false });
    }
  }
  document.addEventListener('pointerdown', function (e) {
    var card = e.target.closest && e.target.closest('.kcard');
    if (!card || e.button !== 0 || drag) return;
    drag = { card: card, x0: e.clientX, y0: e.clientY, started: false, touch: e.pointerType === 'touch' };
    if (drag.touch) drag.timer = setTimeout(function () { if (drag && !drag.started) { startDrag(); moveDrag(drag.x0, drag.y0); } }, 280);
  });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.started) {
      var dist = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
      if (drag.touch) { if (dist > 10) { clearTimeout(drag.timer); drag = null; } return; } // the finger is scrolling
      if (dist < 5) return;
      startDrag();
    }
    e.preventDefault(); moveDrag(e.clientX, e.clientY);
  });
  document.addEventListener('touchmove', function (e) { if (drag && drag.started) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerup', function () { endDrag(false); });
  document.addEventListener('pointercancel', function () { endDrag(true); });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.kcard')) e.preventDefault(); });

  // ---------- utils ----------
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function inCand() { return !!document.querySelector('#modal-root form[data-cand]'); }

  // ---------- actions ----------
  var acts = {
    menu: function () { var s = document.getElementById('side'); s.classList.add('open'); var sc = document.createElement('div'); sc.className = 'scrim'; sc.addEventListener('click', closeMenu); document.body.appendChild(sc); },
    theme: function () {
      var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('hireboard-theme', t); } catch (e) { /* ignore */ }
      render();
    },
    cand: function (d) { openCand(d.id); },
    'new-cand': function () { candModal(); },
    'edit-cand': function (d) { candModal(d.id); },
    'del-cand': function (d) {
      var c = cand(d.id);
      confirmBox('Delete ' + c.name + '?', 'Their interviews, scores and notes are deleted too. To keep a record, reject them instead.', 'Delete candidate', function () {
        S.db.candidates = S.db.candidates.filter(function (x) { return x.id !== d.id; });
        S.db.interviews = S.db.interviews.filter(function (x) { return x.candidateId !== d.id; });
        S.save(); toast('Candidate deleted');
      });
    },
    move: function (d) {
      var c = cand(d.id); moveTo(c, d.stage); S.save();
      if (d.stage === 'offer' && !c.offer) offerModal(c.id, true); else openCand(c.id);
    },
    offer: function (d) { offerModal(d.id, true); },
    'new-iv': function (d) { ivModal({ cand: d.cand, fromCand: !!d.cand && inCand() }); },
    'edit-iv': function (d) { ivModal({ id: d.id, fromCand: inCand() }); },
    feedback: function (d) { feedbackModal(d.id, inCand()); },
    'del-iv': function (d) {
      var iv = find(S.db.interviews, d.id), cid = iv.candidateId;
      confirmBox('Delete this ' + iv.kind.toLowerCase() + '?', 'Its notes and scores are deleted too.', 'Delete interview', function () {
        S.db.interviews = S.db.interviews.filter(function (x) { return x.id !== d.id; }); S.save();
      }, function () { openCand(cid); });
    },
    'new-job': function () { jobModal(); },
    'edit-job': function (d) { jobModal(d.id); },
    'del-job': function (d) {
      var j = job(d.id), n = S.db.candidates.filter(function (c) { return c.jobId === d.id; }).length;
      confirmBox('Delete ' + j.title + '?', n ? 'Its ' + n + ' candidates and their interviews are deleted too. To keep them, set the posting to Closed instead.' : 'The posting and its public link stop working.', 'Delete posting', function () {
        var gone = {}; S.db.candidates.forEach(function (c) { if (c.jobId === d.id) gone[c.id] = 1; });
        S.db.jobs = S.db.jobs.filter(function (x) { return x.id !== d.id; });
        S.db.candidates = S.db.candidates.filter(function (c) { return !gone[c.id]; });
        S.db.interviews = S.db.interviews.filter(function (i) { return !gone[i.candidateId]; });
        S.save(); toast('Job posting deleted'); location.hash = '#/jobs';
      });
    },
    'job-tab': function (d) { state.jobFilter = d.tab; render(); },
    'cand-tab': function (d) { state.cStage = d.tab; render(); },
    share: function (d) { shareModal(d.id); },
    'copy-link': function (d, el) {
      var inp = document.getElementById('share-url'); inp.select();
      var done = function () { el.textContent = 'Copied'; setTimeout(function () { el.textContent = 'Copy link'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(inp.value).then(done, function () { try { document.execCommand('copy'); done(); } catch (e) { toast('Select the link and copy it'); } });
      else { try { document.execCommand('copy'); done(); } catch (e) { toast('Select the link and copy it'); } }
    },
    'export-csv': function () {
      var rows = [['Name', 'Email', 'Phone', 'Job', 'Stage', 'Average score', 'Source', 'Applied']];
      S.db.candidates.forEach(function (c) { var s = candScore(c.id); rows.push([c.name, c.email, c.phone, jTitle(c.jobId), LABEL[c.stage], s ? s.toFixed(1) : '', c.source, c.appliedAt]); });
      download('hireboard-candidates-' + today() + '.csv', rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'), 'text/csv');
    },
    backup: function () { download('hireboard-backup-' + today() + '.json', JSON.stringify(S.db, null, 2), 'application/json'); toast('Backup downloaded'); },
    'reset-demo': function () { confirmBox('Reload demo data?', 'This replaces everything in this browser with the sample company.', 'Reload demo', function () { S.resetDemo(); state.job = ''; location.hash = '#/board'; toast('Demo data loaded'); }); },
    erase: function () { confirmBox('Erase everything?', 'All job postings, candidates and interviews are deleted. Download a backup first if you need it.', 'Erase all data', function () { S.eraseAll(); state.job = ''; toast('All records erased'); }); }
  };
  function closeMenu() { document.getElementById('side').classList.remove('open'); var sc = document.querySelector('.scrim'); if (sc) sc.remove(); }

  document.addEventListener('click', function (e) {
    if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
    var card = e.target.closest('.kcard');
    if (card && main.contains(card)) { openCand(card.dataset.id); return; }
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var fn = acts[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el.dataset, el); }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (drag) { endDrag(true); return; } closeModal(); closeMenu(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('kcard')) { e.preventDefault(); openCand(e.target.dataset.id); }
  });
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.input;
    if (k === 'cands') { state.cq = e.target.value; document.getElementById('ctbody').innerHTML = candRows(); }
    if (k === 'board') { state.q = e.target.value; render(); }
  });
  document.addEventListener('focusout', function (e) {
    var id = e.target.dataset && e.target.dataset.candNotes;
    if (!id) return;
    var c = cand(id); if (c && c.notes !== e.target.value.trim()) { c.notes = e.target.value.trim(); S.save(); toast('Notes saved'); }
  });
  document.addEventListener('change', function (e) {
    var k = e.target.dataset && e.target.dataset.change;
    if (k === 'board-job') { location.hash = '#/board/' + e.target.value; }
    if (k === 'cand-job') { state.cJob = e.target.value; document.getElementById('ctbody').innerHTML = candRows(); }
    if (k === 'restore' && e.target.files[0]) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var d = JSON.parse(reader.result);
          if (!d || !Array.isArray(d.jobs) || !Array.isArray(d.candidates) || !d.company) throw new Error('bad');
          if (!Array.isArray(d.interviews)) d.interviews = [];
          S.replace(d); state.job = ''; toast('Backup restored · ' + d.candidates.length + ' candidates');
        } catch (err) { toast('That file is not a HireBoard backup'); }
      };
      reader.readAsText(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.dataset.form !== 'company') return;
    e.preventDefault();
    var fd = new FormData(e.target), c = S.db.company;
    c.name = String(fd.get('name')).trim() || c.name; c.city = String(fd.get('city') || '').trim(); c.website = String(fd.get('website') || '').trim();
    c.currency = String(fd.get('currency') || '').trim(); c.about = String(fd.get('about') || '').trim();
    S.save(); toast('Company profile saved');
  });

  // ---------- router ----------
  var TITLES = { board: 'Board', jobs: 'Job postings', candidates: 'Candidates', interviews: 'Interviews', settings: 'Settings' };
  function render() {
    if (drag && drag.started) return;
    var parts = (location.hash.replace(/^#\/?/, '') || 'board').split('/');
    var route = TITLES[parts[0]] ? parts[0] : 'board';
    if (route === 'board' && parts[1]) state.job = decodeURIComponent(parts[1]);
    var html = ({ board: vBoard, jobs: vJobs, candidates: vCandidates, interviews: vInterviews, settings: vSettings })[route]();
    var active = document.activeElement, key = active && active.dataset && active.dataset.input, pos = key ? active.selectionStart : 0;
    var kb = document.getElementById('kanban'), sl = kb ? kb.scrollLeft : 0;
    main.innerHTML = html;
    if (key) { var again = main.querySelector('[data-input="' + key + '"]'); if (again) { again.focus(); again.setSelectionRange(pos, pos); } }
    kb = document.getElementById('kanban'); if (kb) kb.scrollLeft = sl;
    renderNav(route);
    document.getElementById('top-title').textContent = TITLES[route];
    document.title = TITLES[route] + ' · HireBoard';
  }
  var lastRoute = '';
  window.addEventListener('hashchange', function () { closeMenu(); closeModal(); if (location.hash !== lastRoute) { lastRoute = location.hash; window.scrollTo(0, 0); } render(); });
  S.on(render);
  lastRoute = location.hash;
  render();
  // app.html?cand=<id> opens that candidate (used by the listing page after an application).
  var m = /[?&]cand=([^&]+)/.exec(location.search); if (m && cand(decodeURIComponent(m[1]))) openCand(decodeURIComponent(m[1]));
})();
