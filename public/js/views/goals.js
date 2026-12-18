import { list, post, put, del, esc, bind, formModal, badge, progress, fmtDate, today, store, empty, LABELS, opts, currentQuarter, nl2br, toast, initials, personColors, personTag } from '../lib.js';

function goalFields(goals, { fixedPerson }) {
  const teamGoals = goals.filter((g) => !g.person_id);
  return [
    { name: 'title', label: 'Goal / objective', required: true, wide: true, placeholder: 'Reduce p95 API latency below 200ms' },
    { name: 'description', label: 'Key results / details', type: 'textarea', rows: 4, wide: true, placeholder: 'KR1: …\nKR2: …' },
    ...(fixedPerson === undefined ? [{ name: 'person_id', label: 'Owner', type: 'select', options: store.personOptions(true) }] : []),
    { name: 'parent_id', label: 'Supports team goal', type: 'select', options: [['', '—'], ...teamGoals.map((g) => [g.id, g.title])] },
    { name: 'kind', label: 'Type', type: 'select', options: opts(LABELS.goalKind) },
    { name: 'period', label: 'Period', placeholder: '2026-Q4' },
    { name: 'status', label: 'Status', type: 'select', options: opts(LABELS.goalStatus) },
    { name: 'progress', label: 'Progress %', type: 'number', min: 0, max: 100 },
    { name: 'due_date', label: 'Due date', type: 'date' },
    { name: 'shared', label: 'Visible on share page', type: 'checkbox' },
  ];
}

export function openGoalModal({ goal, goals, personId, onSaved }) {
  formModal({
    title: goal ? 'Edit goal' : 'New goal',
    fields: goalFields(goals, { fixedPerson: personId }),
    values: goal || { kind: 'delivery', status: 'on_track', progress: 0, period: currentQuarter(), shared: 1, person_id: personId ?? '' },
    onSubmit: async (data) => {
      if (personId !== undefined) data.person_id = personId;
      if (goal) await put(`/api/goals/${goal.id}`, data);
      else await post('/api/goals', data);
      onSaved();
    },
    onDelete: goal ? async () => { await del(`/api/goals/${goal.id}`); onSaved(); } : null,
  });
}

function openUpdateModal(goal, onSaved) {
  formModal({
    title: `Check-in: ${goal.title}`,
    personId: goal.person_id || null,
    wide: false,
    fields: [
      { name: 'progress', label: 'Progress %', type: 'number', min: 0, max: 100 },
      { name: 'status', label: 'Status', type: 'select', options: opts(LABELS.goalStatus) },
      { name: 'note', label: 'Update note', type: 'textarea', rows: 3, wide: true, placeholder: 'What moved? Any risks?' },
    ],
    values: { progress: goal.progress, status: goal.status },
    onSubmit: async (data) => {
      await post('/api/goal_updates', { goal_id: goal.id, date: today(), ...data });
      await put(`/api/goals/${goal.id}`, { progress: data.progress, status: data.status });
      toast('Check-in saved');
      onSaved();
    },
  });
}

function goalCard(g, ctx) {
  const parent = g.parent_id ? ctx.goals.find((x) => x.id === g.parent_id) : null;
  const children = ctx.goals.filter((x) => x.parent_id === g.id);
  const updates = ctx.updates.filter((u) => u.goal_id === g.id);
  const tone = g.status === 'done' ? 'good' : LABELS.goalTone[g.status] === 'bad' ? 'bad' : LABELS.goalTone[g.status] === 'warn' ? 'warn' : '';
  return `<article class="goal ${g.person_id ? `who-surface ${ctx.colors.get(g.person_id) || ''}` : ''}">
    <div class="goal-head">
      <div>
        <h3>${esc(g.title)}</h3>
        <div class="goal-meta">${badge(LABELS.goalStatus[g.status] || g.status, LABELS.goalTone[g.status])} ${badge(LABELS.goalKind[g.kind] || g.kind)}
          ${g.period ? badge(g.period) : ''} ${g.due_date ? `<span class="muted small">due ${fmtDate(g.due_date)}</span>` : ''}
          ${!g.shared ? '<span title="Hidden from share page">🔒</span>' : ''}</div>
      </div>
      <div class="row-actions">
        <button class="btn small" data-act="checkin" data-id="${g.id}">Check-in</button>
        <button class="btn small ghost" data-act="edit" data-id="${g.id}">Edit</button>
      </div>
    </div>
    <div class="goal-progress">${progress(g.progress, tone)}<b>${g.progress || 0}%</b></div>
    ${g.description ? `<div class="notes small">${nl2br(g.description)}</div>` : ''}
    ${parent ? `<div class="small muted">↳ Supports team goal: <b>${esc(parent.title)}</b></div>` : ''}
    ${children.length ? `<div class="small muted">Supported by: ${children.map((c) => `${c.person_id ? personTag(ctx.name(c.person_id), ctx.colors.get(c.person_id)) : 'Team'} (${c.progress || 0}%)`).join(', ')}</div>` : ''}
    ${updates.length ? `<details class="small"><summary>${updates.length} check-in${updates.length > 1 ? 's' : ''}</summary><ul class="plain">${updates.map((u) =>
      `<li><b>${fmtDate(u.date)}</b> · ${u.progress ?? '—'}% · ${esc(LABELS.goalStatus[u.status] || '')}${u.note ? ` · ${esc(u.note)}` : ''}</li>`).join('')}</ul></details>` : ''}
  </article>`;
}

async function loadCtx() {
  await store.load();
  const [goals, updates] = await Promise.all([list('goals'), list('goal_updates')]);
  return { goals, updates, colors: personColors(), name: (id) => (id ? (store.people.find((p) => p.id === id) || {}).name || '?' : 'Team') };
}

/** Goals for a single person (person tab). */
export async function goalsPanel(el, { personId }) {
  async function render() {
    const ctx = await loadCtx();
    const mine = ctx.goals.filter((g) => g.person_id === personId);
    const active = mine.filter((g) => !['done', 'dropped'].includes(g.status));
    const closed = mine.filter((g) => ['done', 'dropped'].includes(g.status));
    el._ctx = ctx;
    el.innerHTML = `
      <div class="toolbar"><div class="muted">${active.length} active · ${closed.length} completed/dropped</div>
        <button class="btn primary" data-act="add">+ New goal</button></div>
      ${active.length ? active.map((g) => goalCard(g, ctx)).join('') : `<div class="card">${empty('No active goals. Tip: pair a delivery goal with a development goal.')}</div>`}
      ${closed.length ? `<details class="card"><summary>Completed / dropped (${closed.length})</summary>${closed.map((g) => goalCard(g, ctx)).join('')}</details>` : ''}`;
  }
  bind(el, {
    add: () => openGoalModal({ goals: el._ctx.goals, personId, onSaved: render }),
    edit: (b) => openGoalModal({ goal: el._ctx.goals.find((g) => g.id === Number(b.dataset.id)), goals: el._ctx.goals, personId, onSaved: render }),
    checkin: (b) => openUpdateModal(el._ctx.goals.find((g) => g.id === Number(b.dataset.id)), render),
  });
  await render();
}

/** Team-wide goals page. */
export default async function page(root) {
  const state = { period: '' };

  async function render() {
    const ctx = await loadCtx();
    root._ctx = ctx;
    const periods = [...new Set(ctx.goals.map((g) => g.period).filter(Boolean))].sort().reverse();
    const inPeriod = (g) => !state.period || g.period === state.period;
    const teamGoals = ctx.goals.filter((g) => !g.person_id && inPeriod(g));
    const people = store.active();
    const all = ctx.goals.filter(inPeriod);
    const avg = all.length ? Math.round(all.reduce((s, g) => s + (g.progress || 0), 0) / all.length) : 0;

    root.innerHTML = `
      <header class="page-head">
        <div><h1>Goals</h1><p class="muted">${all.length} goals · average progress ${avg}%</p></div>
        <div class="actions">
          <select data-change="period"><option value="">All periods</option>${periods.map((p) => `<option ${p === state.period ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
          <button class="btn primary" data-act="add">+ New goal</button>
        </div>
      </header>
      <section class="card">
        <h2>Team goals</h2>
        ${teamGoals.length ? teamGoals.map((g) => goalCard(g, ctx)).join('') : empty('Set 2–4 team goals, then link individual goals to them.', '<button class="btn" data-act="addTeam">+ Team goal</button>')}
      </section>
      ${people.map((p) => {
        const gs = ctx.goals.filter((g) => g.person_id === p.id && inPeriod(g));
        return `<section class="card person-group ${ctx.colors.get(p.id)}">
          <h2><span class="avatar sm" aria-hidden="true">${esc(initials(p.name))}</span><a href="#/people/${p.id}/goals">${esc(p.name)}</a> <span class="muted small">${gs.length} goal${gs.length === 1 ? '' : 's'}</span></h2>
          ${gs.length ? gs.map((g) => goalCard(g, ctx)).join('') : '<p class="muted">No goals for this period.</p>'}
        </section>`;
      }).join('')}`;
  }

  bind(root, {
    period: (s) => { state.period = s.value; render(); },
    add: () => openGoalModal({ goals: root._ctx.goals, onSaved: render }),
    addTeam: () => openGoalModal({ goals: root._ctx.goals, personId: null, onSaved: render }),
    edit: (b) => {
      const goal = root._ctx.goals.find((g) => g.id === Number(b.dataset.id));
      openGoalModal({ goal, goals: root._ctx.goals, onSaved: render });
    },
    checkin: (b) => openUpdateModal(root._ctx.goals.find((g) => g.id === Number(b.dataset.id)), render),
  });
  await render();
}
