// Shared helpers: API client, formatting, and small UI building blocks.
import { assignPersonColors } from './person-colors.mjs';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// ---------- API ----------
export async function api(method, url, body) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (res.status === 401 && url.startsWith('/api/') && !url.startsWith('/api/auth') && !url.startsWith('/api/share')) {
    location.hash = '#/login';
    throw new Error('Please sign in');
  }
  if (!res.ok) throw new Error((data && data.error) || res.statusText);
  return data;
}
export const get = (url) => api('GET', url);
export const post = (url, body = {}) => api('POST', url, body);
export const put = (url, body) => api('PUT', url, body);
export const del = (url) => api('DELETE', url);
export const list = (table, filters = {}) => get(`/api/${table}?${new URLSearchParams(filters)}`);

// ---------- Dates ----------
const z = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const toUTC = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const addDays = (s, n) => new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10);
export function fmtDate(s, long = false) {
  if (!s) return '—';
  const d = new Date(toUTC(s));
  return d.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', ...(long ? { weekday: 'long', month: 'long' } : {}) });
}
export function relDays(s) {
  if (!s) return '—';
  const n = daysBetween(today(), s);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n}d` : `${-n}d ago`;
}
export function duration(from) {
  if (!from) return '—';
  const days = daysBetween(from, today());
  if (days < 0) return 'not started';
  const months = Math.floor(days / 30.44);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y && !m) return `${days}d`;
  return [y ? `${y}y` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
}
export const currentQuarter = () => { const d = new Date(); return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`; };

// ---------- Labels ----------
export const LABELS = {
  goalStatus: { on_track: 'On track', at_risk: 'At risk', off_track: 'Off track', done: 'Done', dropped: 'Dropped' },
  goalTone: { on_track: 'good', at_risk: 'warn', off_track: 'bad', done: 'info', dropped: 'muted' },
  goalKind: { delivery: 'Delivery', development: 'Development' },
  feedbackKind: { win: 'Win', praise: 'Praise (from me)', constructive: 'Constructive', peer: 'Peer feedback', stakeholder: 'Stakeholder feedback' },
  feedbackTone: { win: 'good', praise: 'good', constructive: 'warn', peer: 'info', stakeholder: 'info' },
  risk: { low: 'Low', medium: 'Medium', high: 'High' },
  riskTone: { low: 'good', medium: 'warn', high: 'bad' },
  promo: { not_started: 'Not started', developing: 'Developing', demonstrating: 'Demonstrating' },
  workStatus: { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' },
  priority: { high: 'High', medium: 'Medium', low: 'Low' },
  priorityTone: { high: 'bad', medium: 'warn', low: 'muted' },
  stage: {
    not_started: 'Not started', self_review: 'Self-review', peer_feedback: 'Peer feedback',
    manager_draft: 'Manager draft', calibrated: 'Calibrated', delivered: 'Delivered',
  },
};
export const opts = (obj) => Object.entries(obj);

/** Standard competencies rated 1–5 on each profile (Working style card). */
export const COMPETENCIES = [
  ['communication', 'Communication', 'Clear written and verbal updates; adapts to the audience'],
  ['delivery', 'Delivery & execution', 'Ships what they commit to, on time and predictably'],
  ['technical', 'Technical skills', 'Depth in the stack; sound design and code'],
  ['problem_solving', 'Problem solving', 'Breaks down ambiguous problems; finds root causes'],
  ['quality', 'Quality & craft', 'Testing, reliability, attention to detail'],
  ['ownership', 'Ownership', 'Takes responsibility end-to-end; follows through'],
  ['collaboration', 'Collaboration', 'Works well with peers and other teams; gives and takes help'],
  ['initiative', 'Initiative', 'Proactively spots and acts on problems and opportunities'],
  ['adaptability', 'Adaptability', 'Handles change, ambiguity and feedback well'],
  ['mentoring', 'Mentoring & leadership', 'Grows others; leads discussions and decisions'],
];
export const SCALE = { 1: 'Needs development', 2: 'Developing', 3: 'Solid', 4: 'Strong', 5: 'Exceptional' };
export function parseCompetencies(raw) {
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
export const MOODS = { 1: '😣', 2: '🙁', 3: '😐', 4: '🙂', 5: '😄' };

// ---------- UI snippets ----------
export const badge = (text, tone = 'muted') => `<span class="badge ${tone}">${esc(text)}</span>`;
export function progress(pct, tone = '') {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return `<div class="progress ${tone}" title="${v}%"><span style="width:${v}%"></span></div>`;
}
export const empty = (msg, actionHtml = '') => `<div class="empty"><p>${esc(msg)}</p>${actionHtml}</div>`;
export const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
export const initials = (name) => String(name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const peopleChanged = () => window.dispatchEvent(new Event('people-changed'));
export const personName = (people, id) => (people.find((p) => p.id === Number(id)) || {}).name || 'Team';

/** Delegated event handling: data-act="name" for clicks, data-change="name" for change events. */
export function bind(root, handlers) {
  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t || !root.contains(t)) return;
    const fn = handlers[t.dataset.act];
    if (!fn) return;
    ev.preventDefault();
    Promise.resolve(fn(t, ev)).catch((e) => toast(e.message, 'bad'));
  });
  root.addEventListener('change', (ev) => {
    const t = ev.target.closest('[data-change]');
    if (!t || !root.contains(t)) return;
    const fn = handlers[t.dataset.change];
    if (fn) Promise.resolve(fn(t, ev)).catch((e) => toast(e.message, 'bad'));
  });
  root.addEventListener('submit', (ev) => {
    const t = ev.target.closest('form[data-submit]');
    if (!t) return;
    ev.preventDefault();
    const fn = handlers[t.dataset.submit];
    if (fn) Promise.resolve(fn(t, ev)).catch((e) => toast(e.message, 'bad'));
  });
}

export function toast(msg, tone = 'good') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.classList.add('hide'), 2600);
  setTimeout(() => el.remove(), 3000);
}

export function confirmDialog(message, personId) {
  return new Promise((resolve) => {
    const m = modal({
      title: 'Are you sure?',
      personId,
      body: `<p>${esc(message)}</p>`,
      actions: `<button class="btn ghost" data-act="cancel">Cancel</button><button class="btn danger" data-act="ok">Delete</button>`,
      onClose: () => resolve(false),
    });
    bind(m.el, { cancel: () => m.close(), ok: () => { resolve(true); m.close(true); } });
  });
}

const personInUrl = () => location.hash.match(/^#\/people\/(\d+)/)?.[1];

/** personId: whose color the dialog takes; defaults to the profile being viewed, null for nobody. */
export function modal({ title, body, actions = '', wide = false, onClose, personId = personInUrl() }) {
  const root = document.getElementById('modal-root');
  const el = document.createElement('div');
  el.className = 'modal-backdrop';
  el.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''} ${personClass(personId)}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></header>
      <div class="modal-body">${body}</div>
      ${actions ? `<footer>${actions}</footer>` : ''}
    </div>`;
  let closed = false;
  const close = (silent) => {
    if (closed) return;
    closed = true;
    el.remove();
    document.removeEventListener('keydown', onKey);
    if (!silent && onClose) onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
  el.querySelector('[data-close]').addEventListener('click', () => close());
  root.appendChild(el);
  const first = el.querySelector('input:not([type=hidden]), textarea, select');
  if (first) first.focus();
  return { el, close };
}

function fieldHtml(f, value) {
  const id = `f_${f.name}`;
  const v = value ?? f.default ?? '';
  let input;
  switch (f.type) {
    case 'textarea':
      input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
      break;
    case 'select':
      input = `<select id="${id}" name="${f.name}">${f.options.map(([ov, ol]) =>
        `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select>`;
      break;
    case 'checkbox':
      return `<div class="field ${f.wide ? 'wide' : ''}"><label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${Number(v) ? 'checked' : ''}> ${esc(f.label)}</label>${f.help ? `<small>${esc(f.help)}</small>` : ''}</div>`;
    case 'heading':
      return `<h3 class="field-heading wide">${esc(f.label)}</h3>`;
    default:
      input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''}>`;
  }
  return `<div class="field ${f.wide ? 'wide' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.help ? `<small>${esc(f.help)}</small>` : ''}</div>`;
}

/**
 * Generic form dialog. fields: [{name,label,type,options,required,wide,help,default}]
 * onSubmit(data) may be async; throwing shows the error in the dialog.
 */
export function formModal({ title, fields, values = {}, intro = '', submitLabel = 'Save', onSubmit, onDelete, onMount, wide = true,
  personId = 'person_id' in values ? values.person_id || null : undefined }) {
  let who = personId;
  const m = modal({
    title,
    wide,
    personId,
    body: `${intro}<form class="form-grid" novalidate>${fields.map((f) => fieldHtml(f, values[f.name])).join('')}</form><p class="form-error" hidden></p>`,
    actions: `${onDelete ? '<button class="btn danger ghost left" data-act="delete">Delete</button>' : ''}
      <button class="btn ghost" data-act="cancel">Cancel</button>
      <button class="btn primary" data-act="save">${esc(submitLabel)}</button>`,
  });
  const form = m.el.querySelector('form');
  const errEl = m.el.querySelector('.form-error');
  const picker = form.querySelector('select[name=person_id]');
  if (picker) {
    const paint = () => {
      who = picker.value || null;
      const cls = personClass(who).split(' ').filter(Boolean);
      for (const el of [m.el.querySelector('.modal'), picker]) {
        el.classList.remove(...[...el.classList].filter((c) => c.startsWith('who')));
        el.classList.add(...cls, ...(el === picker && cls.length ? ['who-select'] : []));
      }
    };
    picker.addEventListener('change', paint);
    paint();
  }
  const collect = () => {
    const data = {};
    for (const f of fields) {
      if (f.type === 'heading') continue;
      const el = form.elements[f.name];
      if (!el) continue;
      if (f.type === 'checkbox') data[f.name] = el.checked ? 1 : 0;
      else if (f.type === 'number') data[f.name] = el.value === '' ? null : Number(el.value);
      else data[f.name] = el.value.trim();
    }
    return data;
  };
  const save = async () => {
    const data = collect();
    const missing = fields.find((f) => f.required && !data[f.name] && data[f.name] !== 0);
    if (missing) { errEl.textContent = `${missing.label} is required`; errEl.hidden = false; return; }
    try {
      await onSubmit(data, m);
      m.close(true);
    } catch (e) {
      errEl.textContent = e.message;
      errEl.hidden = false;
    }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); });
  bind(m.el, {
    cancel: () => m.close(),
    save,
    delete: async () => {
      if (await confirmDialog('This cannot be undone.', who)) { await onDelete(); m.close(true); }
    },
  });
  if (onMount) onMount(m.el, form);
  return m;
}

export function download(filename, text, type = 'text/markdown') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
  catch { toast('Copy failed: select and copy manually', 'warn'); }
}

/** Small shared cache of people + levels, refreshed on demand. */
export const store = {
  people: [],
  levels: [],
  async load() {
    [this.people, this.levels] = await Promise.all([list('people'), list('levels')]);
    return this;
  },
  active() { return this.people.filter((p) => !p.archived); },
  level(id) { return this.levels.find((l) => l.id === Number(id)); },
  levelLabel(id) { const l = this.level(id); return l ? `${l.name}${l.title ? ' · ' + l.title : ''}` : '—'; },
  personOptions(withTeam = false) {
    const o = this.active().map((p) => [p.id, p.name]);
    return withTeam ? [['', 'Whole team'], ...o] : o;
  },
  levelOptions(blank = 'None') { return [['', blank], ...this.levels.map((l) => [l.id, `${l.name}${l.title ? ' · ' + l.title : ''}`])]; },
};

/** Person id -> color classes, for every view (load the store first). */
export const personColors = () => assignPersonColors(store.people);
export const personClass = (id) => (id ? personColors().get(Number(id)) || '' : '');

/** Avatar + name in the person's color: use it wherever a person is named inline. */
export const personTag = (name, cls = '') =>
  `<span class="who-tag ${cls}"><span class="avatar xs" aria-hidden="true">${esc(initials(name))}</span><span>${esc(name)}</span></span>`;
