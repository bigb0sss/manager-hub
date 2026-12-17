import { list, post, put, del, esc, bind, formModal, badge, relDays, store, empty, LABELS, opts, today, daysBetween, progress, initials } from '../lib.js';

const CAPACITY = 10; // effort points per person treated as "full"

function openWorkModal({ item, personId, onSaved }) {
  formModal({
    title: item ? 'Edit work item' : 'New work item',
    fields: [
      { name: 'title', label: 'Title', required: true, wide: true },
      ...(personId ? [] : [{ name: 'person_id', label: 'Assignee', type: 'select', options: [['', 'Unassigned'], ...store.personOptions()] }]),
      { name: 'status', label: 'Status', type: 'select', options: opts(LABELS.workStatus) },
      { name: 'priority', label: 'Priority', type: 'select', options: opts(LABELS.priority) },
      { name: 'effort', label: 'Effort (points)', type: 'number', min: 0, help: `Capacity view treats ${CAPACITY} points as a full plate` },
      { name: 'due_date', label: 'Due date', type: 'date' },
      { name: 'link', label: 'Link (Jira, GitHub, doc…)', type: 'url', wide: true },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 3, wide: true },
      { name: 'promo_relevant', label: '⭐ Promotion-relevant (shows in the promo packet)', type: 'checkbox', wide: true },
    ],
    values: item || { status: 'todo', priority: 'medium', effort: 1, person_id: personId || '' },
    onSubmit: async (data) => {
      if (personId) data.person_id = personId;
      if (item) await put(`/api/work_items/${item.id}`, data);
      else await post('/api/work_items', data);
      onSaved();
    },
    onDelete: item ? async () => { await del(`/api/work_items/${item.id}`); onSaved(); } : null,
  });
}

function card(w, showPerson) {
  const overdue = w.status !== 'done' && w.due_date && daysBetween(today(), w.due_date) < 0;
  const person = store.people.find((p) => p.id === w.person_id);
  return `<div class="work-card ${w.status}" draggable="true" data-wid="${w.id}" data-act="edit" data-id="${w.id}">
    <div class="work-title">${w.promo_relevant ? '⭐ ' : ''}${esc(w.title)}</div>
    <div class="work-meta">
      ${showPerson ? (person ? `<span class="avatar xs" title="${esc(person.name)}">${esc(initials(person.name))}</span>` : '<span class="muted small">Unassigned</span>') : ''}
      ${badge(LABELS.priority[w.priority] || w.priority, LABELS.priorityTone[w.priority])}
      ${w.effort ? `<span class="muted small">${w.effort}pt</span>` : ''}
      ${w.due_date ? badge(relDays(w.due_date), overdue ? 'bad' : 'muted') : ''}
      ${w.link ? `<a href="${esc(w.link)}" target="_blank" rel="noopener noreferrer" class="small" data-stop>link↗</a>` : ''}
    </div>
  </div>`;
}

function board(items, showPerson) {
  return `<div class="board">${opts(LABELS.workStatus).map(([k, label]) => {
    const col = items.filter((w) => w.status === k);
    return `<div class="column" data-col="${k}"><h3>${label} <span class="muted">${col.length}</span></h3>${col.map((w) => card(w, showPerson)).join('')}</div>`;
  }).join('')}</div>`;
}

function enableDrag(root, getItems, render) {
  let dragId = null;
  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest('[data-wid]');
    if (!c) return;
    dragId = Number(c.dataset.wid);
    e.dataTransfer.setData('text/plain', String(dragId));
  });
  root.addEventListener('dragover', (e) => { if (dragId != null && e.target.closest('[data-col]')) e.preventDefault(); });
  root.addEventListener('drop', async (e) => {
    const col = e.target.closest('[data-col]');
    if (!col || dragId == null) return;
    e.preventDefault();
    const id = dragId;
    dragId = null;
    if (getItems().find((w) => w.id === id)?.status !== col.dataset.col) {
      await put(`/api/work_items/${id}`, { status: col.dataset.col });
      render();
    }
  });
  // Let real links inside cards work without opening the editor
  root.addEventListener('click', (e) => { if (e.target.closest('[data-stop]')) e.stopPropagation(); }, true);
}

export async function workPanel(el, personId) {
  let items = [];
  async function render() {
    await store.load();
    items = await list('work_items', { person_id: personId });
    const load = items.filter((w) => w.status !== 'done').reduce((s, w) => s + (w.effort || 0), 0);
    el.innerHTML = `
      <div class="toolbar"><div>Current load: <b>${load}</b> / ${CAPACITY} pts ${progress((load / CAPACITY) * 100, load > CAPACITY ? 'bad' : load > CAPACITY * 0.8 ? 'warn' : 'good')}</div>
        <button class="btn primary" data-act="add">+ Work item</button></div>
      ${items.length ? board(items, false) : `<div class="card">${empty('No work tracked. Add their current projects. Mark promo-relevant ones with ⭐.')}</div>`}`;
  }
  enableDrag(el, () => items, render);
  bind(el, {
    add: () => openWorkModal({ personId, onSaved: render }),
    edit: (c) => openWorkModal({ item: items.find((w) => w.id === Number(c.dataset.id)), personId, onSaved: render }),
  });
  await render();
}

export default async function page(root) {
  const state = { person: '', hideDone: false };
  let items = [];
  async function render() {
    await store.load();
    items = await list('work_items');
    const people = store.active();
    const shown = items.filter((w) => (!state.person || String(w.person_id ?? '') === state.person || (state.person === 'none' && !w.person_id))
      && (!state.hideDone || w.status !== 'done'));
    root.innerHTML = `
      <header class="page-head">
        <div><h1>Work</h1><p class="muted">What everyone is working on, and who has capacity. Drag cards between columns.</p></div>
        <div class="actions">
          <select data-change="person"><option value="">Everyone</option>${people.map((p) => `<option value="${p.id}" ${String(p.id) === state.person ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="none" ${state.person === 'none' ? 'selected' : ''}>Unassigned</option></select>
          <label class="check small"><input type="checkbox" data-change="hideDone" ${state.hideDone ? 'checked' : ''}> Hide done</label>
          <button class="btn primary" data-act="add">+ Work item</button>
        </div>
      </header>
      <section class="card">
        <h2>Capacity</h2>
        ${people.length ? `<div class="capacity">${people.map((p) => {
          const mine = items.filter((w) => w.person_id === p.id && w.status !== 'done');
          const load = mine.reduce((s, w) => s + (w.effort || 0), 0);
          const blocked = mine.filter((w) => w.status === 'blocked').length;
          return `<div class="cap-row"><a href="#/people/${p.id}/work">${esc(p.name)}</a>
            ${progress((load / CAPACITY) * 100, load > CAPACITY ? 'bad' : load > CAPACITY * 0.8 ? 'warn' : 'good')}
            <span class="small">${load}/${CAPACITY} pts · ${mine.length} item${mine.length === 1 ? '' : 's'}${blocked ? ` · <span class="text-bad">${blocked} blocked</span>` : ''}</span></div>`;
        }).join('')}</div>` : empty('Add team members to see capacity.')}
      </section>
      ${board(shown, true)}`;
  }
  enableDrag(root, () => items, render);
  bind(root, {
    add: () => openWorkModal({ onSaved: render }),
    edit: (c) => openWorkModal({ item: items.find((w) => w.id === Number(c.dataset.id)), onSaved: render }),
    person: (s) => { state.person = s.value; render(); },
    hideDone: (c) => { state.hideDone = c.checked; render(); },
  });
  await render();
}
