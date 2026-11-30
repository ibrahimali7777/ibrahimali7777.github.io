/* QR helpers: draw (qrcode-generator) and scan from a <video> (jsQR). */
const QR = {
  svg(text, ecc = 'M') {
    const q = qrcode(0, ecc);
    q.addData(text, 'Byte'); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  },
  /** Scans frames from a playing video; calls onText(text) for every QR found. Returns stop(). */
  scan(video, onText, every = 160) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    let stopped = false, busy = false, timer;
    const tick = () => {
      if (stopped) return;
      if (!busy && video.readyState >= 2 && video.videoWidth) {
        busy = true;
        try {
          const scale = Math.min(1, 720 / video.videoWidth);
          c.width = Math.round(video.videoWidth * scale); c.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, c.width, c.height);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
          if (r && r.data) onText(r.data);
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
