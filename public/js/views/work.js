import { list, post, put, del, esc, bind, formModal, toast, badge, relDays, store, empty, LABELS, opts, today, daysBetween, progress, initials, personColors } from '../lib.js';

const CAPACITY = 10; // effort points per person treated as "full"
const DRAG_START_PX = 5; // less movement than this is a click
const LONG_PRESS_MS = 280; // touch: hold to drag, swipe to scroll
const EDGE_PX = 70; // auto-scroll zone at the top and bottom of the window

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

/** Load is a label, because the bar's color now says whose it is. */
function loadBadge(load) {
  if (load > CAPACITY) return badge(`Over by ${load - CAPACITY}`, 'bad');
  if (load === CAPACITY) return badge('Full', 'warn');
  return load > CAPACITY * 0.8 ? badge('Near limit', 'warn') : '';
}

function card(w, showPerson, colors) {
  const overdue = w.status !== 'done' && w.due_date && daysBetween(today(), w.due_date) < 0;
  const person = store.people.find((p) => p.id === w.person_id);
  return `<div class="work-card ${w.status} ${colors.get(w.person_id) || 'unassigned'}" data-wid="${w.id}" data-act="edit" data-id="${w.id}">
    <div class="work-title">${w.promo_relevant ? '⭐ ' : ''}${esc(w.title)}</div>
    <div class="work-meta">
      ${showPerson ? (person ? `<span class="avatar xs" title="${esc(person.name)}">${esc(initials(person.name))}</span><span class="who-name">${esc(person.name.split(' ')[0])}</span>` : '<span class="muted small">Unassigned</span>') : ''}
      ${w.status === 'blocked' ? badge('⛔ Blocked', 'bad') : ''}
      ${badge(LABELS.priority[w.priority] || w.priority, LABELS.priorityTone[w.priority])}
      ${w.effort ? `<span class="muted small">${w.effort}pt</span>` : ''}
      ${w.due_date ? badge(relDays(w.due_date), overdue ? 'bad' : 'muted') : ''}
      ${w.link ? `<a href="${esc(w.link)}" target="_blank" rel="noopener noreferrer" class="small" draggable="false" data-stop>link↗</a>` : ''}
    </div>
  </div>`;
}

function board(items, showPerson) {
  const colors = personColors();
  return `<div class="board">${opts(LABELS.workStatus).map(([k, label]) => {
    const col = items.filter((w) => w.status === k);
    return `<div class="column" data-col="${k}"><h3>${label} <span class="muted">${col.length}</span></h3>${col.map((w) => card(w, showPerson, colors)).join('')}</div>`;
  }).join('')}</div>`;
}

/**
 * Pointer-based drag and drop (mouse, pen, touch) for changing status.
 * A column is a target for its full height and for the empty space below the board.
 * The placeholder shows where the card will land; order within a column follows priority and due date.
 */
function enableDrag(root, getItems, draw, reload) {
  let drag = null;
  let saving = Promise.resolve(); // save moves in the order they were made

  function columnAt(x, y) {
    const cols = [...root.querySelectorAll('[data-col]')];
    if (!cols.length) return null;
    const rects = cols.map((c) => c.getBoundingClientRect());
    const sideBySide = rects[0].top === rects[rects.length - 1].top;
    return cols.find((_, i) => {
      const r = rects[i];
      // Half the 12px gap on each side, so there are no dead strips between columns.
      if (x < r.left - 6 || x > r.right + 6 || y < r.top - 6) return false;
      return sideBySide || y <= r.bottom + 6;
    }) || null;
  }

  function setTarget(col) {
    root.querySelectorAll('.column.drop-target').forEach((c) => { if (c !== col) c.classList.remove('drop-target'); });
    col?.classList.add('drop-target');
    const moving = col && col.dataset.col !== drag.item.status;
    if (!moving) { drag.slot.remove(); return; }
    if (drag.slot.parentElement === col) return;
    const items = getItems();
    const rank = items.indexOf(drag.item);
    const next = [...col.querySelectorAll('.work-card')].find((c) => items.findIndex((w) => w.id === Number(c.dataset.wid)) > rank);
    drag.slot.textContent = `Move to ${LABELS.workStatus[col.dataset.col]}`;
    col.insertBefore(drag.slot, next || null);
  }

  function begin() {
    const r = drag.card.getBoundingClientRect();
    drag.started = true;
    drag.offset = [drag.startX - r.left, drag.startY - r.top];
    drag.slot = document.createElement('div');
    drag.slot.className = 'drop-slot';
    drag.slot.style.height = `${r.height}px`;
    drag.ghost = drag.card.cloneNode(true);
    drag.ghost.classList.add('drag-ghost');
    drag.ghost.removeAttribute('data-act');
    drag.ghost.removeAttribute('data-wid');
    drag.ghost.style.width = `${r.width}px`;
    document.body.append(drag.ghost);
    document.body.classList.add('is-dragging');
    drag.card.classList.add('drag-source');
    update();
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function update() {
    drag.ghost.style.left = `${drag.x - drag.offset[0]}px`;
    drag.ghost.style.top = `${drag.y - drag.offset[1]}px`;
    setTarget(columnAt(drag.x, drag.y));
  }

  function autoScroll() {
    if (!drag) return;
    if (!root.isConnected) { stop(); return; } // navigated away mid-drag
    let by = 0;
    if (drag.y < EDGE_PX) by = -Math.ceil((EDGE_PX - drag.y) / 5);
    else if (drag.y > innerHeight - EDGE_PX) by = Math.ceil((drag.y - innerHeight + EDGE_PX) / 5);
    if (by) {
      const before = scrollY;
      scrollBy({ top: by, behavior: 'instant' });
      if (scrollY !== before) update();
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function stop() {
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.frame);
    drag.ghost?.remove();
    drag.slot?.remove();
    drag.card.classList.remove('drag-source');
    root.querySelectorAll('.drop-target').forEach((c) => c.classList.remove('drop-target'));
    document.body.classList.remove('is-dragging');
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', stop);
    removeEventListener('blur', stop);
    removeEventListener('keydown', onKey, true);
    drag = null;
  }

  // The click that follows a drag must not open the editor.
  function swallowClick() {
    const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, true));
  }

  function onMove(e) {
    if (e.pointerId !== drag.pointerId) return;
    if (e.pointerType === 'mouse' && !e.buttons) { stop(); return; } // released outside the window
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.started) { update(); return; }
    if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < DRAG_START_PX) return;
    if (drag.touch) stop(); // moved before the long press: it's a scroll
    else begin();
  }

  function onUp(e) {
    if (e.pointerId !== drag.pointerId) return;
    const { started, item } = drag;
    const col = started ? columnAt(e.clientX, e.clientY) : null;
    stop();
    if (!started) return;
    swallowClick();
    if (col && col.dataset.col !== item.status) move(item, col.dataset.col);
  }

  function onKey(e) {
    if (e.key !== 'Escape' || !drag.started) return;
    e.preventDefault();
    addEventListener('pointerup', swallowClick, { once: true });
    stop();
  }

  function move(item, status) {
    item.status = status;
    draw(); // update the board, counts and capacity before the server replies
    root.querySelector(`[data-wid="${item.id}"]`)?.classList.add('just-moved');
    saving = saving.then(async () => {
      try {
        await put(`/api/work_items/${item.id}`, { status });
        toast(`Moved to ${LABELS.workStatus[status]}`);
      } catch (err) {
        toast(`Couldn't move "${item.title}": ${err.message}`, 'bad');
        await reload().catch(() => { /* the error is already shown */ });
      }
    });
  }

  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.work-card');
    if (!el || drag || e.button !== 0 || e.target.closest('[data-stop]')) return;
    const item = getItems().find((w) => w.id === Number(el.dataset.wid));
    if (!item) return;
    const touch = e.pointerType === 'touch';
    drag = { card: el, item, touch, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY };
    if (touch) drag.timer = setTimeout(begin, LONG_PRESS_MS);
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', stop);
    addEventListener('blur', stop);
    addEventListener('keydown', onKey, true);
  });
  root.addEventListener('touchmove', (e) => { if (drag?.started) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (drag?.touch) e.preventDefault(); });
  // Let real links inside cards work without opening the editor
  root.addEventListener('click', (e) => { if (e.target.closest('[data-stop]')) e.stopPropagation(); }, true);
}

export async function workPanel(el, personId) {
  let items = [];
  async function render() {
    await store.load();
    items = await list('work_items', { person_id: personId });
    draw();
  }
  function draw() {
    const load = items.filter((w) => w.status !== 'done').reduce((s, w) => s + (w.effort || 0), 0);
    el.innerHTML = `
      <div class="toolbar"><div class="${personColors().get(Number(personId)) || ''}">Current load: <b>${load}</b> / ${CAPACITY} pts ${loadBadge(load)} ${progress((load / CAPACITY) * 100, 'by-person')}</div>
        <button class="btn primary" data-act="add">+ Work item</button></div>
      ${items.length ? board(items, false) : `<div class="card">${empty('No work tracked. Add their current projects. Mark promo-relevant ones with ⭐.')}</div>`}`;
  }
  enableDrag(el, () => items, draw, render);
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
    draw();
  }
  function draw() {
    const people = store.active();
    const colors = personColors();
    const shown = items.filter((w) => (!state.person || String(w.person_id ?? '') === state.person || (state.person === 'none' && !w.person_id))
      && (!state.hideDone || w.status !== 'done'));
    root.innerHTML = `
      <header class="page-head">
        <div><h1>Work</h1><p class="muted">What everyone is working on, and who has capacity. Drag cards between columns to change status; click a card to edit.</p></div>
        <div class="actions">
          <select data-change="person" class="${colors.get(Number(state.person)) ? `who-select ${colors.get(Number(state.person))}` : ''}"><option value="">Everyone</option>${people.map((p) => `<option value="${p.id}" ${String(p.id) === state.person ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="none" ${state.person === 'none' ? 'selected' : ''}>Unassigned</option></select>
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
          return `<div class="cap-row ${colors.get(p.id)}"><a class="cap-who" href="#/people/${p.id}/work"><span class="avatar sm">${esc(initials(p.name))}</span>${esc(p.name)}</a>
            ${progress((load / CAPACITY) * 100, 'by-person')}
            <span class="small cap-figures">${loadBadge(load)} ${load}/${CAPACITY} pts · ${mine.length} item${mine.length === 1 ? '' : 's'}${blocked ? ` · <span class="text-bad">${blocked} blocked</span>` : ''}</span></div>`;
        }).join('')}</div>` : empty('Add team members to see capacity.')}
      </section>
      ${board(shown, true)}`;
  }
  enableDrag(root, () => items, draw, render);
  bind(root, {
    add: () => openWorkModal({ onSaved: render }),
    edit: (c) => openWorkModal({ item: items.find((w) => w.id === Number(c.dataset.id)), onSaved: render }),
    person: (s) => { state.person = s.value; render(); },
    hideDone: (c) => { state.hideDone = c.checked; render(); },
  });
  await render();
}
