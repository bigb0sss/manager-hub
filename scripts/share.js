#!/usr/bin/env node
'use strict';
/*
 * Expose the local app over HTTPS with ngrok.
 *   npm run share            (uses PORT or 3000)
 * Requires the ngrok CLI (https://ngrok.com/download) with an authtoken configured:
 *   ngrok config add-authtoken <token>
 * Optional: NGROK_DOMAIN=your-static-domain.ngrok-free.app npm run share
 */
const { spawn, spawnSync } = require('child_process');

const port = Number(process.env.PORT) || 3000;

const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ngrok']);
if (which.status !== 0) {
  console.error('\n  ngrok is not installed.');
  console.error('  Install it:   brew install ngrok/ngrok/ngrok   (or https://ngrok.com/download)');
  console.error('  Then run:     ngrok config add-authtoken <your-token>\n');
  process.exit(1);
}

(async () => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/auth/status`, { signal: AbortSignal.timeout(1500) });
    const s = await r.json();
    if (!s.setup) {
      console.error('\n  Set your password first: open http://localhost:' + port + ' on this computer.\n');
      process.exit(1);
    }
  } catch {
    console.error(`\n  The app is not running on port ${port}. Start it first with:  docker compose up -d   (or npm start)\n`);
    process.exit(1);
  }

  // The inspector would keep request bodies (passwords) and URLs (share tokens).
  const args = ['http', `127.0.0.1:${port}`, '--inspect=false'];
  if (process.env.NGROK_DOMAIN) args.push(`--url=${process.env.NGROK_DOMAIN}`);
  console.log('\n  Starting ngrok… the HTTPS URL appears below (and on the Settings page of the app).');
  console.log('  Everything except /s/<share-link> pages requires your password.');
  console.log('  Press Ctrl+C to stop sharing.\n');
  const child = spawn('ngrok', args, { stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 0));
  process.on('SIGINT', () => child.kill('SIGINT'));
})();
