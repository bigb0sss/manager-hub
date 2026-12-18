'use strict';
const crypto = require('crypto');
const net = require('net');
const express = require('express');
const { db, getSetting, setSetting } = require('./db');

const COOKIE = 'mh_session';
const SESSION_DAYS = 14;
const SCRYPT = { N: 16384, r: 8, p: 1 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const [alg, salt, hash] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'base64'), expected.length, SCRYPT);
  return crypto.timingSafeEqual(actual, expected);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore */ }
  }
  return out;
}

function currentSession(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  return db.prepare("SELECT * FROM sessions WHERE token_hash = ? AND expires_at > datetime('now')").get(sha256(token)) || null;
}

function createSession(req, res) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO sessions (token_hash, expires_at) VALUES (?, datetime('now', '+${SESSION_DAYS} days'))`).run(sha256(token));
  db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure, // true when served over https via ngrok (trust proxy)
    maxAge: SESSION_DAYS * 864e5,
    path: '/',
  });
}

/**
 * True only for requests made directly on this machine (not tunnelled through ngrok).
 * "This machine" = the trusted-proxy networks (loopback; in Docker also the bridge gateway,
 * which is only reachable because the port is published on 127.0.0.1).
 */
function isLocalRequest(req) {
  const trusted = req.app.get('trust proxy fn');
  const ra = req.socket.remoteAddress || '';
  return trusted(ra, 0) && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'];
}

// In-memory brute-force protection for the login endpoint.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5; // per network
const MAX_REMOTE_FAILURES = 30; // all networks together; never applies to sign-in on this computer
const ALL_REMOTE = 'remote:*';
const failures = new Map();

/** An IPv4 address, or the /64 of an IPv6 one: a single IPv6 host can use any address in its /64. */
function network(ip) {
  const addr = String(ip || '').split('%')[0].toLowerCase();
  if (!net.isIPv6(addr)) return addr;
  const v4 = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1];
  const [head, tail] = addr.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  // An IPv4 ending stands for two groups
  const used = left.length + right.length + (addr.includes('.') ? 1 : 0);
  const groups = tail === undefined ? left : [...left, ...Array(8 - used).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

function loginKey(req) {
  return `${isLocalRequest(req) ? 'local' : 'remote'}:${network(req.ip)}`;
}
function failureCount(key) {
  const f = failures.get(key);
  return f && Date.now() - f.first <= WINDOW_MS ? f.count : 0;
}
function isLocked(key) {
  if (failureCount(key) >= MAX_FAILURES) return true;
  return key.startsWith('remote:') && failureCount(ALL_REMOTE) >= MAX_REMOTE_FAILURES;
}
function recordFailure(key) {
  const now = Date.now();
  for (const [k, f] of failures) if (now - f.first > WINDOW_MS) failures.delete(k);
  for (const k of key.startsWith('remote:') ? [key, ALL_REMOTE] : [key]) {
    const f = failures.get(k);
    if (f) f.count++;
    else failures.set(k, { count: 1, first: now });
  }
}

function requireAuth(req, res, next) {
  if (currentSession(req)) return next();
  res.status(401).json({ error: 'Not signed in' });
}

const router = express.Router();

router.get('/status', (req, res) => {
  res.json({ setup: !!getSetting('password_hash'), authed: !!currentSession(req), local: isLocalRequest(req) });
});

router.post('/setup', (req, res) => {
  if (getSetting('password_hash')) return res.status(400).json({ error: 'Password already set' });
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'Initial setup must be done on this computer (http://localhost)' });
  const password = String(req.body.password || '');
  if (password.length < 10) return res.status(400).json({ error: 'Use at least 10 characters' });
  setSetting('password_hash', hashPassword(password));
  createSession(req, res);
  res.json({ ok: true });
});

router.post('/login', (req, res) => {
  const key = loginKey(req);
  if (isLocked(key)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  const password = req.body?.password;
  const ok = typeof password === 'string' && verifyPassword(password, getSetting('password_hash'));
  if (!ok) {
    recordFailure(key);
    return res.status(401).json({ error: 'Wrong password' });
  }
  failures.delete(key);
  createSession(req, res);
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  const token = parseCookies(req)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.post('/password', requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(String(current || ''), getSetting('password_hash'))) {
    return res.status(400).json({ error: 'Current password is wrong' });
  }
  if (String(next || '').length < 10) return res.status(400).json({ error: 'Use at least 10 characters' });
  setSetting('password_hash', hashPassword(String(next)));
  db.prepare('DELETE FROM sessions').run(); // sign out everywhere
  createSession(req, res);
  res.json({ ok: true });
});

module.exports = { router, requireAuth, isLocalRequest };
