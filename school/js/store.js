/* EduTrack data store — everything is kept in this device's localStorage. */
const DB_KEY = 'edutrack.db.v1';

const uid = (p = '') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

function emptyDB() {
  return {
    settings: { setupDone: false, instName: '', instType: 'school', faceThreshold: 0.5, lowAttendance: 75, theme: 'auto',
      requireFace: true, requireBio: true, strictKiosk: true, oneDevice: true, codeMinutes: 20, lateAfter: 10, codeMode: 'fixed' },
    users: [],       // {id, name, role: admin|teacher|student, username, salt, pinHash, studentId?, credIds: []}
    students: [],    // {id, name, roll, classIds: [], email, phone, guardian, photo, faces: [[128 floats]]}
    classes: [],     // {id, name, code, teacherId, room}
    attendance: {},  // "classId|YYYY-MM-DD" -> { studentId: {s: P|A|L|E, m: manual|face|bio|code, t} , _signed?: {by, t} }
    timetable: [],   // {id, classId, day 0..6, start, end, subject}
    announcements: [], // {id, title, body, date, by, pinned}
    exams: [],       // {id, classId, title, max, date, scores: {studentId: number}}
    codes: {},       // classId -> {code, expires}
  };
}

const Store = {
  db: null,
  load() {
    try { this.db = JSON.parse(localStorage.getItem(DB_KEY)) || emptyDB(); }
    catch { this.db = emptyDB(); }
    const base = emptyDB();
    for (const k of Object.keys(base)) if (this.db[k] === undefined) this.db[k] = base[k];
    this.db.settings = { ...base.settings, ...this.db.settings };
    if (!this.db.settings.instId) { this.db.settings.instId = uid('i_'); if (this.db.settings.setupDone) this.save(); }
    return this.db;
  },
  save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(this.db)); }
    catch (e) { alert('Storage is full. Export a backup and remove some face samples or photos.'); throw e; }
  },
  reset() { this.db = emptyDB(); this.save(); },
  export() { return JSON.stringify(this.db, null, 1); },
  import(json) {
    const data = JSON.parse(json);
    if (!data || !data.settings || !Array.isArray(data.students)) throw new Error('Not an EduTrack backup file');
    localStorage.setItem(DB_KEY, JSON.stringify(data));
    this.load();
  },

  // ---------- lookup helpers ----------
  student(id) { return this.db.students.find(s => s.id === id); },
  cls(id) { return this.db.classes.find(c => c.id === id); },
  user(id) { return this.db.users.find(u => u.id === id); },
  studentsIn(classId) { return this.db.students.filter(s => s.classIds.includes(classId)).sort((a, b) => a.roll.localeCompare(b.roll, undefined, { numeric: true })); },
  classesFor(user) {
    if (!user) return [];
    if (user.role === 'admin') return this.db.classes;
    if (user.role === 'teacher') return this.db.classes.filter(c => c.teacherId === user.id);
    const s = this.student(user.studentId);
    return s ? this.db.classes.filter(c => s.classIds.includes(c.id)) : [];
  },

  // ---------- attendance ----------
  record(classId, date) { return this.db.attendance[`${classId}|${date}`] || {}; },
  /** extra: {by, v:{dist, live, bio, ch}} — who marked it and the verification evidence. */
  mark(classId, date, studentId, status, method = 'manual', extra = {}) {
    const key = `${classId}|${date}`;
    const rec = this.db.attendance[key] || (this.db.attendance[key] = {});
    if (status) rec[studentId] = { s: status, m: method, t: Date.now(), ...extra };
    else delete rec[studentId];
  },

  // ---------- rotating check-in code (changes every 30 s) ----------
  CODE_STEP: 30000,
  codeAt(secret, step) {
    let h = 2166136261;
    for (const ch of secret + ':' + step) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 16;
    return String((h >>> 0) % 1000000).padStart(6, '0');
  },
  /** mode 'fixed': one code for the whole session (write it on the board). 'rotating': changes every 30 s. */
  openSession(classId, minutes, mode = 'fixed') {
    const rnd = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
    const s = { secret: uid() + uid(), mode, code: String(rnd).padStart(6, '0'), start: Date.now(), expires: Date.now() + minutes * 60000, date: todayISO() };
    this.db.codes[classId] = s; this.save(); return s;
  },
  currentCode(classId) {
    const s = this.db.codes[classId];
    if (!s) return null;
    return s.mode === 'fixed' ? s.code : this.codeAt(s.secret, Math.floor(Date.now() / this.CODE_STEP));
  },
  /** Fixed: the session code. Rotating: any code from the last 3 minutes (so a pass stays usable). */
  checkCode(classId, code) {
    const s = this.db.codes[classId];
    if (!s) return 'No check-in is open for this class';
    if (Date.now() > s.expires) return 'Check-in for this class has closed';
    code = String(code).trim();
    if (s.mode === 'fixed') return code === s.code ? true : 'Wrong code — check the code on the board';
    const step = Math.floor(Date.now() / this.CODE_STEP);
    return [0, 1, 2, 3, 4, 5].some(k => this.codeAt(s.secret, step - k) === code) ? true : 'Code expired — use the code on the screen now';
  },
  /** Per-student stats across a class (or all classes when classId is null), optional date range. */
  stats(studentId, classId = null, from = null, to = null) {
    let P = 0, A = 0, L = 0, E = 0;
    for (const [key, rec] of Object.entries(this.db.attendance)) {
      const [cid, date] = key.split('|');
      if (classId && cid !== classId) continue;
      if (from && date < from) continue;
      if (to && date > to) continue;
      const r = rec[studentId]; if (!r) continue;
      if (r.s === 'P') P++; else if (r.s === 'A') A++; else if (r.s === 'L') L++; else if (r.s === 'E') E++;
    }
    const counted = P + A + L;           // excused days don't count against the student
    const pct = counted ? Math.round(((P + L) / counted) * 100) : null;
    return { P, A, L, E, total: P + A + L + E, pct };
  },
  daySummary(date) {
    let P = 0, A = 0, L = 0, E = 0, sessions = 0;
    for (const [key, rec] of Object.entries(this.db.attendance)) {
      if (!key.endsWith('|' + date)) continue;
      sessions++;
      for (const [k, r] of Object.entries(rec)) {
        if (k.startsWith('_')) continue;
        if (r.s === 'P') P++; else if (r.s === 'A') A++; else if (r.s === 'L') L++; else if (r.s === 'E') E++;
      }
    }
    return { P, A, L, E, sessions };
  },

  // ---------- auth ----------
  async hash(pin, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  },
  async addUser({ name, role, username, pin, studentId }) {
    username = username.trim().toLowerCase();
    if (this.db.users.some(u => u.username === username)) throw new Error('That username is already taken');
    const salt = uid();
    const u = { id: uid('u_'), name, role, username, salt, pinHash: await this.hash(pin, salt), studentId: studentId || null, credIds: [] };
    this.db.users.push(u); this.save(); return u;
  },
  async setPin(user, pin) { user.salt = uid(); user.pinHash = await this.hash(pin, user.salt); this.save(); },
  async checkLogin(username, pin) {
    const u = this.db.users.find(x => x.username === username.trim().toLowerCase());
    if (!u) return null;
    return (await this.hash(pin, u.salt)) === u.pinHash ? u : null;
  },

  // ---------- demo data ----------
  async seedDemo() {
    const d = this.db;
    const t1 = await this.addUser({ name: 'Ms. Sara Khan', role: 'teacher', username: 'sara', pin: '1234' });
    const t2 = await this.addUser({ name: 'Mr. Ahmed Raza', role: 'teacher', username: 'ahmed', pin: '1234' });
    const uni = d.settings.instType === 'university' || d.settings.instType === 'college';
    const classes = uni
      ? [['Computer Science 101', 'CS101', t1.id, 'Lab 2'], ['Calculus I', 'MATH110', t2.id, 'Hall B'], ['English Composition', 'ENG105', t1.id, 'Room 12']]
      : [['Grade 8 - A', '8A', t1.id, 'Room 8'], ['Grade 8 - B', '8B', t2.id, 'Room 9'], ['Grade 9 - A', '9A', t1.id, 'Room 11']];
    for (const [name, code, teacherId, room] of classes) d.classes.push({ id: uid('c_'), name, code, teacherId, room });
    const names = ['Ali Hassan', 'Ayesha Malik', 'Bilal Ahmed', 'Fatima Noor', 'Hamza Iqbal', 'Hira Shah', 'Usman Tariq', 'Zainab Ali', 'Omar Farooq', 'Maryam Aziz', 'Saad Qureshi', 'Amna Riaz', 'Daniyal Butt', 'Iqra Javed', 'Taha Siddiqui', 'Noor Fatima', 'Rayan Khalid', 'Sana Mir'];
    names.forEach((name, i) => {
      const c = d.classes[i % d.classes.length];
      const classIds = uni ? [c.id, d.classes[(i + 1) % d.classes.length].id] : [c.id];
      d.students.push({ id: uid('s_'), name, roll: String(101 + i), classIds, email: name.split(' ')[0].toLowerCase() + '@example.com', phone: '', guardian: '', photo: '', faces: [] });
    });
    // portal account for the first student
    const s0 = d.students[0];
    await this.addUser({ name: s0.name, role: 'student', username: s0.roll, pin: '1234', studentId: s0.id });
    // 20 school days of history
    const day = new Date();
    let added = 0;
    while (added < 20) {
      day.setDate(day.getDate() - 1);
      if (day.getDay() === 0 || day.getDay() === 6) continue;
      const iso = new Date(day.getTime() - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      for (const c of d.classes) for (const s of this.studentsIn(c.id)) {
        const r = Math.random(), weak = s.roll.endsWith('4') || s.roll.endsWith('9');
        const st = r < (weak ? 0.3 : 0.06) ? 'A' : r < (weak ? 0.38 : 0.12) ? 'L' : r < (weak ? 0.42 : 0.15) ? 'E' : 'P';
        this.mark(c.id, iso, s.id, st, 'manual');
      }
      added++;
    }
    const subj = uni ? null : ['Mathematics', 'English', 'Science', 'Urdu', 'Computer', 'Islamiat'];
    d.classes.forEach((c, ci) => {
      for (let dow = 1; dow <= 5; dow++) {
        const slots = uni ? [[['09:00', '10:30'], ['11:00', '12:30'], ['14:00', '15:30']][(ci + dow) % 3]] : [['08:00', '08:45'], ['08:45', '09:30'], ['09:45', '10:30'], ['10:30', '11:15']];
        slots.forEach((sl, k) => d.timetable.push({ id: uid('t_'), classId: c.id, day: dow, start: sl[0], end: sl[1], subject: uni ? c.name : subj[(k + dow + ci) % subj.length] }));
      }
      ['Quiz 1', 'Midterm'].forEach((title, k) => {
        const max = k ? 100 : 20, scores = {};
        for (const s of this.studentsIn(c.id)) scores[s.id] = Math.round(max * (0.45 + Math.random() * 0.55));
        d.exams.push({ id: uid('e_'), classId: c.id, title, max, date: todayISO(), scores });
      });
    });
    d.announcements.push(
      { id: uid('a_'), title: 'Welcome to EduTrack', body: 'Attendance can now be marked manually, by face scan, or by fingerprint self check-in.', date: todayISO(), by: 'Admin', pinned: true },
      { id: uid('a_'), title: 'Parent–teacher meeting', body: 'Meeting on Friday at 10:00 AM in the main hall.', date: todayISO(), by: 'Ms. Sara Khan', pinned: false },
    );
    this.save();
  },
};

window.Store = Store; window.uid = uid; window.todayISO = todayISO;
