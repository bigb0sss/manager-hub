import { list, post, put, del, esc, bind, formModal, badge, fmtDate, today, store, empty, LABELS, opts, relDays, daysBetween, toast, initials, personColors } from '../lib.js';

export async function openFeedbackModal({ entry, personId, onSaved }) {
  await store.load();
  formModal({
    title: entry ? 'Edit entry' : personId ? `Log a win / feedback for ${store.people.find((p) => p.id === Number(personId))?.name || ''}` : 'Log a win / feedback',
    fields: [
      ...(personId ? [] : [{ name: 'person_id', label: 'Person', type: 'select', options: store.personOptions(), required: true }]),
      { name: 'kind', label: 'Type', type: 'select', options: opts(LABELS.feedbackKind) },
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'text', label: 'What happened', type: 'textarea', rows: 3, wide: true, required: true, placeholder: 'Led the incident response for the payments outage and wrote the post-mortem' },
      { name: 'impact', label: 'Impact / why it matters', type: 'textarea', rows: 2, wide: true, placeholder: 'Restored service in 25 min; 3 follow-ups prevent recurrence' },
      { name: 'source', label: 'Source', placeholder: 'Me, PM Jane, #eng-wins Slack…' },
      { name: 'recognized', label: 'I recognized this publicly', type: 'checkbox', help: 'Feeds the "time since last recognition" nudge' },
    ],
    values: entry || { kind: 'win', date: today(), person_id: personId || store.active()[0]?.id, source: 'Me' },
    onSubmit: async (data) => {
      if (personId) data.person_id = personId;
      if (entry) await put(`/api/feedback/${entry.id}`, data);
      else await post('/api/feedback', data);
      toast('Saved');
      if (onSaved) onSaved();
    },
    onDelete: entry ? async () => { await del(`/api/feedback/${entry.id}`); if (onSaved) onSaved(); } : null,
  });
}

function entryHtml(f, showPerson, colors) {
  const person = store.people.find((p) => p.id === f.person_id);
  return `<li class="entry ${colors.get(f.person_id) || ''}">
    <div class="entry-head">
      ${showPerson ? `<a class="entry-who" href="#/people/${f.person_id}/feedback"><span class="avatar sm" aria-hidden="true">${esc(initials(person?.name))}</span><b>${esc(person?.name || '?')}</b></a>` : ''}
      ${badge(LABELS.feedbackKind[f.kind] || f.kind, LABELS.feedbackTone[f.kind])}
      <span class="muted small">${fmtDate(f.date)}${f.source ? ` · ${esc(f.source)}` : ''}</span>
      <span class="right">
        <button class="icon-btn ${f.recognized ? 'on' : ''}" data-act="recognize" data-id="${f.id}" title="${f.recognized ? 'Recognized publicly' : 'Mark as recognized publicly'}">📣</button>
        <button class="link small" data-act="edit" data-id="${f.id}">Edit</button>
      </span>
    </div>
    <div>${esc(f.text)}</div>
    ${f.impact ? `<div class="small muted">Impact: ${esc(f.impact)}</div>` : ''}
  </li>`;
}

function handlers(el, getEntries, render, personId) {
  return {
    add: () => openFeedbackModal({ personId, onSaved: render }),
    edit: (b) => openFeedbackModal({ entry: getEntries().find((f) => f.id === Number(b.dataset.id)), personId, onSaved: render }),
    recognize: async (b) => {
      const f = getEntries().find((x) => x.id === Number(b.dataset.id));
      await put(`/api/feedback/${f.id}`, { recognized: f.recognized ? 0 : 1 });
      render();
    },
  };
}

export async function feedbackPanel(el, personId) {
  let entries = [];
  async function render() {
    await store.load();
    entries = await list('feedback', { person_id: personId });
    const lastRec = entries.find((f) => f.recognized);
    const gap = lastRec ? daysBetween(lastRec.date, today()) : null;
    const colors = personColors();
    el.innerHTML = `
      <div class="toolbar">
        <div>${lastRec ? `Last public recognition <b class="${gap > 42 ? 'text-warn' : ''}">${relDays(lastRec.date)}</b>` : '<span class="text-warn">No public recognition logged yet</span>'}
          · ${entries.filter((f) => ['win', 'praise', 'peer', 'stakeholder'].includes(f.kind)).length} wins/praise · ${entries.filter((f) => f.kind === 'constructive').length} constructive</div>
        <button class="btn primary" data-act="add">+ Log entry</button>
      </div>
      <section class="card">${entries.length ? `<ul class="entries">${entries.map((f) => entryHtml(f, false, colors)).join('')}</ul>`
        : empty('Nothing logged yet. Capture wins, praise and feedback as they happen: this becomes your review and promo evidence.')}</section>`;
  }
  bind(el, handlers(el, () => entries, render, personId));
  await render();
}

export default async function page(root, { params }) {
  const state = { person: '', kind: '' };
  let entries = [];
  async function render() {
    await store.load();
    entries = await list('feedback');
    const shown = entries.filter((f) => (!state.person || f.person_id === Number(state.person)) && (!state.kind || f.kind === state.kind));
    const colors = personColors();
    root.innerHTML = `
      <header class="page-head">
        <div><h1>Wins & feedback</h1><p class="muted">Your running log ("brag doc") for every report. It feeds reviews and promotion packets.</p></div>
        <div class="actions">
          <select data-change="person" class="${colors.get(Number(state.person)) ? `who-select ${colors.get(Number(state.person))}` : ''}"><option value="">Everyone</option>${store.active().map((p) => `<option value="${p.id}" ${String(p.id) === state.person ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
          <select data-change="kind"><option value="">All types</option>${opts(LABELS.feedbackKind).map(([k, v]) => `<option value="${k}" ${k === state.kind ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <button class="btn primary" data-act="add">+ Log entry</button>
        </div>
      </header>
      <section class="tiles">${store.active().map((p) => {
        const last = entries.find((f) => f.person_id === p.id && f.recognized);
        const gap = last ? daysBetween(last.date, today()) : null;
        return `<a class="tile ${colors.get(p.id) || ''} ${gap === null || gap > 42 ? 'warn' : ''}" href="#/people/${p.id}/feedback">
          <div class="tile-top"><div class="tile-value">${gap === null ? '—' : `${gap}d`}</div><span class="avatar sm" aria-hidden="true">${esc(initials(p.name))}</span></div><div class="tile-label">since ${esc(p.name.split(' ')[0])} was recognized</div></a>`;
      }).join('')}</section>
      <section class="card">${shown.length ? `<ul class="entries">${shown.map((f) => entryHtml(f, true, colors)).join('')}</ul>` : empty('No entries match.')}</section>`;
  }
  bind(root, {
    ...handlers(root, () => entries, render),
    person: (s) => { state.person = s.value; render(); },
    kind: (s) => { state.kind = s.value; render(); },
  });
  await render();
  if (params.get('new')) openFeedbackModal({ onSaved: render });
}
