/* Face recognition + liveness using face-api.js (runs 100% on-device, no photos are uploaded). */
const Face = {
  ready: false,
  loading: null,
  stream: null,
  facing: 'user',
  /** Remembered front/back choice per screen. */
  pref(key, dflt = 'user') { try { return localStorage.getItem('et.cam.' + key) || dflt; } catch { return dflt; } },
  setPref(key, v) { try { localStorage.setItem('et.cam.' + key, v); } catch {} },
  base: 'vendor/face-api/',

  load() {
    if (this.ready) return Promise.resolve();
    if (this.loading) return this.loading;
    this.loading = (async () => {
      if (!window.faceapi) await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = this.base + 'face-api.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load face library'));
        document.head.appendChild(s);
      });
      const url = this.base + 'model';
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(url),
        faceapi.nets.faceLandmark68Net.loadFromUri(url),
        faceapi.nets.faceRecognitionNet.loadFromUri(url),
        faceapi.nets.faceExpressionNet.loadFromUri(url),
      ]);
      this.ready = true;
    })();
    this.loading.catch(() => { this.loading = null; });
    return this.loading;
  },

  async startCamera(video, facing = 'user') {
    this.stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not supported in this browser');
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = this.stream;
    this.facing = facing;
    const box = video.closest('.cam'); if (box) box.classList.toggle('rear', facing === 'environment');
    video.setAttribute('playsinline', '');
    video.muted = true;
    await video.play();
    await new Promise(r => (video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true })));
  },
  stopCamera() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
  },

  opts() { return new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }); },
  async detectOne(input) {
    return faceapi.detectSingleFace(input, this.opts()).withFaceLandmarks().withFaceExpressions().withFaceDescriptor();
  },
  async detectAll(input) {
    return faceapi.detectAllFaces(input, this.opts()).withFaceLandmarks().withFaceExpressions().withFaceDescriptors();
  },

  /** Build a matcher from enrolled students. */
  matcher(students, threshold) {
    const labeled = students.filter(s => s.faces && s.faces.length)
      .map(s => new faceapi.LabeledFaceDescriptors(s.id, s.faces.map(f => new Float32Array(f))));
    return labeled.length ? new faceapi.FaceMatcher(labeled, threshold) : null;
  },
  /** Smallest distance between a live descriptor and a student's enrolled samples. */
  distanceTo(student, descriptor) {
    if (!student?.faces?.length) return 1;
    return Math.min(...student.faces.map(f => faceapi.euclideanDistance(new Float32Array(f), descriptor)));
  },

  // ---------- liveness ----------
  /** Head yaw from landmarks: ~0.5 = facing camera; >0.5 = turned to the person's LEFT, <0.5 = RIGHT (raw, un-mirrored frame). */
  yaw(det) {
    const p = det.landmarks.positions, l = p[0].x, r = p[16].x, nose = p[30].x;
    return (nose - l) / ((r - l) || 1);
  },
  frontal(det) { return Math.abs(this.yaw(det) - 0.5) < 0.12; },
  CHALLENGES: {
    // `rest` must be seen first, then `test` — a still photo can never show that change.
    left:  { text: 'Slowly turn your head to the LEFT', icon: '⬅️', rest: d => Math.abs(Face.yaw(d) - 0.5) < 0.1, test: d => Face.yaw(d) > 0.64 },
    right: { text: 'Slowly turn your head to the RIGHT', icon: '➡️', rest: d => Math.abs(Face.yaw(d) - 0.5) < 0.1, test: d => Face.yaw(d) < 0.36 },
    smile: { text: 'Keep a straight face… now give a big SMILE', icon: '😁', rest: d => (d.expressions?.happy || 0) < 0.3, test: d => (d.expressions?.happy || 0) > 0.8 },
  },
  randomChallenges(n = 2) {
    const k = Object.keys(this.CHALLENGES).sort(() => Math.random() - 0.5);
    return k.slice(0, n);
  },
  /** True when two consecutive boxes are plausibly the same face (stops swapping a photo/phone in mid-check). */
  continuous(a, b) {
    if (!a || !b) return true;
    const dx = (a.x + a.width / 2) - (b.x + b.width / 2), dy = (a.y + a.height / 2) - (b.y + b.height / 2);
    return Math.hypot(dx, dy) < Math.max(a.width, b.width) * 0.6 && Math.abs(a.width - b.width) < a.width * 0.45;
  },

  /**
   * Full anti-spoof verification for ONE expected student.
   * Steps: frontal identity match → random live challenges (head turns / smile) → final frontal identity match.
   * Only one face may be in view the whole time and it must not "jump" (photo swap).
   * Resolves {ok, distance, challenges} or {ok:false, reason}.
   */
  async verifyLive(video, student, { threshold = 0.5, challenges = this.randomChallenges(2), onStatus = () => {}, canvas, timeoutMs = 45000, isCancelled = () => false } = {}) {
    const steps = ['match', ...challenges, 'match'];
    let i = 0, prevBox = null, best = 1, stepStart = Date.now(), rested = false;
    const started = Date.now();
    const say = () => {
      const s = steps[i];
      onStatus(s === 'match' ? (i === 0 ? 'Look straight at the camera' : 'Now look straight at the camera again') : `${this.CHALLENGES[s].icon} ${this.CHALLENGES[s].text}`, i, steps.length);
    };
    say();
    while (i < steps.length) {
      if (isCancelled()) return { ok: false, reason: 'Cancelled' };
      if (Date.now() - started > timeoutMs) return { ok: false, reason: 'Live check not completed — follow the instructions on screen' };
      if (Date.now() - stepStart > 15000) return { ok: false, reason: 'Challenge not completed in time' };
      const dets = await this.detectAll(video);
      if (canvas) this.drawBoxes(canvas, video, dets.map(d => ({ box: d.detection.box, color: dets.length > 1 ? '#ef4444' : '#22c55e' })));
      if (dets.length > 1) { onStatus('⚠️ Only ONE face may be in view', i, steps.length); prevBox = null; await this.sleep(150); continue; }
      if (!dets.length) { await this.sleep(120); continue; }
      const d = dets[0], box = d.detection.box;
      if (!this.continuous(prevBox, box)) return { ok: false, reason: 'Face changed during the check — start again' };
      prevBox = box;
      const step = steps[i];
      if (step === 'match') {
        if (!this.frontal(d)) { await this.sleep(80); continue; }
        const dist = this.distanceTo(student, d.descriptor);
        if (dist > threshold) return { ok: false, reason: 'Face does not match the enrolled student', distance: dist };
        best = Math.min(best, dist);
        i++; stepStart = Date.now(); rested = false; if (i < steps.length) say();
      } else if (!rested) {
        rested = this.CHALLENGES[step].rest(d);
      } else if (this.CHALLENGES[step].test(d)) {
        i++; stepStart = Date.now(); rested = false; if (i < steps.length) say();
        try { navigator.vibrate?.(40); } catch {}
      }
      await this.sleep(60);
    }
    return { ok: true, distance: best, challenges };
  },
  sleep: ms => new Promise(r => setTimeout(r, ms)),

  snapshot(video, size = 160) {
    const c = document.createElement('canvas');
    const s = Math.min(video.videoWidth, video.videoHeight);
    c.width = c.height = size;
    c.getContext('2d').drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.7);
  },

  drawBoxes(canvas, video, results) {
    const dims = { width: video.videoWidth, height: video.videoHeight };
    canvas.width = dims.width; canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const r of results) {
      const b = r.box; ctx.lineWidth = 3;
      ctx.strokeStyle = r.color || '#22c55e';
      ctx.strokeRect(b.x, b.y, b.width, b.height);
      if (r.label) {
        ctx.font = '600 18px system-ui, sans-serif';
        const w = ctx.measureText(r.label).width + 12;
        ctx.fillStyle = r.color || '#22c55e';
        ctx.fillRect(b.x - 1.5, b.y - 26, w, 26);
        ctx.fillStyle = '#fff';
        if (this.facing === 'environment') ctx.fillText(r.label, b.x + 4.5, b.y - 7);
        else { // front camera is mirrored with CSS, so mirror the text back
          ctx.save(); ctx.scale(-1, 1); ctx.fillText(r.label, -(b.x - 1.5) - w + 6, b.y - 7); ctx.restore();
        }
      }
    }
  },
};
window.Face = Face;
