// HireBoard data store. Everything lives in this browser's localStorage.
(function () {
  'use strict';
  var KEY = 'hireboard.v1';
  var listeners = [];
  var STAGES = ['applied', 'interview', 'offer', 'hired', 'rejected'];
  var CRITERIA = [['skills', 'Skills'], ['communication', 'Communication'], ['problem', 'Problem solving'], ['culture', 'Team fit']];

  function uid() { return Math.random().toString(36).slice(2, 10); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function seed() {
    var r = rng(11);
    var pick = function (a) { return a[Math.floor(r() * a.length)]; };
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var day = function (n) { return ymd(addDays(today, n)); };

    var jobs = [
      {
        id: 'j1', title: 'Senior Frontend Engineer', dept: 'Engineering', location: 'Lahore', workplace: 'Hybrid', type: 'Full-time',
        salaryMin: 450000, salaryMax: 650000, status: 'open', createdAt: day(-34), applyEmail: 'careers@kitebird.example',
        description: 'We are looking for a frontend engineer who cares about the details: fast pages, clear interfaces and code that the next person can read. You will own large parts of our customer dashboard and work closely with design and product.',
        responsibilities: 'Build and ship features in our React and TypeScript dashboard\nTurn designs into accessible, responsive interfaces\nReview code and mentor two junior engineers\nImprove performance and test coverage across the app',
        requirements: '5+ years building web applications\nStrong JavaScript, TypeScript and CSS\nExperience with React or a similar framework\nComfortable writing tests and reviewing pull requests\nGood written English'
      },
      {
        id: 'j2', title: 'Product Designer', dept: 'Design', location: 'Lahore', workplace: 'On-site', type: 'Full-time',
        salaryMin: 300000, salaryMax: 420000, status: 'open', createdAt: day(-21), applyEmail: 'careers@kitebird.example',
        description: 'Join a small design team that ships every week. You will run research with real customers, design flows end to end and keep our design system tidy.',
        responsibilities: 'Design new features from first sketch to final spec\nRun customer interviews and usability tests\nMaintain our Figma component library\nWork with engineers during build and QA',
        requirements: '3+ years of product design experience\nA portfolio with shipped product work\nStrong interaction and visual design skills\nComfortable presenting and defending design decisions'
      },
      {
        id: 'j3', title: 'Customer Success Associate', dept: 'Customer Success', location: 'Karachi', workplace: 'Remote', type: 'Full-time',
        salaryMin: 120000, salaryMax: 170000, status: 'open', createdAt: day(-12), applyEmail: 'careers@kitebird.example',
        description: 'Help our customers get value from Kitebird in their first 90 days. You will run onboarding calls, answer questions and turn feedback into product improvements.',
        responsibilities: 'Run onboarding calls with new customers\nAnswer support tickets by email and chat\nWrite help articles and short video guides\nShare customer feedback with the product team',
        requirements: '1+ years in customer support or success\nClear spoken and written English and Urdu\nPatient, organised and curious\nExperience with a help desk tool is a plus'
      },
      {
        id: 'j4', title: 'Accountant', dept: 'Finance', location: 'Lahore', workplace: 'On-site', type: 'Part-time',
        salaryMin: 90000, salaryMax: 120000, status: 'closed', createdAt: day(-70), applyEmail: 'careers@kitebird.example',
        description: 'Keep our books in order: payroll, vendor payments, tax filings and monthly reports.',
        responsibilities: 'Process monthly payroll\nReconcile bank statements\nPrepare monthly management accounts',
        requirements: 'ACCA or CA (inter) qualification\n2+ years of experience\nComfortable with QuickBooks or Xero'
      }
    ];

    var names = ['Hamza Sheikh', 'Ayesha Siddiqui', 'Bilal Ahmed', 'Zara Khan', 'Usman Tariq', 'Maham Iqbal', 'Ali Raza', 'Sana Mirza',
      'Faisal Qureshi', 'Hira Aslam', 'Omar Farooq', 'Mehak Javed', 'Danish Malik', 'Iqra Shahid', 'Saad Butt', 'Noor ul Ain',
      'Kashif Anwar', 'Rabia Saleem', 'Hassan Yousaf', 'Laiba Nadeem', 'Taha Hussain', 'Amna Rehman', 'Shahzaib Ali', 'Fatima Zahid',
      'Arslan Haider', 'Eman Tariq', 'Zain Abbas', 'Mariam Khalid', 'Junaid Akhtar', 'Areeba Hassan', 'Waleed Riaz', 'Kinza Farooq',
      'Ahmed Nawaz', 'Hafsa Imran', 'Rizwan Ashraf', 'Bushra Kamal', 'Talha Mehmood', 'Anum Shafiq', 'Fahad Latif', 'Sidra Baig'];
    var sources = ['LinkedIn', 'LinkedIn', 'Careers page', 'Referral', 'Rozee.pk', 'Careers page', 'Referral'];
    var interviewers = ['Sadia Karim (Head of Engineering)', 'Waqas Ali (Design Lead)', 'Nida Hasan (CS Manager)', 'Imran Shah (CEO)'];
    var ivBy = { j1: [interviewers[0], interviewers[3]], j2: [interviewers[1], interviewers[3]], j3: [interviewers[2]], j4: [interviewers[3]] };
    var kinds = ['Phone screen', 'Technical', 'Culture and values', 'Final'];
    var goodNotes = ['Clear thinker. Walked through trade-offs without being asked. Asked good questions about the team.',
      'Strong portfolio. Explained the reasoning behind each decision and what they would change now.',
      'Friendly and organised. Handled the role-play customer call calmly and followed up with a summary.',
      'Solid fundamentals. Took a hint well on the last exercise and finished it cleanly.'];
    var midNotes = ['Good communicator but answers stayed shallow on the system design question.',
      'Some relevant experience. Unsure about the pace of a small team.',
      'Decent exercise, but needed help to get started. Worth a second conversation.'];
    var badNotes = ['Struggled with the basics of the exercise. Not the right level for this role.',
      'Salary expectations far above our range and not flexible.'];
    var notes = ['', '', 'Referred by Sadia.', 'Available to start in 30 days.', 'Currently on a 2 month notice period.', 'Asked about remote days.', ''];

    var plan = { j1: [6, 4, 2, 1, 3], j2: [5, 3, 1, 0, 2], j3: [6, 2, 0, 0, 1], j4: [0, 0, 0, 1, 2] };
    var candidates = [], interviews = [], n = 0;

    Object.keys(plan).forEach(function (jobId) {
      var job = jobs.find(function (j) { return j.id === jobId; });
      var jobAge = Math.round((today - new Date(job.createdAt + 'T00:00')) / 864e5);
      plan[jobId].forEach(function (count, si) {
        var stage = STAGES[si];
        for (var k = 0; k < count; k++) {
          var name = names[n % names.length]; n++;
          var applied = -Math.max(1, Math.floor(r() * Math.min(jobAge, si === 0 ? 10 : 30)) + (si >= 2 ? 8 : 0));
          if (jobId === 'j4') applied = -40 - Math.floor(r() * 20);
          var first = name.split(' ')[0].toLowerCase(), last = name.split(' ').slice(-1)[0].toLowerCase();
          var c = {
            id: 'c' + n, jobId: jobId, name: name, email: first + '.' + last + '@' + pick(['gmail.com', 'outlook.com', 'yahoo.com']),
            phone: '03' + Math.floor(10 + r() * 40) + '-' + String(Math.floor(1000000 + r() * 8999999)),
            source: pick(sources), link: r() < 0.6 ? 'linkedin.com/in/' + first + '-' + last : '', appliedAt: day(applied), stage: stage,
            order: k, notes: pick(notes), history: [{ at: day(applied), text: 'Applied via ' + 'X' }]
          };
          c.history[0].text = 'Applied via ' + c.source;
          var d = applied;
          var addIv = function (kind, at, quality, done) {
            var iv = { id: uid(), candidateId: c.id, kind: kind, date: day(at), time: pick(['10:00', '11:30', '14:00', '15:30', '16:00']),
              interviewer: pick(ivBy[jobId]), status: done ? 'done' : 'scheduled', scores: {}, rec: '', notes: '' };
            if (done) {
              CRITERIA.forEach(function (cr) {
                var base = quality === 'good' ? 4 : quality === 'mid' ? 3 : 2;
                iv.scores[cr[0]] = Math.max(1, Math.min(5, base + (r() < 0.3 ? 1 : r() < 0.25 ? -1 : 0)));
              });
              iv.rec = quality === 'good' ? (r() < 0.5 ? 'strong-yes' : 'yes') : quality === 'mid' ? (r() < 0.5 ? 'yes' : 'no') : (r() < 0.5 ? 'no' : 'strong-no');
              iv.notes = pick(quality === 'good' ? goodNotes : quality === 'mid' ? midNotes : badNotes);
            }
            interviews.push(iv);
          };
          if (stage === 'interview') {
            d += 3; c.history.push({ at: day(d), text: 'Moved to Interview' });
            if (k % 2 === 0) { addIv(kinds[0], Math.min(-1, d + 2), k === 0 ? 'good' : 'mid', true); addIv(kinds[1], 1 + Math.floor(r() * 5), '', false); }
            else if (k === 3) addIv(kinds[0], -1, '', false); // feedback still missing
            else addIv(kinds[0], Math.floor(r() * 4), '', false);
          }
          if (stage === 'offer' || stage === 'hired') {
            d += 2; c.history.push({ at: day(d), text: 'Moved to Interview' });
            addIv(kinds[0], d + 1, 'good', true); addIv(jobId === 'j3' ? kinds[2] : kinds[1], d + 4, 'good', true); addIv(kinds[3], d + 6, 'good', true);
            d += 7; c.history.push({ at: day(d), text: 'Moved to Offer' });
            c.offer = { amount: Math.round((job.salaryMin + (job.salaryMax - job.salaryMin) * (0.5 + r() * 0.4)) / 5000) * 5000, start: day(stage === 'hired' ? -5 : 21 + Math.floor(r() * 14)) };
            if (stage === 'hired') c.history.push({ at: day(Math.min(-1, d + 3)), text: 'Offer accepted. Moved to Hired' });
          }
          if (stage === 'rejected') {
            d += 3;
            if (r() < 0.6) { c.history.push({ at: day(d), text: 'Moved to Interview' }); addIv(kinds[0], d + 1, 'bad', true); d += 2; }
            c.history.push({ at: day(Math.min(-1, d)), text: 'Rejected' });
          }
          candidates.push(c);
        }
      });
    });

    return {
      version: 1,
      company: { name: 'Kitebird Technologies', city: 'Lahore, Pakistan', website: 'kitebird.example', currency: 'Rs',
        about: 'Kitebird builds simple software that helps small shops sell online. We are a team of 40 in Lahore and Karachi.' },
      jobs: jobs, candidates: candidates, interviews: interviews
    };
  }

  function emptyDb() { var d = seed(); d.jobs = []; d.candidates = []; d.interviews = []; return d; }

  function load() {
    try { var s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* ignore */ }
    var d = seed();
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
    return d;
  }

  var db = load();
  function emit() { listeners.forEach(function (f) { f(); }); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage may be unavailable */ }
    emit();
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) { db = load(); emit(); } });

  // A job encoded into a share link, so the listing opens on any device.
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function packJob(job) {
    var c = db.company;
    return b64e(JSON.stringify({ id: job.id, t: job.title, d: job.dept, l: job.location, w: job.workplace, y: job.type, a: job.salaryMin, b: job.salaryMax,
      s: job.status, x: job.description, r: job.responsibilities, q: job.requirements, e: job.applyEmail, at: job.createdAt,
      c: { n: c.name, ci: c.city, w: c.website, ab: c.about, cu: c.currency } }));
  }
  function unpackJob(s) {
    var o = JSON.parse(b64d(s));
    return { job: { id: o.id, title: o.t, dept: o.d, location: o.l, workplace: o.w, type: o.y, salaryMin: o.a, salaryMax: o.b, status: o.s,
      description: o.x, responsibilities: o.r, requirements: o.q, applyEmail: o.e, createdAt: o.at },
      company: { name: o.c.n, city: o.c.ci, website: o.c.w, about: o.c.ab, currency: o.c.cu } };
  }
  function shareUrl(job) {
    var base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
    return base + 'job.html?id=' + encodeURIComponent(job.id) + '#j=' + packJob(job);
  }

  window.Store = {
    get db() { return db; },
    STAGES: STAGES, CRITERIA: CRITERIA,
    save: save, uid: uid, ymd: ymd, addDays: addDays, shareUrl: shareUrl, unpackJob: unpackJob,
    on: function (f) { listeners.push(f); },
    resetDemo: function () { db = seed(); save(); },
    eraseAll: function () { db = emptyDb(); save(); },
    replace: function (d) { db = d; save(); }
  };
})();
