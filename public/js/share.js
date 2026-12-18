// Report-facing page (/s/<token>). Shows only data the manager chose to share.
import { api, esc, initials, bind, badge, progress, fmtDate, relDays, nl2br, LABELS, toast, today, daysBetween } from './lib.js';

const token = location.pathname.split('/').filter(Boolean)[1] || '';
const base = `/api/share/${encodeURIComponent(token)}`;
const app = document.getElementById('app');

async function render() {
  let d;
  try {
    d = await api('GET', base);
  } catch (e) {
    app.innerHTML = `<div class="card share-error"><h1>Link unavailable</h1><p class="muted">${esc(e.message)}</p></div>`;
    return;
  }
  app.className = `share person-scope ${d.person.color || ''}`;
  const first = d.person.name.split(' ')[0];
  document.title = `${d.person.name}: 1:1 space`;
  const mine = d.goals.filter((g) => g.person_id);
  const team = d.goals.filter((g) => !g.person_id);
  const openActions = d.actions.filter((a) => !a.done);
  const doneActions = d.actions.filter((a) => a.done);

  const goalHtml = (g) => `<article class="goal ${g.person_id ? 'who-surface' : 'team-goal'}">
    <div class="goal-head"><div><h3>${esc(g.title)}</h3>
      <div class="goal-meta">${badge(LABELS.goalStatus[g.status] || g.status, LABELS.goalTone[g.status])}${g.period ? badge(g.period) : ''}${g.due_date ? ` <span class="muted small">due ${fmtDate(g.due_date)}</span>` : ''}</div></div></div>
    <div class="goal-progress">${progress(g.progress)}<b>${g.progress || 0}%</b></div>
    ${g.description ? `<div class="notes small">${nl2br(g.description)}</div>` : ''}
  </article>`;

  const promoHtml = () => {
    if (!d.promo) return '';
    const crit = d.promo.criteria;
    const cats = [...new Set(crit.map((c) => c.category))];
    const demo = crit.filter((c) => c.status === 'demonstrating').length;
    return `<section class="card">
      <h2>Growth toward ${esc(d.person.target_level?.name || '')}${d.person.target_level?.title ? ` · ${esc(d.person.target_level.title)}` : ''}</h2>
      <p class="muted small">${demo} of ${crit.length} expectations consistently demonstrated. Let's keep talking about these in our 1:1s.</p>
      ${progress(crit.length ? (demo / crit.length) * 100 : 0, 'good')}
      ${cats.map((cat) => `<h3>${esc(cat)}</h3><ul class="plain">${crit.filter((c) => c.category === cat).map((c) =>
        `<li>${c.status === 'demonstrating' ? '✅' : c.status === 'developing' ? '🟡' : '⬜'} ${esc(c.text)}</li>`).join('')}</ul>`).join('')}
    </section>`;
  };

  app.innerHTML = `
    <header class="share-head">
      <div class="brand"><span class="logo">M</span> 1:1 space</div>
      <div class="share-hello who-surface"><span class="avatar lg" aria-hidden="true">${esc(initials(d.person.name))}</span>
        <div><h1>Hi ${esc(first)} 👋</h1>
          <p class="muted">This is our shared space for 1:1s. Add topics any time and I'll see them before we meet.</p></div></div>
    </header>

    <div class="grid-2">
      <section class="card">
        <h2>Next 1:1 agenda</h2>
        ${d.topics.length ? `<ul class="plain rows">${d.topics.map((t) => `<li><span>${esc(t.text)}</span>${t.added_by === 'them' ? badge('you added', 'info') : badge('from your manager')}</li>`).join('')}</ul>`
          : '<p class="muted">Nothing on the agenda yet.</p>'}
        <form class="inline-form" data-submit="topic">
          <input name="text" maxlength="1000" placeholder="Something you want to discuss…" required>
          <button class="btn primary">Add topic</button>
        </form>
      </section>
      <section class="card">
        <h2>Action items</h2>
        ${openActions.length ? `<ul class="checklist">${openActions.map((a) => {
          const overdue = a.due_date && daysBetween(today(), a.due_date) < 0;
          return `<li><label>${a.owner === 'them'
            ? `<input type="checkbox" data-change="done" data-id="${a.id}">`
            : '<input type="checkbox" disabled title="Your manager owns this one">'} <span>${esc(a.text)}</span></label>
            ${badge(a.owner === 'them' ? 'You' : 'Manager', a.owner === 'them' ? 'info' : 'muted')}
            ${a.due_date ? badge(relDays(a.due_date), overdue ? 'bad' : 'muted') : ''}</li>`;
        }).join('')}</ul>` : '<p class="muted">No open action items.</p>'}
        ${doneActions.length ? `<details class="small"><summary>Recently completed (${doneActions.length})</summary><ul class="checklist done">${doneActions.map((a) =>
          `<li><label>${a.owner === 'them' ? `<input type="checkbox" checked data-change="done" data-id="${a.id}">` : '<input type="checkbox" checked disabled>'} <span>${esc(a.text)}</span></label></li>`).join('')}</ul></details>` : ''}
      </section>
    </div>

    ${mine.length || team.length ? `<section class="card">
      <h2>Goals</h2>
      ${mine.length ? mine.map(goalHtml).join('') : '<p class="muted">No individual goals shared yet.</p>'}
      ${team.length ? `<h3>Team goals</h3>${team.map(goalHtml).join('')}` : ''}
    </section>` : ''}

    ${promoHtml()}

    <section class="card">
      <h2>1:1 notes</h2>
      ${d.meetings.length ? d.meetings.map((m) => `<article class="meeting"><header><b>${fmtDate(m.date)}</b></header><div class="notes">${nl2br(m.shared_notes)}</div></article>`).join('')
        : '<p class="muted">Shared notes from our 1:1s will appear here.</p>'}
    </section>
    <p class="muted small center">Private link. Please don't forward it.</p>`;
}

bind(app, {
  topic: async (form) => {
    await api('POST', `${base}/topics`, { text: form.elements.text.value.trim() });
    toast('Topic added');
    render();
  },
  done: async (cb) => {
    await api('PUT', `${base}/actions/${cb.dataset.id}`, { done: cb.checked });
    render();
  },
});

render();
