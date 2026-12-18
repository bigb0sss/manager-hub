'use strict';
// Finds this app's HTTPS tunnel through the ngrok agent's local API.
const http = require('http');

const API = process.env.NGROK_API_URL || 'http://127.0.0.1:4040';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Uses http.get rather than fetch, because the Host header has to be set. */
function readAgent(path) {
  return new Promise((resolve) => {
    const url = new URL(path, API);
    const req = http.get(url, {
      // From Docker the agent is reached as host.docker.internal; ask for it by its own local name.
      headers: { host: `localhost:${url.port || 80}` },
      signal: AbortSignal.timeout(800),
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('error', () => resolve(null));
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null)); // ngrok not running
  });
}

/** True if a forwarding address ("3000", "localhost:3000", "http://127.0.0.1:3000") is this app. */
function pointsHere(addr, port) {
  let s = String(addr || '');
  if (/^\d+$/.test(s)) s = `localhost:${s}`;
  if (!s.includes('://')) s = `http://${s}`;
  try {
    const url = new URL(s);
    return LOOPBACK.has(url.hostname) && Number(url.port || 80) === Number(port);
  } catch {
    return false;
  }
}

/** Only a tunnel to this app's port: any other would send share tokens to someone else's site. */
async function findTunnel(port) {
  const data = await readAgent('/api/tunnels');
  if (!Array.isArray(data?.tunnels)) return null;
  const match = data.tunnels.find((t) => String(t?.public_url).startsWith('https://') && pointsHere(t?.config?.addr, port));
  return match ? match.public_url : null;
}

module.exports = { findTunnel, pointsHere };
