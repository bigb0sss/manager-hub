import { get, list, post, put, del, esc, bind, formModal, badge, fmtDate, relDays, today, nl2br, empty, MOODS, store, confirmDialog, toast, daysBetween, addDays, initials, personColors, personTag } from '../lib.js';

export const TEMPLATES = {
  weekly: ['Weekly check-in', 'Wins since last time:\n\nBlockers / where I can help:\n\nPriorities for this week:\n\nFeedback (both ways):\n'],
  career: ['Career conversation', 'Where do you want to be in 1–2 years?\n\nWhat skills do you want to build?\n\nWhat work energizes / drains you?\n\nProgress toward next level:\n\nHow can I help?\n'],
  performance: ['Goals & performance', 'Progress on goals:\n\nWhat went well:\n\nWhat to improve:\n\nNext steps:\n'],
  onboarding: ['Onboarding (30/60/90)', 'How is ramp-up going?\n\nWhat is confusing?\n\nWho have you met / need to meet?\n\n30/60/90 plan progress:\n'],
  skip: ['Skip-level / team health', 'How is the team doing?\n\nWhat should we start / stop / continue?\n\nAnything you would change if you were me?\n'],
  blank: ['Blank', ''],
};

function logModal(personId, existing, openTopics, onSaved) {
  const isNew = !existing;
  formModal({
    title: isNew ? 'Log 1:1' : `Edit 1:1 · ${fmtDate(existing.date)}`,
    values: existing || { date: today(), template: 'weekly', mood: '', shared_notes: TEMPLATES.weekly[1], mark_discussed: 1 },
    intro: isNew && openTopics.length ? `<div class="callout"><b>Open agenda</b><ul>${openTopics.map((t) =>
      `<li>${esc(t.text)} ${t.added_by === 'them' ? badge('from them', 'info') : ''}${t.private ? ' 🔒' : ''}</li>`).join('')}</ul></div>` : '',
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'template', label: 'Template', type: 'select', options: Object.entries(TEMPLATES).map(([k, [l]]) => [k, l]) },
      { name: 'mood', label: 'Mood / engagement', type: 'select', options: [['', 'Not recorded'], ...[5, 4, 3, 2, 1].map((n) => [n, `${n} ${MOODS[n]}`])] },
      { name: 'shared_notes', label: 'Shared notes (visible on their share page)', type: 'textarea', rows: 9, wide: true },
      { name: 'private_notes', label: '🔒 Private notes (only you)', type: 'textarea', rows: 4, wide: true },
      ...(isNew && openTopics.length ? [{ name: 'mark_discussed', label: 'Mark open agenda topics as discussed', type: 'checkbox', wide: true }] : []),
    ],
    onMount: (_el, form) => {
      // Swap template text if the notes haven't been edited away from a template.
      form.elements.template.addEventListener('change', () => {
        const notes = form.elements.shared_notes;
        const isTemplateText = !notes.value.trim() || Object.values(TEMPLATES).some(([, t]) => t === notes.value);
        if (isTemplateText) notes.value = TEMPLATES[form.elements.template.value][1];
      });
    },
    onSubmit: async (data) => {
      const markDiscussed = data.mark_discussed;
      delete data.mark_discussed;
      data.person_id = personId;
      if (isNew) {
        const row = await post('/api/one_on_ones', data);
        if (markDiscussed) {
          await Promise.all(openTopics.map((t) => put(`/api/topics/${t.id}`, { discussed: 1, one_on_one_id: row.id })));
        }
      } else {
        await put(`/api/one_on_ones/${existing.id}`, data);
      }
      toast('1:1 saved');
      onSaved();
    },
    onDelete: isNew ? null : async () => { await del(`/api/one_on_ones/${existing.id}`); onSaved(); },
  });
}

/** Full 1:1 workspace for one person: agenda, action items, history. */
export async function oneOnOnePanel(el, personId) {
  const state = { showDone: false, showDoneTopics: false };

  async function render() {
    const [person, meetings, topics, actions] = await Promise.all([
      get(`/api/people/${personId}`),
      list('one_on_ones', { person_id: personId }),
      list('topics', { person_id: personId }),
      list('action_items', { person_id: personId }),
    ]);
    const openTopics = topics.filter((t) => !t.discussed);
    const doneTopics = topics.filter((t) => t.discussed);
    const meetingDate = new Map(meetings.map((m) => [m.id, m.date]));
    const openActions = actions.filter((a) => !a.done);
    const doneActions = actions.filter((a) => a.done);
    const last = meetings[0];
    const nextDue = last ? addDays(last.date, person.one_on_one_cadence_days || 7) : today();
    const moods = meetings.filter((m) => m.mood).slice(0, 12).reverse();

    el.innerHTML = `
      <div class="toolbar">
        <div>${last ? `Last 1:1 <b>${relDays(last.date)}</b> · next due <b>${relDays(nextDue)}</b>` : 'No 1:1s logged yet'}
          ${moods.length ? `<span class="mood-trend big" title="Mood trend">${moods.map((m) => `<i class="m${m.mood}" style="height:${m.mood * 5}px" title="${fmtDate(m.date)}: ${m.mood}/5"></i>`).join('')}</span>` : ''}</div>
        <button class="btn primary" data-act="log">+ Log 1:1</button>
      </div>
      <div class="grid-2">
        <section class="card">
          <h2>Next 1:1 agenda</h2>
          ${openTopics.length ? `<ul class="checklist">${openTopics.map((t) => topicRow(t)).join('')}</ul>`
            : '<p class="muted">No open topics. Add things to discuss as they come up.</p>'}
          <form class="inline-form" data-submit="addTopic">
            <input name="text" placeholder="Add a topic…" required>
            <label class="check small" title="Private topics are hidden from the share page"><input type="checkbox" name="private"> 🔒</label>
            <button class="btn">Add</button>
          </form>
          ${doneTopics.length ? `<button class="link small" data-act="toggleDoneTopics">${state.showDoneTopics ? 'Hide' : 'Show'} ${doneTopics.length} completed</button>
            ${state.showDoneTopics ? `<ul class="checklist done">${doneTopics.map((t) => topicRow(t, meetingDate.get(t.one_on_one_id))).join('')}</ul>` : ''}` : ''}
        </section>
        <section class="card">
          <h2>Action items</h2>
          ${openActions.length ? `<ul class="checklist">${openActions.map((a) => actionRow(a)).join('')}</ul>` : '<p class="muted">No open action items.</p>'}
          <form class="inline-form" data-submit="addAction">
            <input name="text" placeholder="New action item…" required>
            <select name="owner"><option value="them">${esc(person.name.split(' ')[0])}</option><option value="me">Me</option></select>
            <input type="date" name="due_date">
            <button class="btn">Add</button>
          </form>
          ${doneActions.length ? `<button class="link small" data-act="toggleDone">${state.showDone ? 'Hide' : 'Show'} ${doneActions.length} completed</button>
            ${state.showDone ? `<ul class="checklist done">${doneActions.map((a) => actionRow(a)).join('')}</ul>` : ''}` : ''}
        </section>
      </div>
      <section class="card">
        <h2>History</h2>
        ${meetings.length ? meetings.map((m) => {
          const discussed = doneTopics.filter((t) => t.one_on_one_id === m.id);
          return `<article class="meeting">
            <header><b>${fmtDate(m.date)}</b> ${badge((TEMPLATES[m.template] || ['Notes'])[0])} ${m.mood ? `<span title="Mood ${m.mood}/5">${MOODS[m.mood]}</span>` : ''}
              <button class="link small right" data-act="editMeeting" data-id="${m.id}">Edit</button></header>
            ${discussed.length ? `<div class="small muted">Discussed: ${discussed.map((t) => esc(t.text)).join(' · ')}</div>` : ''}
            ${m.shared_notes ? `<div class="notes">${nl2br(m.shared_notes)}</div>` : ''}
            ${m.private_notes ? `<div class="notes private"><span class="lock">🔒 private</span>${nl2br(m.private_notes)}</div>` : ''}
          </article>`;
        }).join('') : empty('Your 1:1 history will show up here.')}
      </section>`;

    el._data = { meetings, topics, openTopics };
  }

  function topicRow(t, discussedOn) {
    return `<li><label><input type="checkbox" data-change="topicDone" data-id="${t.id}" ${t.discussed ? 'checked' : ''}> <span>${esc(t.text)}</span></label>
      ${t.added_by === 'them' ? badge('from them', 'info') : ''}${t.private ? '<span title="Private: hidden from share page">🔒</span>' : ''}
      ${t.discussed && discussedOn ? badge(fmtDate(discussedOn), 'muted') : ''}
      <button class="icon-btn" data-act="delTopic" data-id="${t.id}" title="Delete">✕</button></li>`;
  }

  function actionRow(a) {
    const overdue = !a.done && a.due_date && daysBetween(today(), a.due_date) < 0;
    return `<li><label><input type="checkbox" data-change="actionDone" data-id="${a.id}" ${a.done ? 'checked' : ''}> <span>${esc(a.text)}</span></label>
      ${badge(a.owner === 'me' ? 'Me' : 'Them', a.owner === 'me' ? 'info' : 'muted')}
      ${a.due_date ? badge(a.done ? fmtDate(a.due_date) : relDays(a.due_date), overdue ? 'bad' : 'muted') : ''}
      <button class="icon-btn" data-act="delAction" data-id="${a.id}" title="Delete">✕</button></li>`;
  }

  bind(el, {
    log: () => logModal(personId, null, el._data.openTopics, render),
    editMeeting: (b) => logModal(personId, el._data.meetings.find((m) => m.id === Number(b.dataset.id)), [], render),
    addTopic: async (form) => {
      await post('/api/topics', { person_id: personId, text: form.elements.text.value.trim(), private: form.elements.private.checked ? 1 : 0 });
      render();
    },
    topicDone: async (cb) => { await put(`/api/topics/${cb.dataset.id}`, { discussed: cb.checked ? 1 : 0 }); render(); },
    delTopic: async (b) => {
      // Completed topics are 1:1 history, so confirm before deleting one.
      const topic = el._data.topics.find((t) => t.id === Number(b.dataset.id));
      if (topic?.discussed && !(await confirmDialog('Delete this completed topic? It will also be removed from 1:1 history.'))) return;
      await del(`/api/topics/${b.dataset.id}`);
      render();
    },
    toggleDoneTopics: () => { state.showDoneTopics = !state.showDoneTopics; render(); },
    addAction: async (form) => {
      await post('/api/action_items', { person_id: personId, text: form.elements.text.value.trim(), owner: form.elements.owner.value, due_date: form.elements.due_date.value });
      render();
    },
    actionDone: async (cb) => { await put(`/api/action_items/${cb.dataset.id}`, { done: cb.checked ? 1 : 0 }); render(); },
    delAction: async (b) => { if (await confirmDialog('Delete this action item?')) { await del(`/api/action_items/${b.dataset.id}`); render(); } },
    toggleDone: () => { state.showDone = !state.showDone; render(); },
  });

  await render();
}

/** Team-wide 1:1 overview page. */
export default async function render(root) {
  await store.load();
  const d = await get('/api/dashboard');
  const all = await list('action_items', { done: 0 });
  const colors = personColors();
  const byPerson = Object.fromEntries(d.team.map((p) => [p.id, p]));

  root.innerHTML = `
    <header class="page-head"><div><h1>1:1s</h1><p class="muted">Pick someone to prep or log a 1:1. Agendas carry over until discussed.</p></div></header>
    ${d.team.length ? `<div class="people-grid">${[...d.team].sort((a, b) => a.days_until_due - b.days_until_due).map((p) => `
      <a class="card person-card who-surface ${colors.get(p.id) || ''}" href="#/people/${p.id}/one-on-ones">
        <div class="person-card-head"><span class="avatar">${esc(initials(p.name))}</span>
          <div><h3>${esc(p.name)}</h3><div class="muted small">Last: ${p.last_1on1 ? relDays(p.last_1on1) : 'never'}</div></div></div>
        <div>${p.days_until_due < 0 ? badge(`${-p.days_until_due}d overdue`, 'bad') : badge(`Due ${relDays(p.next_1on1_due)}`, p.days_until_due <= 1 ? 'warn' : 'muted')}
          ${p.open_topics ? badge(`${p.open_topics} agenda topic${p.open_topics > 1 ? 's' : ''}`, 'info') : ''}
          ${p.open_actions ? badge(`${p.open_actions} open action${p.open_actions > 1 ? 's' : ''}`) : ''}</div>
      </a>`).join('')}</div>` : `<div class="card">${empty('Add team members first.', '<a class="btn primary" href="#/team">Go to Team</a>')}</div>`}

    <section class="card">
      <h2>All open action items</h2>
      ${all.filter((a) => byPerson[a.person_id]).length ? `<div class="table-wrap"><table>
        <thead><tr><th>Action</th><th>Person</th><th>Owner</th><th>Due</th></tr></thead>
        <tbody>${all.filter((a) => byPerson[a.person_id]).map((a) => `<tr class="who-row ${colors.get(a.person_id) || ''}">
          <td>${esc(a.text)}</td><td><a href="#/people/${a.person_id}/one-on-ones">${personTag(byPerson[a.person_id].name)}</a></td>
          <td>${a.owner === 'me' ? 'Me' : 'Them'}</td>
          <td>${a.due_date ? badge(relDays(a.due_date), daysBetween(today(), a.due_date) < 0 ? 'bad' : 'muted') : '—'}</td></tr>`).join('')}</tbody>
      </table></div>` : empty('No open action items.')}
    </section>`;
}
