import { esc, store, bind, formModal, post, badge, duration, LABELS, empty, initials, peopleChanged, personColors } from '../lib.js';
import { personFields } from './person.js';

export default async function render(root) {
  await store.load();
  const showArchived = root.dataset.archived === '1';
  const people = store.people.filter((p) => showArchived || !p.archived);

  const colors = personColors();
  root.innerHTML = `
    <header class="page-head">
      <div><h1>Team</h1><p class="muted">${store.active().length} direct report${store.active().length === 1 ? '' : 's'}</p></div>
      <div class="actions">
        <label class="check small"><input type="checkbox" data-change="archived" ${showArchived ? 'checked' : ''}> Show archived</label>
        <button class="btn primary" data-act="add">+ Add person</button>
      </div>
    </header>
    ${people.length ? `<div class="people-grid">${people.map((p) => `
      <a class="card person-card who-surface ${colors.get(p.id)} ${p.archived ? 'archived' : ''}" href="#/people/${p.id}">
        <div class="person-card-head">
          <span class="avatar">${esc(initials(p.name))}</span>
          <div><h3>${esc(p.name)}</h3><div class="muted">${esc(p.title || '')}</div></div>
        </div>
        <dl class="mini">
          <dt>Level</dt><dd>${esc(store.levelLabel(p.level_id))}</dd>
          <dt>Tenure</dt><dd>${duration(p.start_date)}</dd>
          <dt>Time at level</dt><dd>${duration(p.level_start_date)}</dd>
          <dt>Promotion target</dt><dd>${p.target_level_id ? esc(store.levelLabel(p.target_level_id)) : '—'}</dd>
        </dl>
        <div>${badge(`Flight risk: ${LABELS.risk[p.flight_risk] || '—'}`, LABELS.riskTone[p.flight_risk])}
          ${p.archived ? badge('Archived') : ''}${p.share_token ? badge('Share link on', 'info') : ''}</div>
      </a>`).join('')}</div>`
      : `<div class="card">${empty('No one here yet. Add your direct reports to get started.', '<button class="btn primary" data-act="add">+ Add person</button>')}</div>`}`;

  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    bind(root, {
      add: () => formModal({
        title: 'Add team member',
        fields: personFields(),
        values: { one_on_one_cadence_days: 7, flight_risk: 'low' },
        onSubmit: async (data) => {
          const p = await post('/api/people', data);
          peopleChanged();
          location.hash = `#/people/${p.id}`;
        },
      }),
      archived: (el) => { root.dataset.archived = el.checked ? '1' : ''; render(root); },
    });
  }
}
