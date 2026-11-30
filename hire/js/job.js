// Public job listing and careers page. Works from local data, or from a job packed into the share link.
(function () {
  'use strict';
  var S = window.Store;
  var page = document.getElementById('page');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lines(t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function fmtD(s) { return s ? new Date(s + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }
  function money(n, cur) { return (cur ? cur + ' ' : '') + Math.round(n || 0).toLocaleString(); }
  function salary(j, cur) {
    if (!j.salaryMin && !j.salaryMax) return '';
    if (!j.salaryMax || j.salaryMin === j.salaryMax) return money(j.salaryMin || j.salaryMax, cur) + ' a month';
    return money(j.salaryMin, cur) + ' to ' + Math.round(j.salaryMax).toLocaleString() + ' a month';
  }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function toast(msg) { var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; document.getElementById('toast').appendChild(el); setTimeout(function () { el.remove(); }, 2600); }
  function header(company) {
    document.getElementById('co').innerHTML = '<span class="mark">' + esc(initials(company.name)) + '</span>' + esc(company.name);
    document.getElementById('foot-co').textContent = '© ' + company.name + (company.city ? ' · ' + company.city : '');
  }

  var params = new URLSearchParams(location.search);
  var id = params.get('id');
  var packed = /[#&]j=([^&]+)/.exec(location.hash);

  function resolve() {
    // The packed copy is what the hiring team shared; if this browser also holds the job, applications go straight onto its board.
    var local = id && S.db.jobs.find(function (j) { return j.id === id; });
    if (packed) { try { var u = S.unpackJob(packed[1]); u.local = !!local; return u; } catch (e) { /* bad link, fall back */ } }
    if (local) return { job: local, company: S.db.company, local: true };
    return null;
  }

  function careers() {
    var c = S.db.company, open = S.db.jobs.filter(function (j) { return j.status === 'open'; }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
    header(c);
    document.title = 'Careers at ' + c.name;
    document.getElementById('top-actions').innerHTML = c.website ? '<a class="btn ghost sm" href="https://' + esc(c.website.replace(/^https?:\/\//, '')) + '" target="_blank" rel="noopener noreferrer">' + esc(c.website.replace(/^https?:\/\//, '')) + '</a>' : '';
    page.innerHTML = '<div class="wrap"><section class="hero"><h1>Work at ' + esc(c.name) + '</h1>' + (c.about ? '<p class="muted" style="font-size:17px;max-width:640px;margin:12px 0 0">' + esc(c.about) + '</p>' : '') + '</section>' +
      '<h2 style="font-size:15px;color:var(--muted);margin-bottom:12px">' + open.length + ' open role' + (open.length === 1 ? '' : 's') + '</h2><div class="roles">' +
      (open.length ? open.map(function (j) {
        return '<a class="card role" href="job.html?id=' + encodeURIComponent(j.id) + '"><div><h2>' + esc(j.title) + '</h2><div class="meta">' + [j.dept, j.location, j.workplace, j.type].filter(Boolean).map(esc).join(' · ') + '</div></div><span class="btn sm">View role →</span></a>';
      }).join('') : '<div class="card empty">There are no open roles right now. Check back soon.</div>') + '</div></div>';
  }

  function listing(r) {
    var j = r.job, c = r.company, isOpen = j.status === 'open';
    header(c);
    document.title = j.title + ' · ' + c.name;
    var desc = document.querySelector('meta[name=description]'); desc.content = j.title + ' at ' + c.name + '. ' + String(j.description || '').slice(0, 140);
    document.getElementById('top-actions').innerHTML = (r.local ? '<a class="btn ghost sm" href="job.html">All open roles</a>' : '') + '<button class="btn sm" type="button" id="copy">Copy link</button>' + (isOpen ? '<button class="btn sm primary" type="button" id="to-apply">Apply</button>' : '');
    var resp = lines(j.responsibilities), reqs = lines(j.requirements), sal = salary(j, c.currency);
    page.innerHTML = '<div class="wrap"><section class="hero"><div class="muted" style="font-weight:500">' + esc(c.name) + (j.dept ? ' · ' + esc(j.dept) : '') + '</div><h1>' + esc(j.title) + '</h1>' +
      '<div class="chips">' + [j.location, j.workplace, j.type, sal].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div></section>' +
      '<div class="layout"><article class="prose">' +
      (j.description ? '<h2>About the role</h2><p>' + esc(j.description) + '</p>' : '') +
      (resp.length ? '<h2>What you will do</h2><ul>' + resp.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      (reqs.length ? '<h2>What we are looking for</h2><ul>' + reqs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      (c.about ? '<h2>About ' + esc(c.name) + '</h2><p>' + esc(c.about) + '</p>' : '') +
      (j.createdAt ? '<p class="faint" style="margin-top:24px;font-size:13px">Posted ' + fmtD(j.createdAt) + '</p>' : '') + '</article>' +
      '<aside class="card apply" id="apply">' + (isOpen ? applyForm(j) : '<h2>Applications closed</h2><p class="muted" style="margin:0">This role is no longer accepting applications.</p>' + (r.local ? '<a class="btn" href="job.html">See other open roles</a>' : '')) + '</aside></div></div>';
    document.getElementById('copy').addEventListener('click', function () {
      var url = location.href;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast('Copy the address from your browser bar'); });
      else toast('Copy the address from your browser bar');
    });
    var go = document.getElementById('to-apply');
    if (go) go.addEventListener('click', function () { var f = document.getElementById('apply'); f.scrollIntoView({ behavior: 'smooth', block: 'start' }); var n = f.querySelector('input'); if (n) setTimeout(function () { n.focus({ preventScroll: true }); }, 400); });
    var form = document.getElementById('apply-form');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); submit(r, form); });
  }

  function applyForm(j) {
    return '<h2>Apply for this role</h2><form class="stack" id="apply-form">' +
      '<label>Full name<input name="name" required autocomplete="name"></label>' +
      '<label>Email<input type="email" name="email" required autocomplete="email"></label>' +
      '<label>Phone<input name="phone" inputmode="tel" autocomplete="tel"></label>' +
      '<label>LinkedIn or portfolio link<input name="link" autocomplete="url" placeholder="linkedin.com/in/…"></label>' +
      '<label><span>Why this role? <span class="faint">(optional)</span></span><textarea name="note" rows="4"></textarea></label>' +
      '<button class="btn primary" style="height:42px">Submit application</button></form>';
  }

  function submit(r, form) {
    var fd = new FormData(form), j = r.job;
    var a = { name: String(fd.get('name')).trim(), email: String(fd.get('email')).trim(), phone: String(fd.get('phone') || '').trim(), link: String(fd.get('link') || '').trim(), note: String(fd.get('note') || '').trim() };
    var box = document.getElementById('apply');
    if (r.local) {
      var dupe = S.db.candidates.some(function (c) { return c.jobId === j.id && c.email && c.email.toLowerCase() === a.email.toLowerCase(); });
      if (dupe) { toast('You have already applied for this role with that email'); return; }
      var t = S.ymd(new Date()), cid = S.uid();
      S.db.candidates.push({ id: cid, jobId: j.id, name: a.name, email: a.email, phone: a.phone, link: a.link, source: 'Careers page', appliedAt: t, stage: 'applied', order: -1,
        notes: a.note, history: [{ at: t, text: 'Applied via careers page' }] });
      S.save();
      box.innerHTML = '<div class="done-box"><span class="tick">✓</span><h2>Application sent</h2><p class="muted" style="margin:0">Thanks, ' + esc(a.name.split(' ')[0]) + '. The ' + esc(r.company.name) + ' team will be in touch at ' + esc(a.email) + '.</p>' +
        '<p class="faint" style="margin:8px 0 0;font-size:12px">Demo: your application is now in the Applied column.</p><a class="btn sm" href="app.html?cand=' + encodeURIComponent(cid) + '#/board/' + encodeURIComponent(j.id) + '">See it on the hiring board</a></div>';
      return;
    }
    if (!j.applyEmail) { toast('This listing has no applications email'); return; }
    var body = 'Name: ' + a.name + '\nEmail: ' + a.email + (a.phone ? '\nPhone: ' + a.phone : '') + (a.link ? '\nProfile: ' + a.link : '') + (a.note ? '\n\n' + a.note : '') + '\n\nListing: ' + location.href.split('#')[0];
    location.href = 'mailto:' + j.applyEmail.replace(/[^\w.@+-]/g, '') + '?subject=' + encodeURIComponent('Application: ' + j.title + ' — ' + a.name) + '&body=' + encodeURIComponent(body);
    box.innerHTML = '<div class="done-box"><span class="tick">✉</span><h2>Finish in your email app</h2><p class="muted" style="margin:0">We opened an email to ' + esc(j.applyEmail) + ' with your details. Attach your CV and press send.</p></div>';
  }

  var r = resolve();
  if (r) listing(r);
  else if (id || packed) {
    header(S.db.company);
    page.innerHTML = '<div class="wrap notice"><h1>This job listing could not be found</h1><p class="muted" style="margin:0">It may have been removed, or the link is incomplete.</p><a class="btn primary" href="job.html">See open roles</a></div>';
  } else careers();
})();
