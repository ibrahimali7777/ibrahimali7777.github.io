/* QR helpers: draw (qrcode-generator) and scan from a <video> (built-in BarcodeDetector, falling back to jsQR). */
const QR = {
  svg(text, ecc = 'M') {
    const q = qrcode(0, ecc);
    // Alphanumeric mode (0-9 A-Z space $%*+-./:) packs 5.5 bits/char instead of 8 → a smaller, easier-to-scan QR
    q.addData(text, /^[0-9A-Z $%*+\-./:]+$/.test(text) ? 'Alphanumeric' : 'Byte'); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 3, scalable: true });
  },
  _detector: undefined,
  async detector() {
    if (this._detector !== undefined) return this._detector;
    this._detector = null;
    try {
      if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) this._detector = new BarcodeDetector({ formats: ['qr_code'] });
    } catch {}
    return this._detector;
  },
  /** Scans frames from a playing video; calls onText(text) for every QR found. Returns stop(). */
  scan(video, onText, every = 110) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    let stopped = false, busy = false, timer, flip = 0;
    const jsqr = (sx, sy, sw, sh, max) => {
      const scale = Math.min(1, max / sw);
      c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      return r && r.data;
    };
    const tick = async () => {
      if (stopped) return;
      if (!busy && video.readyState >= 2 && video.videoWidth) {
        busy = true;
        try {
          let text = null;
          const det = await this.detector();
          if (det) {
            const codes = await det.detect(video);
            text = codes[0] && codes[0].rawValue;
          } else {
            // alternate between the whole frame and a sharper centre crop (where students hold their phone)
            const W = video.videoWidth, H = video.videoHeight;
            text = (flip++ % 2) ? jsqr(W * 0.2, H * 0.1, W * 0.6, H * 0.8, 900) : jsqr(0, 0, W, H, 1000);
          }
          if (text && !stopped) onText(text);
        } catch (e) { console.warn(e); }
        busy = false;
      }
      timer = setTimeout(tick, every);
    };
    tick();
    return () => { stopped = true; clearTimeout(timer); };
  },
};
window.QR = QR;
