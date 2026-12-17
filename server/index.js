'use strict';
const path = require('path');
const express = require('express');
const { db, DB_PATH } = require('./db');
const auth = require('./auth');
const crud = require('./crud');
const share = require('./share');
const { buildDashboard, localDate } = require('./dashboard');
const { buildKpis } = require('./kpis');

const PORT = Number(process.env.PORT) || 3000;
// Bind to loopback only. ngrok connects from this machine, so tunnelling still works.
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const app = express();
app.disable('x-powered-by');
// Honour X-Forwarded-* only from the local ngrok agent. In Docker, host traffic arrives via the
// bridge gateway, so docker-compose sets TRUST_PROXY=loopback,uniquelocal.
app.set('trust proxy', (process.env.TRUST_PROXY || 'loopback').split(',').map((s) => s.trim()));
const NGROK_API = process.env.NGROK_API_URL || 'http://127.0.0.1:4040';

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

app.use(express.json({ limit: '2mb' }));

// CSRF defence in depth (cookies are already SameSite=Strict): reject cross-origin writes.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.get('origin');
  if (origin) {
    let ok = false;
    try { ok = new URL(origin).host === req.get('host'); } catch { ok = false; }
    if (!ok) return res.status(403).json({ error: 'Cross-origin request blocked' });
  }
  next();
});

// Public endpoints
app.use('/api/auth', auth.router);
app.use('/api/share', share.router);

// Everything below requires the manager to be signed in
app.use('/api', auth.requireAuth);

app.get('/api/dashboard', (req, res) => res.json(buildDashboard()));
app.get('/api/kpis', (req, res) => {
  const weeks = [4, 12, 26].includes(Number(req.query.weeks)) ? Number(req.query.weeks) : 12;
  res.json(buildKpis(weeks));
});

app.get('/api/sharing/status', async (req, res) => {
  // Detect a running ngrok agent through its local inspection API.
  let tunnel = null;
  try {
    const r = await fetch(`${NGROK_API}/api/tunnels`, { signal: AbortSignal.timeout(800) });
    const data = await r.json();
    const t = (data.tunnels || []).find((x) => x.public_url && x.public_url.startsWith('https://'));
    if (t) tunnel = t.public_url;
  } catch { /* ngrok not running */ }
  const links = db.prepare('SELECT id, name, share_token, share_promo FROM people WHERE share_token IS NOT NULL ORDER BY name').all();
  res.json({ tunnel, links, local: auth.isLocalRequest(req) });
});

app.get('/api/export', (req, res) => {
  const out = { exported_at: new Date().toISOString(), version: 1, tables: {} };
  for (const t of Object.keys(crud.TABLES)) out.tables[t] = db.prepare(`SELECT * FROM ${t}`).all();
  res.set('Content-Disposition', `attachment; filename="manager-hub-backup-${localDate()}.json"`);
  res.json(out);
});

app.get('/api/audit', (req, res) => {
  res.json(db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 300').all());
});

app.use('/api', share.manage);
app.use('/api', crud.router);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Frontend
app.get('/s/:token', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'share.html')));
app.use(express.static(PUBLIC_DIR, { index: 'index.html' }));

// Error handler: surface SQLite constraint errors as 400s
app.use((err, req, res, _next) => {
  const msg = String(err && err.message || err);
  const status = err.status || (/constraint|NOT NULL|FOREIGN KEY/i.test(msg) ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Server error' : msg });
});

app.listen(PORT, HOST, () => {
  console.log(`\n  Manager Hub running at http://localhost:${PORT}`);
  console.log(`  Data: ${DB_PATH}`);
  console.log('  To share over HTTPS with ngrok, run in another terminal:  npm run share\n');
});
