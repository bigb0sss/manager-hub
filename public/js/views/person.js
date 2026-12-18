import { get, put, post, del, esc, store, bind, formModal, badge, duration, fmtDate, nl2br, LABELS, opts, copyText, toast, confirmDialog, initials, peopleChanged, personClass, COMPETENCIES, SCALE, parseCompetencies, relDays, today } from '../lib.js';
import { oneOnOnePanel } from './oneonones.js';
import { goalsPanel } from './goals.js';
import { feedbackPanel } from './feedback.js';
import { promoPanel } from './promotions.js';
import { reviewHistoryPanel } from './reviews.js';
import { workPanel } from './work.js';
import { certificatesPanel } from './certificates.js';

export function personFields() {
  return [
    { type: 'heading', label: 'Basics' },
    { name: 'name', label: 'Name', required: true },
    { name: 'title', label: 'Job title', placeholder: 'Software Engineer' },
    { name: 'level_id', label: 'Current level', type: 'select', options: store.levelOptions('Not set') },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'start_date', label: 'Start date (company)', type: 'date' },
    { name: 'level_start_date', label: 'In current level since', type: 'date' },
    { name: 'location', label: 'Location' },
    { name: 'timezone', label: 'Time zone', placeholder: 'America/Los_Angeles' },
    { name: 'birthday', label: 'Birthday', type: 'date', help: 'Only month/day are used for reminders' },
    { name: 'one_on_one_cadence_days', label: '1:1 cadence', type: 'select', options: [[7, 'Weekly'], [14, 'Every 2 weeks'], [21, 'Every 3 weeks'], [30, 'Monthly']] },
    { type: 'heading', label: 'Working style' },
    { name: 'feedback_pref', label: 'How they like feedback', type: 'textarea', rows: 2, placeholder: 'Private, written first then discuss…' },
    { name: 'comm_pref', label: 'Communication & working preferences', type: 'textarea', rows: 2, placeholder: 'Async-first, focus time in mornings…' },
    { type: 'heading', label: 'Career' },
    { name: 'aspirations', label: 'Career aspirations', type: 'textarea', rows: 2, placeholder: 'IC track → Senior in 2027; curious about tech lead' },
    { name: 'interests', label: 'Interests / what energizes them', type: 'textarea', rows: 2 },
    { name: 'skills', label: 'Strengths & skills to build', type: 'textarea', rows: 3, placeholder: 'Strong: backend, debugging\nGrowing: system design, stakeholder comms' },
    { type: 'heading', label: 'Personal & retention' },
    { name: 'personal_notes', label: 'Personal context (only what they chose to share)', type: 'textarea', rows: 2, wide: true },
    { name: 'flight_risk', label: 'Flight risk (private)', type: 'select', options: opts(LABELS.risk) },
    { name: 'flight_risk_reason', label: 'Why / retention plan (private)', type: 'textarea', rows: 2 },
  ];
}

const TABS = [
  ['overview', 'Overview'],
  ['one-on-ones', '1:1s'],
  ['goals', 'Goals'],
  ['feedback', 'Wins & feedback'],
  ['promotion', 'Promotion'],
  ['reviews', 'Reviews'],
  ['work', 'Work'],
  ['certificates', 'Certificates'],
];

const dl = (pairs) => `<dl class="details">${pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`).join('')}</dl>`;

export default async function render(root, { args }) {
  const id = Number(args[0]);
  const tab = args[1] || 'overview';
  await store.load();
  const p = await get(`/api/people/${id}`);

  root.className = `view person-scope ${personClass(id)}`;
  root.innerHTML = `
    <header class="page-head person-head who-surface">
      <div class="person-title">
        <span class="avatar lg">${esc(initials(p.name))}</span>
        <div>
          <h1>${esc(p.name)} ${p.archived ? badge('Archived') : ''}</h1>
          <p class="muted">${esc(p.title || '')}${p.level_id ? ` · ${esc(store.levelLabel(p.level_id))}` : ''} · ${duration(p.start_date)} tenure · ${duration(p.level_start_date)} at level</p>
        </div>
      </div>
      <div class="actions">
        ${badge(`Flight risk: ${LABELS.risk[p.flight_risk] || '—'}`, LABELS.riskTone[p.flight_risk])}
        <button class="btn" data-act="edit">Edit profile</button>
      </div>
    </header>
    <nav class="tabs">${TABS.map(([k, label]) => `<a href="#/people/${id}/${k}" class="${k === tab ? 'active' : ''}">${label}</a>`).join('')}</nav>
    <div class="tab-body"></div>`;

  bind(root.querySelector('.person-head'), {
    edit: () => formModal({
      title: `Edit ${p.name}`,
      fields: personFields(),
      values: p,
      onSubmit: async (data) => { await put(`/api/people/${id}`, data); peopleChanged(); render(root, { args }); toast('Saved'); },
    }),
  });

  const body = root.querySelector('.tab-body');
  switch (tab) {
    case 'one-on-ones': return oneOnOnePanel(body, id);
    case 'goals': return goalsPanel(body, { personId: id });
    case 'feedback': return feedbackPanel(body, id);
    case 'promotion': return promoPanel(body, id);
    case 'reviews': return reviewHistoryPanel(body, id);
    case 'work': return workPanel(body, id);
    case 'certificates': return certificatesPanel(body, id);
    default: return overview(body, p, () => render(root, { args }));
  }
}

export function competencyHtml(p) {
  const comps = parseCompetencies(p.competencies);
  const rated = Object.values(comps).filter(Boolean);
  const avg = rated.length ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : null;
  return `<div class="competencies">
    ${COMPETENCIES.map(([key, label, hint]) => {
      const v = comps[key] || 0;
      return `<div class="comp-row">
        <span class="comp-label" title="${esc(hint)}">${esc(label)}</span>
        <span class="dots" role="group" aria-label="${esc(label)}: ${v ? `${v} of 5` : 'not rated'}">${[1, 2, 3, 4, 5].map((n) =>
          `<button class="dot ${n <= v ? `on l${v}` : ''}" data-act="rate" data-key="${key}" data-value="${n}" title="${n}: ${SCALE[n]}" aria-label="${n}: ${SCALE[n]}"></button>`).join('')}</span>
        <span class="comp-value">${v ? esc(SCALE[v]) : '<span class="muted">Not rated</span>'}</span>
      </div>`;
    }).join('')}
    <p class="small muted comp-foot">${rated.length ? `${rated.length}/${COMPETENCIES.length} rated · average <b>${avg}</b>${p.competencies_updated_at ? ` · updated ${relDays(p.competencies_updated_at)}` : ''}` : 'Click the dots to rate. Click a rating again to clear it.'}</p>
  </div>`;
}

async function overview(el, p, rerender) {
  const sharing = await get('/api/sharing/status').catch(() => ({ tunnel: null }));
  const base = sharing.tunnel || location.origin;
  const shareUrl = p.share_token ? `${base}/s/${p.share_token}` : '';

  el.innerHTML = `
    <div class="grid-2">
      <section class="card">
        <h2>Profile</h2>
        ${dl([
          ['Email', p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''],
          ['Location', esc(p.location)],
          ['Time zone', esc(p.timezone)],
          ['Started', p.start_date ? `${fmtDate(p.start_date)} (${duration(p.start_date)})` : ''],
          ['At level since', p.level_start_date ? `${fmtDate(p.level_start_date)} (${duration(p.level_start_date)})` : ''],
          ['Birthday', p.birthday ? new Date(p.birthday + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : ''],
          ['1:1 cadence', `Every ${p.one_on_one_cadence_days || 7} days`],
        ])}
      </section>
      <section class="card">
        <h2>Career</h2>
        ${dl([
          ['Aspirations', nl2br(p.aspirations)],
          ['Interests', nl2br(p.interests)],
          ['Strengths & skills', nl2br(p.skills)],
          ['Promotion target', p.target_level_id ? `${esc(store.levelLabel(p.target_level_id))} <a href="#/people/${p.id}/promotion">open checklist →</a>` : `<a href="#/people/${p.id}/promotion">Set a target</a>`],
        ])}
      </section>
      <section class="card">
        <h2>Working style <span class="lock" title="Never shown on the share page">🔒 private</span></h2>
        ${competencyHtml(p)}
        <div class="subsection">
          ${dl([['Feedback preference', nl2br(p.feedback_pref)], ['Communication preferences', nl2br(p.comm_pref)], ['Personal context', nl2br(p.personal_notes)]])}
        </div>
      </section>
      <section class="card private">
        <h2>Retention <span class="lock" title="Never shown on the share page">🔒 private</span></h2>
        ${dl([['Flight risk', badge(LABELS.risk[p.flight_risk] || '—', LABELS.riskTone[p.flight_risk])], ['Notes / plan', nl2br(p.flight_risk_reason)]])}
      </section>
    </div>

    <section class="card">
      <h2>Share page for ${esc(p.name)}</h2>
      <p class="muted">A read-only page for your report with their open 1:1 agenda (they can add topics), shared 1:1 notes, action items (they can tick off theirs) and shared goals.
      Private notes, flight risk, 9-box ratings and your wins log are <b>never</b> included.</p>
      ${p.share_token ? `
        <div class="share-row">
          <input class="mono" readonly value="${esc(shareUrl)}">
          <button class="btn" data-act="copy">Copy</button>
          <a class="btn ghost" href="/s/${esc(p.share_token)}" target="_blank" rel="noopener">Preview</a>
        </div>
        ${sharing.tunnel ? `<p class="small text-good">✔ ngrok tunnel detected. This link works over HTTPS while <code>npm run share</code> is running.</p>`
          : `<p class="small text-warn">No ngrok tunnel detected, so this link only works on this computer. Run <code>npm run share</code> and reload to get a public HTTPS link.</p>`}
        <label class="check"><input type="checkbox" data-change="sharePromo" ${p.share_promo ? 'checked' : ''}> Include promotion checklist status (criteria and status only, not your evidence notes)</label>
        <div class="row-actions"><button class="btn ghost" data-act="rotate">Generate new link</button><button class="btn danger ghost" data-act="revoke">Revoke link</button></div>`
      : '<button class="btn primary" data-act="create">Create share link</button>'}
    </section>

    <section class="card danger-zone">
      <h2>Manage</h2>
      <div class="row-actions">
        <button class="btn ghost" data-act="archive">${p.archived ? 'Unarchive' : 'Archive (moved off team)'}</button>
        <button class="btn danger ghost" data-act="remove">Delete permanently</button>
      </div>
    </section>`;

  bind(el, {
    rate: async (b) => {
      const comps = parseCompetencies(p.competencies);
      const key = b.dataset.key;
      const value = Number(b.dataset.value);
      if (comps[key] === value) delete comps[key]; // click the current rating again to clear it
      else comps[key] = value;
      p.competencies = JSON.stringify(comps);
      p.competencies_updated_at = today();
      await put(`/api/people/${p.id}`, { competencies: p.competencies, competencies_updated_at: p.competencies_updated_at });
      el.querySelector('.competencies').outerHTML = competencyHtml(p);
    },
    copy: () => copyText(shareUrl),
    create: async () => { await post(`/api/people/${p.id}/share`); rerender(); },
    rotate: async () => { await post(`/api/people/${p.id}/share`); toast('New link generated: the old one no longer works'); rerender(); },
    revoke: async () => { await del(`/api/people/${p.id}/share`); toast('Link revoked'); rerender(); },
    sharePromo: async (cb) => { await put(`/api/people/${p.id}`, { share_promo: cb.checked ? 1 : 0 }); toast('Saved'); },
    archive: async () => { await put(`/api/people/${p.id}`, { archived: p.archived ? 0 : 1 }); peopleChanged(); rerender(); },
    remove: async () => {
      if (!(await confirmDialog(`Delete ${p.name} and ALL their 1:1s, goals, feedback, ratings and promotion data?`))) return;
      await del(`/api/people/${p.id}`);
      peopleChanged();
      location.hash = '#/team';
    },
  });
}
