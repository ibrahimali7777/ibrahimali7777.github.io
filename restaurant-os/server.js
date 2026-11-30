'use strict';
const path = require('node:path');
const express = require('express');
require('./src/db');
const { seedPlatform } = require('./src/seed');
const { HttpError } = require('./src/auth');

seedPlatform();

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
app.disable('x-powered-by');

// security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'self'");
  next();
});

app.use(express.json({ limit: '1mb' }));

// CSRF defence: state-changing API calls must be JSON (cannot be sent cross-site without a CORS preflight)
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json'))
    return next(new HttpError(415, 'Content-Type must be application/json'));
  next();
});

app.use('/api/auth', require('./src/routes/auth').router);
app.use('/api/platform', require('./src/routes/platform'));
app.use('/api/public', require('./src/routes/public'));
app.use('/api/reports', require('./src/routes/reports'));
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api', require('./src/routes/app'));
app.use('/api', (req, res, next) => next(new HttpError(404, 'Not found')));

// pages
const pub = path.join(__dirname, 'public');
// uploaded dish photos (only image files with random names live here)
app.use('/uploads', express.static(path.join(require('./src/db').DATA_DIR, 'uploads'), {
  maxAge: '7d', index: false, dotfiles: 'deny',
  setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff'),
}));
app.use(express.static(pub, { extensions: ['html'], maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
const page = (f) => (req, res) => res.sendFile(path.join(pub, f));
app.get('/login', page('login.html'));
app.get('/admin', page('admin.html'));
app.get('/app', page('app.html'));
app.get('/m/:slug', page('menu.html'));
app.get('/r/:slug', page('menu.html'));

// errors
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  let message = status >= 500 ? 'Something went wrong on our side' : err.message;
  if (/UNIQUE constraint failed/.test(err.message || '')) { message = 'That value already exists'; }
  if (req.path.startsWith('/api')) return res.status(/UNIQUE/.test(err.message || '') ? 409 : status).json({ error: message });
  res.status(status).send(message);
});

const PORT = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`  🍽️  RestaurantOS running at http://localhost:${PORT}\n     Staff login:  http://localhost:${PORT}/login\n     Admin panel:  http://localhost:${PORT}/admin\n`);
    // addresses that phones/tablets on the same Wi-Fi can open
    const lan = Object.values(require('node:os').networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
    if (lan.length) console.log(`  📱 On phones/tablets connected to the same Wi-Fi, open:\n${lan.map((ip) => `     http://${ip}:${PORT}/login`).join('\n')}\n`);
  });
}
module.exports = app;
