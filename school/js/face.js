/* Face recognition using face-api.js (runs 100% on-device, no photos are uploaded). */
const Face = {
  ready: false,
  loading: null,
  stream: null,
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
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(url),
        faceapi.nets.faceRecognitionNet.loadFromUri(url),
      ]);
      this.ready = true;
    })();
    this.loading.catch(() => { this.loading = null; });
    return this.loading;
  },

  async startCamera(video, facing = 'user') {
    this.stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not supported in this browser');
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = this.stream;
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
    return faceapi.detectSingleFace(input, this.opts()).withFaceLandmarks(true).withFaceDescriptor();
  },
  async detectAll(input) {
    return faceapi.detectAllFaces(input, this.opts()).withFaceLandmarks(true).withFaceDescriptors();
  },

  /** Build a matcher from enrolled students. */
  matcher(students, threshold) {
    const labeled = students.filter(s => s.faces && s.faces.length)
      .map(s => new faceapi.LabeledFaceDescriptors(s.id, s.faces.map(f => new Float32Array(f))));
    return labeled.length ? new faceapi.FaceMatcher(labeled, threshold) : null;
  },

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
        // video is mirrored with CSS, so mirror text back
        ctx.save(); ctx.scale(-1, 1); ctx.fillStyle = '#fff';
        ctx.fillText(r.label, -(b.x - 1.5) - w + 6, b.y - 7); ctx.restore();
      }
    }
  },
};
window.Face = Face;
