import { list, post, put, del, esc, bind, formModal, store, empty, toast, confirmDialog, modal } from '../lib.js';

const VIEW_KEY = 'mh-levels-view';

/**
 * Categories in ladder order. A category first seen at a higher level slots in after the one it
 * follows there (e.g. Impact, which starts at OS2, lands before Ethics instead of at the bottom).
 */
function orderedCategories(levels, criteria) {
  const order = [];
  for (const l of levels) {
    let prev = null;
    for (const cat of new Set(criteria.filter((c) => c.level_id === l.id).map((c) => c.category))) {
      if (!order.includes(cat)) order.splice(prev === null ? order.length : order.indexOf(prev) + 1, 0, cat);
      prev = cat;
    }
  }
  return order;
}

export default async function page(root) {
  let levels = [];
  let criteria = [];
  const state = { view: 'table', category: '' };
  try { if (localStorage.getItem(VIEW_KEY) === 'list') state.view = 'list'; } catch { /* storage blocked */ }

  async function load() {
    [levels, criteria] = await Promise.all([list('levels'), list('level_criteria')]);
  }

  async function render() {
    await load();
    draw();
  }

  function draw() {
    const cats = orderedCategories(levels, criteria);
    if (!cats.includes(state.category)) state.category = ''; // filtered category was renamed or deleted
    const shown = state.category ? [state.category] : cats;
    const table = state.view === 'table';
    const old = root.querySelector('.matrix-wrap');
    const scroll = old && [old.scrollLeft, old.scrollTop];
    root.classList.toggle('levels-wide', table);
    root.innerHTML = `
      <header class="page-head">
        <div><h1>Level framework</h1><p class="muted">Each level's expectations become the promotion checklist for anyone targeting it. The starter content is generic: replace it with your company's career ladder.</p></div>
        <div class="actions">
          <select class="cat-filter" data-change="filterCat" aria-label="Category">
            <option value="">All categories</option>
            ${cats.map((c) => `<option value="${esc(c)}" ${c === state.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <div class="range" role="group" aria-label="View">${[['table', 'Table'], ['list', 'List']].map(([v, label]) =>
            `<button data-act="setView" data-view="${v}" aria-pressed="${v === state.view}">${label}</button>`).join('')}</div>
          <button class="btn primary" data-act="addLevel">+ Level</button>
        </div>
      </header>
      ${!levels.length ? `<div class="card">${empty('No levels defined.')}</div>` : table ? tableView(shown) : listView()}`;
    const wrap = root.querySelector('.matrix-wrap');
    if (wrap && scroll) wrap.scrollTo(...scroll);
  }

  const levelActions = (l) => `
    <button class="btn small" data-act="addCrit" data-lid="${l.id}">+ Expectation</button>
    <button class="btn small ghost" data-act="bulk" data-lid="${l.id}">Paste list</button>
    <button class="btn small ghost" data-act="editLevel" data-lid="${l.id}">Edit</button>`;

  function tableView(cats) {
    const count = (l) => criteria.filter((c) => c.level_id === l.id && cats.includes(c.category)).length;
    return `<div class="card matrix-wrap" tabindex="0" role="region" aria-label="Levels compared by category">
      <table class="matrix" style="--cols:${levels.length}">
        <thead><tr>
          <th scope="col" class="matrix-corner">Category</th>
          ${levels.map((l) => `<th scope="col">
            <div class="matrix-level"><b>${esc(l.name)}</b><span class="matrix-count">${count(l)} expectation${count(l) === 1 ? '' : 's'}</span></div>
            ${l.title ? `<div class="matrix-title">${esc(l.title)}</div>` : ''}</th>`).join('')}
        </tr></thead>
        <tbody>
          ${!state.category && levels.some((l) => l.description) ? `<tr class="matrix-scope">
            <th scope="row"><div>Scope</div></th>
            ${levels.map((l) => `<td>${esc(l.description)}</td>`).join('')}</tr>` : ''}
          ${cats.map((cat) => `<tr>
            <th scope="row"><div>${esc(cat)}</div></th>
            ${levels.map((l) => tableCell(l, cat)).join('')}</tr>`).join('')}
        </tbody>
        <tfoot><tr>
          <th scope="row"><div>Manage level</div></th>
          ${levels.map((l) => `<td><div class="row-actions matrix-manage">${levelActions(l)}</div></td>`).join('')}
        </tr></tfoot>
      </table>
    </div>`;
  }

  function tableCell(l, cat) {
    const items = criteria.filter((c) => c.level_id === l.id && c.category === cat);
    return `<td>
      ${items.length ? `<ul class="matrix-items">${items.map((c) => `<li>
        <button class="matrix-edit" data-act="editCrit" data-cid="${c.id}" title="Click to edit">${esc(c.text)}</button>
        <button class="icon-btn" data-act="delCrit" data-cid="${c.id}" title="Delete" aria-label="Delete expectation">✕</button></li>`).join('')}</ul>`
        : '<p class="matrix-none">None at this level</p>'}
      <button class="link small matrix-add" data-act="addCrit" data-lid="${l.id}" data-cat="${esc(cat)}">+ Add</button>
    </td>`;
  }

  function listView() {
    return levels.map((l) => {
      const crit = criteria.filter((c) => c.level_id === l.id && (!state.category || c.category === state.category));
      const cats = [...new Set(crit.map((c) => c.category))];
      return `<section class="card level">
          <div class="level-head">
            <div><h2>${esc(l.name)}${l.title ? ` · ${esc(l.title)}` : ''}</h2>${l.description ? `<p class="muted">${esc(l.description)}</p>` : ''}</div>
            <div class="row-actions">${levelActions(l)}</div>
          </div>
          ${cats.length ? cats.map((cat) => `<h3>${esc(cat)}</h3><ul class="crit-list">${crit.filter((c) => c.category === cat).map((c) =>
            `<li><span>${esc(c.text)}</span><span class="row-actions"><button class="link small" data-act="editCrit" data-cid="${c.id}">Edit</button><button class="icon-btn" data-act="delCrit" data-cid="${c.id}" title="Delete">✕</button></span></li>`).join('')}</ul>`).join('')
            : '<p class="muted">No expectations yet.</p>'}
        </section>`;
    }).join('');
  }

  const categories = () => [...new Set(criteria.map((c) => c.category))];

  function critModal(levelId, crit, category) {
    formModal({
      title: crit ? 'Edit expectation' : 'New expectation',
      wide: false,
      intro: `<datalist id="cats">${categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`,
      fields: [
        { name: 'category', label: 'Category', required: true, placeholder: 'Technical, Execution, Leadership…' },
        { name: 'text', label: 'Expectation', type: 'textarea', rows: 3, required: true },
      ],
      values: crit || { category },
      onMount: (_el, form) => {
        form.elements.category.setAttribute('list', 'cats');
        if (category) form.elements.text.focus();
      },
      onSubmit: async (data) => {
        if (crit) await put(`/api/level_criteria/${crit.id}`, data);
        else await post('/api/level_criteria', { ...data, level_id: levelId, sort: criteria.length });
        render();
      },
    });
  }

  function levelModal(level) {
    formModal({
      title: level ? 'Edit level' : 'New level',
      wide: false,
      fields: [
        { name: 'name', label: 'Short name', required: true, placeholder: 'L4' },
        { name: 'title', label: 'Title', placeholder: 'Senior Software Engineer' },
        { name: 'sort', label: 'Order (higher = more senior)', type: 'number' },
        { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
      ],
      values: level || { sort: (levels[levels.length - 1]?.sort || 0) + 1 },
      onSubmit: async (data) => {
        if (level) await put(`/api/levels/${level.id}`, data);
        else await post('/api/levels', data);
        await store.load();
        render();
      },
      onDelete: level ? async () => { await del(`/api/levels/${level.id}`); render(); } : null,
    });
  }

  bind(root, {
    addLevel: () => levelModal(null),
    editLevel: (b) => levelModal(levels.find((l) => l.id === Number(b.dataset.lid))),
    addCrit: (b) => critModal(Number(b.dataset.lid), null, b.dataset.cat || state.category),
    filterCat: (sel) => {
      state.category = sel.value;
      root.querySelector('.matrix-wrap')?.scrollTo(0, 0);
      draw();
      root.querySelector('.cat-filter').focus();
    },
    setView: (b) => {
      state.view = b.dataset.view;
      try { localStorage.setItem(VIEW_KEY, state.view); } catch { /* storage blocked */ }
      draw();
      root.querySelector(`[data-view="${state.view}"]`).focus();
    },
    editCrit: (b) => critModal(null, criteria.find((c) => c.id === Number(b.dataset.cid))),
    delCrit: async (b) => {
      if (!(await confirmDialog('Delete this expectation? Its status and evidence for every person will be removed too.'))) return;
      await del(`/api/level_criteria/${b.dataset.cid}`);
      render();
    },
    bulk: (b) => {
      const levelId = Number(b.dataset.lid);
      const m = modal({
        title: 'Paste expectations',
        wide: true,
        body: `<p class="muted small">One expectation per line, formatted as <code>Category: expectation</code>. Lines without a category use the last category seen. Paste straight from your company's ladder document.</p>
          <textarea class="mono" rows="14" placeholder="Technical: Designs systems spanning multiple services&#10;Writes design docs adopted by the team&#10;Leadership: Mentors junior engineers"></textarea>`,
        actions: '<button class="btn ghost" data-act="cancel">Cancel</button><button class="btn primary" data-act="import">Add all</button>',
      });
      bind(m.el, {
        cancel: () => m.close(),
        import: async () => {
          let cat = 'General';
          const rows = [];
          for (const raw of m.el.querySelector('textarea').value.split('\n')) {
            const line = raw.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
            if (!line) continue;
            const mm = line.match(/^([^:]{2,40}):\s*(.*)$/);
            if (mm) { cat = mm[1].trim(); if (mm[2].trim()) rows.push([cat, mm[2].trim()]); }
            else rows.push([cat, line]);
          }
          let sort = criteria.length;
          for (const [category, text] of rows) await post('/api/level_criteria', { level_id: levelId, category, text, sort: sort++ });
          m.close();
          toast(`Added ${rows.length} expectation${rows.length === 1 ? '' : 's'}`);
          render();
        },
      });
    },
  });
  await render();
}
