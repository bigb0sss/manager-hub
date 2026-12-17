import { list, post, put, del, esc, bind, formModal, store, empty, toast, confirmDialog, modal } from '../lib.js';

export default async function page(root) {
  let levels = [];
  let criteria = [];

  async function render() {
    [levels, criteria] = await Promise.all([list('levels'), list('level_criteria')]);
    root.innerHTML = `
      <header class="page-head">
        <div><h1>Level framework</h1><p class="muted">Each level's expectations become the promotion checklist for anyone targeting it. The starter content is generic: replace it with your company's career ladder.</p></div>
        <div class="actions"><button class="btn primary" data-act="addLevel">+ Level</button></div>
      </header>
      ${levels.length ? levels.map((l) => {
        const crit = criteria.filter((c) => c.level_id === l.id);
        const cats = [...new Set(crit.map((c) => c.category))];
        return `<section class="card level">
          <div class="level-head">
            <div><h2>${esc(l.name)}${l.title ? ` · ${esc(l.title)}` : ''}</h2>${l.description ? `<p class="muted">${esc(l.description)}</p>` : ''}</div>
            <div class="row-actions">
              <button class="btn small" data-act="addCrit" data-lid="${l.id}">+ Expectation</button>
              <button class="btn small ghost" data-act="bulk" data-lid="${l.id}">Paste list</button>
              <button class="btn small ghost" data-act="editLevel" data-lid="${l.id}">Edit</button>
            </div>
          </div>
          ${cats.length ? cats.map((cat) => `<h3>${esc(cat)}</h3><ul class="crit-list">${crit.filter((c) => c.category === cat).map((c) =>
            `<li><span>${esc(c.text)}</span><span class="row-actions"><button class="link small" data-act="editCrit" data-cid="${c.id}">Edit</button><button class="icon-btn" data-act="delCrit" data-cid="${c.id}" title="Delete">✕</button></span></li>`).join('')}</ul>`).join('')
            : '<p class="muted">No expectations yet.</p>'}
        </section>`;
      }).join('') : `<div class="card">${empty('No levels defined.')}</div>`}`;
  }

  const categories = () => [...new Set(criteria.map((c) => c.category))];

  function critModal(levelId, crit) {
    formModal({
      title: crit ? 'Edit expectation' : 'New expectation',
      wide: false,
      intro: `<datalist id="cats">${categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`,
      fields: [
        { name: 'category', label: 'Category', required: true, placeholder: 'Technical, Execution, Leadership…' },
        { name: 'text', label: 'Expectation', type: 'textarea', rows: 3, required: true },
      ],
      values: crit || {},
      onMount: (_el, form) => form.elements.category.setAttribute('list', 'cats'),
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
    addCrit: (b) => critModal(Number(b.dataset.lid), null),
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
