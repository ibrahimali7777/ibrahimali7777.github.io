// Usage: node capture.js out.mp4            -> render full video (silent)
//        node capture.js --stills dir t1 t2 -> PNG stills at times (seconds)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + path.resolve(__dirname, 'render.html'));
  await p.evaluate(() => document.fonts.ready.then(() => Promise.all(
    ['700 40px Pop','900 40px Pop','400 40px Pop','40px Amiri'].map(f => document.fonts.load(f, 'aبب')))));
  const V = await p.evaluate(() => ({ T: VIDEO.TOTAL, F: VIDEO.FPS }));
  if (process.argv[2] === '--stills') {
    const dir = process.argv[3]; fs.mkdirSync(dir, { recursive: true });
    for (const t of process.argv.slice(4)) {
      const d = await p.evaluate(n => VIDEO.frame(n, .92), Math.round(+t * V.F));
      fs.writeFileSync(`${dir}/t${t}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
    }
  } else {
    const n = Math.round(V.T * V.F);
    const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(V.F), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', process.argv[2] || 'out.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < n; i++) {
      const d = await p.evaluate(k => VIDEO.frame(k, .93), i);
      if (!ff.stdin.write(Buffer.from(d.split(',')[1], 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 300 === 0) console.error(`frame ${i}/${n}`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  console.log(JSON.stringify(V)); await b.close();
})();
