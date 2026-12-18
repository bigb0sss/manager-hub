import { get, post, del, esc, bind, toast, copyText, fmtDate, store, personColors, personTag } from '../lib.js';

const THEMES = [
  ['system', 'System', 'Light or dark, follows your Mac'],
  ['light', 'Light', 'Executive Slate'],
  ['dark', 'Dark', 'Executive Slate, dark'],
  ['neon', 'Neon Night', 'The cyberpunk theme'],
];
const currentTheme = () => localStorage.getItem('mh-theme') || 'system';

function applyTheme(t) {
  localStorage.setItem('mh-theme', t);
  const d = document.documentElement;
  if (t === 'system') d.removeAttribute('data-theme'); else d.setAttribute('data-theme', t);
  d.classList.toggle('fx', t === 'neon' && localStorage.getItem('mh-effects') !== 'off');
}

export default async function page(root) {
  async function render() {
    const [s, audit] = await Promise.all([get('/api/sharing/status'), get('/api/audit'), store.load()]);
    const colors = personColors();
    const base = s.tunnel || location.origin;
    root.innerHTML = `
      <header class="page-head"><div><h1>Settings & sharing</h1></div></header>

      <section class="card">
        <h2>Appearance</h2>
        <div class="theme-picker" role="group" aria-label="Theme">
          ${THEMES.map(([key, name, hint]) => `<button type="button" class="theme-opt" data-act="theme" data-theme="${key}" aria-pressed="${currentTheme() === key}">
            <span class="swatch ${key}"><i></i><i></i></span>${name}<small>${hint}</small></button>`).join('')}
        </div>
        ${currentTheme() === 'neon' ? `<label class="switch"><input type="checkbox" data-change="fx" ${document.documentElement.classList.contains('fx') ? 'checked' : ''}> Neon effects</label>
        <p class="small muted" style="margin-top:8px">Glow, ambient light and logo flicker.</p>` : ''}
        <p class="small muted" style="margin-top:8px">Saved in this browser. Share pages your team opens use their own system setting.</p>
      </section>

      <section class="card">
        <h2>Share over HTTPS with ngrok</h2>
        ${s.tunnel
          ? `<p class="text-good">✔ ngrok tunnel is live: <a href="${esc(s.tunnel)}" target="_blank" rel="noopener">${esc(s.tunnel)}</a> <button class="btn small" data-act="copy" data-text="${esc(s.tunnel)}">Copy</button></p>`
          : '<p class="text-warn">No ngrok tunnel detected.</p>'}
        <ol class="steps">
          <li>Install ngrok once: <code>brew install ngrok/ngrok/ngrok</code>, then <code>ngrok config add-authtoken &lt;token&gt;</code> (free account at ngrok.com).</li>
          <li>With the app running, open a second terminal in this project and run <code>npm run share</code>.</li>
          <li>Reload this page. Share links switch to the HTTPS URL automatically.</li>
          <li>Press <kbd>Ctrl</kbd>+<kbd>C</kbd> in that terminal to stop sharing.</li>
        </ol>
        <p class="small muted">Over the tunnel, everything requires your password except the individual <code>/s/…</code> share pages, which are unguessable links scoped to one person.
          Tip: a free static domain (<code>NGROK_DOMAIN=name.ngrok-free.app npm run share</code>) keeps links stable between sessions.</p>
      </section>

      <section class="card">
        <h2>Active share links</h2>
        ${s.links.length ? `<ul class="plain rows">${s.links.map((l) => `
          <li class="who-row ${colors.get(l.id) || ''}"><span><a href="#/people/${l.id}">${personTag(l.name)}</a> <span class="muted small mono">${esc(base)}/s/${esc(l.share_token.slice(0, 6))}…</span></span>
            <span class="row-actions"><button class="btn small" data-act="copy" data-text="${esc(base)}/s/${esc(l.share_token)}">Copy link</button>
            <button class="btn small danger ghost" data-act="revoke" data-id="${l.id}">Revoke</button></span></li>`).join('')}</ul>`
          : '<p class="muted">No share links. Create one from a person\'s Overview tab.</p>'}
      </section>

      <section class="card">
        <h2>Change password</h2>
        <form class="form-inline" data-submit="password">
          <label>Current<input type="password" name="current" autocomplete="current-password" required></label>
          <label>New (10+ chars)<input type="password" name="next" autocomplete="new-password" required minlength="10"></label>
          <button class="btn">Update password</button>
        </form>
        <p class="small muted">Changing the password signs out every other session. Forgot it? Run <code>npm run reset-password</code> on this computer.</p>
      </section>

      <section class="card">
        <h2>Backup & data</h2>
        <p>Everything is stored locally in <code>data/manager.db</code> (SQLite). Nothing leaves your machine unless you run ngrok.</p>
        <div class="row-actions">
          <a class="btn" href="/api/export" download>Download JSON export</a>
        </div>
        <p class="small muted">For a full database snapshot run <code>npm run backup</code> (writes to <code>backups/</code>). Check your company's policy on storing performance data outside HR systems.</p>
      </section>

      <details class="card">
        <summary><b>Audit log</b> <span class="muted small">(changes to people, ratings, promotion status, review cycles)</span></summary>
        ${audit.length ? `<div class="table-wrap"><table><thead><tr><th>When (UTC)</th><th>What</th><th>Action</th><th>Details</th></tr></thead><tbody>
          ${audit.map((a) => `<tr><td class="small">${esc(a.at)}</td><td>${esc(a.table_name)} #${a.row_id ?? ''}</td><td>${esc(a.action)}</td><td class="small mono">${esc((a.data || '').slice(0, 160))}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">No changes recorded yet.</p>'}
      </details>`;
  }

  bind(root, {
    fx: (cb) => {
      localStorage.setItem('mh-effects', cb.checked ? 'on' : 'off');
      document.documentElement.classList.toggle('fx', cb.checked);
    },
    theme: (b) => { applyTheme(b.dataset.theme); render(); },
    copy: (b) => copyText(b.dataset.text),
    revoke: async (b) => { await del(`/api/people/${b.dataset.id}/share`); toast('Link revoked'); render(); },
    password: async (form) => {
      await post('/api/auth/password', { current: form.elements.current.value, next: form.elements.next.value });
      form.reset();
      toast('Password updated');
    },
  });
  await render();
}
