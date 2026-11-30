// ClinicOS data store. Everything lives in this browser's localStorage.
(function () {
  'use strict';
  var KEY = 'clinicos.v1';
  var listeners = [];

  function uid() { return Math.random().toString(36).slice(2, 10); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function toMin(t) { var p = t.split(':').map(Number); return p[0] * 60 + p[1]; }
  function slotsFor(doc) {
    var out = [], t = toMin(doc.start), end = toMin(doc.end), step = Math.max(5, Number(doc.slot) || 30);
    while (t + step <= end) { out.push(pad(Math.floor(t / 60)) + ':' + pad(t % 60)); t += step; }
    return out;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function seed() {
    var r = rng(7);
    var pick = function (a) { return a[Math.floor(r() * a.length)]; };
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();

    var doctors = [
      { id: 'd1', name: 'Dr. Sara Malik', specialty: 'General Physician', color: '#1f7a68', start: '09:00', end: '17:00', slot: 30, fee: 1500 },
      { id: 'd2', name: 'Dr. Omar Siddiqui', specialty: 'Dentist', color: '#5b5bd6', start: '10:00', end: '18:00', slot: 30, fee: 2500 },
      { id: 'd3', name: 'Dr. Ayesha Khan', specialty: 'Pediatrician', color: '#c2410c', start: '09:00', end: '14:00', slot: 20, fee: 2000 }
    ];
    var services = [
      { id: uid(), name: 'Consultation', price: 1500 }, { id: uid(), name: 'Follow-up visit', price: 800 },
      { id: uid(), name: 'Blood test (CBC)', price: 1200 }, { id: uid(), name: 'Blood sugar test', price: 400 },
      { id: uid(), name: 'X-ray', price: 2500 }, { id: uid(), name: 'Dressing', price: 500 },
      { id: uid(), name: 'Injection', price: 300 }, { id: uid(), name: 'Scaling & polishing', price: 4000 },
      { id: uid(), name: 'Tooth extraction', price: 3500 }, { id: uid(), name: 'Vaccination', price: 2200 }
    ];
    var extras = { d1: [2, 3, 5, 6], d2: [7, 8, 4], d3: [9, 6, 3] };
    var reasons = {
      d1: ['Fever', 'BP check', 'Sugar review', 'Stomach pain', 'Cough and cold', 'Headache', 'Back pain', 'Follow-up'],
      d2: ['Toothache', 'Cleaning', 'Root canal session', 'Bleeding gums', 'Sensitivity', 'Check-up'],
      d3: ['Routine check-up', 'Vaccination', 'Fever', 'Ear pain', 'Loose motions', 'Sore throat']
    };
    var dx = {
      d1: ['Viral fever', 'Hypertension follow-up', 'Type 2 diabetes review', 'Gastritis', 'Upper respiratory infection', 'Seasonal allergy', 'Migraine', 'Lower back pain'],
      d2: ['Dental caries', 'Scaling & polishing', 'Root canal (session)', 'Tooth extraction', 'Gingivitis', 'Tooth sensitivity'],
      d3: ['Routine check-up', 'Vaccination', 'Common cold', 'Otitis media', 'Acute diarrhoea', 'Tonsillitis']
    };
    var rx = ['Paracetamol 500mg · 1 tab three times daily · 3 days', 'Omeprazole 20mg · 1 cap before breakfast · 14 days',
      'Cetirizine 10mg · 1 tab at night · 5 days', 'Amoxicillin 500mg · 1 cap three times daily · 5 days',
      'ORS sachets · after each loose stool', 'Ibuprofen 400mg · 1 tab twice daily after meals · 3 days',
      'Chlorhexidine mouthwash · rinse twice daily · 7 days', 'Metformin 500mg · 1 tab twice daily · continue'];
    var notes = ['Vitals stable. Advised rest and fluids.', 'Patient improving since last visit.', 'Mild tenderness on examination.',
      'BP 130/85. Continue current plan.', 'Advised diet changes and a review in two weeks.', 'No complications. Parents counselled.'];

    var names = ['Ahmed Raza', 'Fatima Noor', 'Bilal Hussain', 'Zainab Ali', 'Hamza Sheikh', 'Maryam Iqbal', 'Usman Tariq', 'Hira Aslam',
      'Ali Haider', 'Sana Javed', 'Imran Qureshi', 'Noor Fatima', 'Danish Mirza', 'Aisha Rehman', 'Kashif Butt', 'Mehwish Anwar',
      'Saad Ahmed', 'Rabia Saleem', 'Hassan Yousaf', 'Iqra Shahid'];
    var female = { 'Fatima Noor': 1, 'Zainab Ali': 1, 'Maryam Iqbal': 1, 'Hira Aslam': 1, 'Sana Javed': 1, 'Noor Fatima': 1, 'Aisha Rehman': 1, 'Mehwish Anwar': 1, 'Rabia Saleem': 1, 'Iqra Shahid': 1 };
    var allergies = ['', '', '', '', 'Penicillin', '', 'Peanuts', '', '', 'Sulfa drugs'];
    var patients = names.map(function (n, i) {
      var born = addDays(today, -Math.floor(365 * (3 + r() * 62)));
      return {
        id: 'p' + (i + 1), name: n, phone: '03' + Math.floor(10 + r() * 40) + '-' + String(Math.floor(1000000 + r() * 8999999)),
        dob: ymd(born), gender: female[n] ? 'Female' : 'Male', blood: pick(['A+', 'B+', 'O+', 'AB+', 'A-', 'O-', 'B+', 'O+']),
        allergies: allergies[i % allergies.length], notes: '', createdAt: ymd(addDays(today, -Math.floor(r() * 120)))
      };
    });

    var appointments = [], visits = [], invoices = [], invNo = 1001;
    for (var off = -45; off <= 6; off++) {
      var day = addDays(today, off);
      if (day.getDay() === 0) continue;
      var ds = ymd(day);
      doctors.forEach(function (d) {
        var sl = slotsFor(d).map(function (t) { return [r(), t]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
        var n = 2 + Math.floor(r() * 5);
        sl.slice(0, n).sort().forEach(function (t) {
          var p = pick(patients), status = 'booked', x = r();
          if (off < 0) status = x < 0.8 ? 'completed' : x < 0.88 ? 'no-show' : 'cancelled';
          else if (off === 0 && toMin(t) + d.slot <= nowMin) status = x < 0.9 ? 'completed' : 'no-show';
          var a = { id: uid(), patientId: p.id, doctorId: d.id, date: ds, time: t, reason: pick(reasons[d.id]), status: status, createdAt: ymd(addDays(day, -3)) };
          appointments.push(a);
          if (status !== 'completed') return;
          visits.push({ id: uid(), apptId: a.id, patientId: p.id, doctorId: d.id, date: ds, diagnosis: pick(dx[d.id]), notes: pick(notes), rx: pick(rx) + (r() < 0.4 ? '\n' + pick(rx) : '') });
          var items = [{ desc: 'Consultation · ' + d.specialty, qty: 1, price: d.fee }];
          if (r() < 0.35) { var s = services[pick(extras[d.id])]; items.push({ desc: s.name, qty: 1, price: s.price }); }
          var total = items.reduce(function (s2, it) { return s2 + it.qty * it.price; }, 0);
          var paid = total;
          if (off > -10 && r() < 0.3) paid = r() < 0.5 ? 0 : Math.round(total / 2);
          invoices.push({
            id: uid(), no: 'INV-' + (invNo++), apptId: a.id, patientId: p.id, doctorId: d.id, date: ds, items: items, discount: 0,
            payments: paid ? [{ date: ds, amount: paid, method: pick(['Cash', 'Cash', 'Cash', 'Card', 'Bank transfer']) }] : []
          });
        });
      });
    }

    // A live queue for today: finished visits are done, a few booked patients are waiting.
    var tStr = ymd(today), queue = { date: tStr, next: 1, tokens: [] };
    appointments.filter(function (a) { return a.date === tStr && a.status === 'completed'; }).forEach(function (a) {
      queue.tokens.push({ no: queue.next++, patientId: a.patientId, doctorId: a.doctorId, apptId: a.id, status: 'done', at: Date.now() - 3600000 });
    });
    var waitingCount = {};
    appointments.filter(function (a) { return a.date === tStr && a.status === 'booked'; }).forEach(function (a) {
      waitingCount[a.doctorId] = (waitingCount[a.doctorId] || 0) + 1;
      if (waitingCount[a.doctorId] > 2) return;
      a.status = 'checked-in';
      queue.tokens.push({ no: queue.next++, patientId: a.patientId, doctorId: a.doctorId, apptId: a.id, status: waitingCount[a.doctorId] === 1 ? 'serving' : 'waiting', at: Date.now() - (20 - queue.next) * 60000 });
    });

    return {
      version: 1,
      clinic: { name: 'CityCare Family Clinic', address: '12 Main Boulevard, Gulberg, Lahore', phone: '042-3576 1234', email: 'hello@citycare.example', currency: 'Rs' },
      doctors: doctors, services: services, patients: patients, appointments: appointments, visits: visits, invoices: invoices,
      nextInv: invNo, queue: queue
    };
  }

  function emptyDb() {
    var d = seed();
    d.patients = []; d.appointments = []; d.visits = []; d.invoices = []; d.nextInv = 1001;
    d.queue = { date: ymd(new Date()), next: 1, tokens: [] };
    return d;
  }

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
  function queueToday() {
    var t = ymd(new Date());
    if (!db.queue || db.queue.date !== t) db.queue = { date: t, next: 1, tokens: [] };
    return db.queue;
  }

  window.addEventListener('storage', function (e) { if (e.key === KEY) { db = load(); emit(); } });

  window.Store = {
    get db() { return db; },
    save: save, uid: uid, ymd: ymd, addDays: addDays, slotsFor: slotsFor, toMin: toMin, queueToday: queueToday,
    on: function (f) { listeners.push(f); },
    resetDemo: function () { db = seed(); save(); },
    eraseAll: function () { db = emptyDb(); save(); },
    replace: function (d) { db = d; save(); },
    reload: function () { db = load(); emit(); }
  };
})();
