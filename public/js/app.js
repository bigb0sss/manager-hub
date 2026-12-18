import { get, post, esc, store, toast, bind, initials, personColors } from './lib.js';
import dashboard from './views/dashboard.js';
import team from './views/team.js';
import person from './views/person.js';
import oneOnOnes from './views/oneonones.js';
import goals from './views/goals.js';
import feedback from './views/feedback.js';
import reviews from './views/reviews.js';
import promotions from './views/promotions.js';
import work from './views/work.js';
import levels from './views/levels.js';
import settings from './views/settings.js';

// Line icons (inherit colour from the link)
const icon = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  goal: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  board: '<rect x="3.5" y="4" width="17" height="16" rx="1.5"/><path d="M9.5 4v16M15 4v16"/>',
  ladder: '<path d="M7 3v18M17 3v18M7 7.5h10M7 12h10M7 16.5h10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
};
// Sidebar sections: [title | null, [[href, label, icon], ...]]
const NAV = [
  [null, [
    ['#/', 'Dashboard', icon(I.dash)],
  ]],
  ['People', [
    ['#/team', 'Team', icon(I.team)],
    ['#/one-on-ones', '1:1s', icon(I.chat)],
    ['#/feedback', 'Wins & feedback', icon(I.star)],
  ]],
  ['Growth & performance', [
    ['#/goals', 'Goals', icon(I.goal)],
    ['#/reviews', 'Reviews (9-box)', icon(I.grid)],
    ['#/promotions', 'Promotions', icon(I.trend)],
    ['#/levels', 'Level framework', icon(I.ladder)],
  ]],
  ['Delivery', [
    ['#/work', 'Work tracker', icon(I.board)],
  ]],
];
const navLink = ([href, label, ic]) => `<a href="${href}" data-nav="${href}"><span class="ico">${ic}</span>${esc(label)}</a>`;

const ROUTES = [
  [/^\/?$/, dashboard],
  [/^\/team$/, team],
  [/^\/people\/(\d+)(?:\/([\w-]+))?$/, person],
  [/^\/one-on-ones$/, oneOnOnes],
  [/^\/goals$/, goals],
  [/^\/feedback$/, feedback],
  [/^\/reviews$/, reviews],
  [/^\/promotions$/, promotions],
  [/^\/work$/, work],
  [/^\/levels$/, levels],
  [/^\/settings$/, settings],
];

let authed = false;

function renderShell() {
  document.getElementById('app').innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#/"><span class="logo">M</span> Manager Hub</a>
      <nav aria-label="Main">${NAV.map(([title, links]) => `<div class="side-section">
        ${title ? `<div class="side-title">${esc(title)}</div>` : ''}${links.map(navLink).join('')}</div>`).join('')}</nav>
      <div class="side-team side-section">
        <div class="side-title">My team</div>
        <div id="side-people"></div>
      </div>
      <div class="side-foot">
        ${navLink(['#/settings', 'Settings & sharing', icon(I.gear)])}
        <button class="btn ghost small signout" data-act="logout">Sign out</button>
      </div>
    </aside>
    <main id="main"></main>`;
  bind(document.querySelector('.sidebar'), {
    logout: async () => { await post('/api/auth/logout'); authed = false; location.hash = '#/login'; },
  });
}

async function refreshSidebar() {
  await store.load();
  const el = document.getElementById('side-people');
  if (!el) return;
  const people = store.active();
  const colors = personColors();
  el.innerHTML = people.length
    ? people.map((p) => `<a class="${colors.get(p.id)}" href="#/people/${p.id}" data-nav="#/people/${p.id}"><span class="avatar sm">${esc(initials(p.name))}</span>${esc(p.name)}</a>`).join('')
    : '<a href="#/team" class="muted">+ Add your team</a>';
  highlightNav();
}


function highlightNav() {
  const path = (location.hash || '#/').split('?')[0];
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const href = a.dataset.nav;
    const active = href === '#/' ? path === '#/' || path === '' : path === href || path.startsWith(href + '/');
    a.classList.toggle('active', active);
  });
}

function renderLogin(status) {
  const setup = !status.setup;
  document.getElementById('app').innerHTML = `
    <div class="login">
      <form class="card login-card" data-submit="go">
        <div class="brand big"><span class="logo">M</span> Manager Hub</div>
        <h1>${setup ? 'Create your password' : 'Welcome back'}</h1>
        <p class="muted">${setup
          ? 'This protects your team data, especially if you share the app over the internet with ngrok. Use at least 10 characters.'
          : 'Sign in to continue.'}</p>
        ${setup && !status.local ? '<p class="form-error">Initial setup has to be done on this computer at http://localhost.</p>' : ''}
        <label>Password<input type="password" name="password" autocomplete="${setup ? 'new-password' : 'current-password'}" required autofocus></label>
        ${setup ? '<label>Confirm password<input type="password" name="confirm" autocomplete="new-password" required></label>' : ''}
        <p class="form-error" hidden></p>
        <button class="btn primary block" type="submit">${setup ? 'Create password' : 'Sign in'}</button>
      </form>
    </div>`;
  const form = document.querySelector('.login-card');
  const err = form.querySelector('.form-error[hidden]');
  bind(form.parentElement, {
    go: async () => {
      const pw = form.elements.password.value;
      try {
        if (setup) {
          if (pw !== form.elements.confirm.value) throw new Error('Passwords do not match');
          await post('/api/auth/setup', { password: pw });
        } else {
          await post('/api/auth/login', { password: pw });
        }
        authed = true;
        location.hash = '#/';
        route();
      } catch (e) {
        err.textContent = e.message;
        err.hidden = false;
      }
    },
  });
}

async function route() {
  const [path, query] = (location.hash.replace(/^#/, '') || '/').split('?');
  if (path === '/login') authed = false;
  if (!authed) {
    const status = await get('/api/auth/status');
    authed = status.authed;
    if (!authed) return renderLogin(status);
  }
  if (path === '/login') { location.hash = '#/'; return; }
  if (!document.getElementById('main')) {
    renderShell();
    await refreshSidebar().catch(() => {});
  }
  highlightNav();
  const main = document.getElementById('main');
  const root = document.createElement('div');
  root.className = 'view';
  main.replaceChildren(root);
  main.scrollTop = 0;
  const params = new URLSearchParams(query || '');
  for (const [re, view] of ROUTES) {
    const m = path.match(re);
    if (m) {
      try {
        await view(root, { args: m.slice(1), params });
      } catch (e) {
        if (e.message === 'Please sign in') { authed = false; return route(); }
        root.innerHTML = `<div class="card error">Something went wrong: ${esc(e.message)}</div>`;
        console.error(e);
      }
      return;
    }
  }
  root.innerHTML = '<div class="card">Page not found. <a href="#/">Go to dashboard</a></div>';
}

window.addEventListener('people-changed', () => { refreshSidebar().catch(() => {}); });
window.addEventListener('hashchange', () => { route().catch((e) => toast(e.message, 'bad')); });
route().catch((e) => toast(e.message, 'bad'));
