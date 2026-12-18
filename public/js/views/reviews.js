import { list, post, put, del, esc, bind, formModal, badge, fmtDate, store, empty, LABELS, opts, toast, nl2br, initials, addDays, today, personColors, personTag } from '../lib.js';

// Key = `${performance}${potential}` with 1 = low, 2 = moderate, 3 = high.
export const BOXES = {
  13: { name: 'Rough diamond', tone: 'warn', action: 'High potential not yet showing in results. Diagnose blockers or fit, clarify expectations, coach closely.' },
  23: { name: 'Future star', tone: 'good', action: 'Stretch assignments and mentoring to turn potential into consistent results.' },
  33: { name: 'Star', tone: 'best', action: 'Retain: expand scope, increase visibility, plan the promotion, check comp.' },
  12: { name: 'Inconsistent player', tone: 'warn', action: 'Find the root cause. Set clear short-term goals and check in often.' },
  22: { name: 'Core player', tone: 'ok', action: 'Build on strengths with targeted growth goals. The backbone of the team.' },
  32: { name: 'High performer', tone: 'good', action: 'Recognize and reward. Build the skills needed for next-level scope.' },
  11: { name: 'Underperformer', tone: 'bad', action: 'Clear improvement plan with measurable expectations and a timeline. Revisit role fit.' },
  21: { name: 'Effective contributor', tone: 'ok', action: 'Keep engaged. Recognize their reliability and find out what motivates them.' },
  31: { name: 'Trusted professional', tone: 'good', action: 'Recognize their expertise. Use them as a mentor or domain owner.' },
};
export const PERF = { 1: 'Low: below expectations for level', 2: 'Moderate: meets expectations', 3: 'High: consistently exceeds' };
export const POT = { 1: 'Low: well placed in current scope', 2: 'Moderate: can grow into a bigger role', 3: 'High: ready for much larger scope soon' };
export const boxOf = (r) => (r && r.performance && r.potential ? BOXES[`${r.performance}${r.potential}`] : null);

function chip(p, r, cls) {
  return `<span class="chip ${cls}" draggable="true" data-pid="${p.id}" data-act="rate" title="Drag to place · click to edit">
    <span class="avatar xs">${esc(initials(p.name))}</span>${esc(p.name.split(' ')[0])}${r && r.stage ? ` <i class="stage-dot ${r.stage}" title="${esc(LABELS.stage[r.stage])}"></i>` : ''}</span>`;
}

async function evidenceHtml(person, cycle) {
  const from = cycle.start_date || addDays(today(), -180);
  const to = cycle.end_date || today();
  const [wins, goals, meetings] = await Promise.all([
    list('feedback', { person_id: person.id }),
    list('goals', { person_id: person.id }),
    list('one_on_ones', { person_id: person.id }),
  ]);
  const inRange = (d) => d && d >= from && d <= to;
  const w = wins.filter((x) => inRange(x.date));
  const moods = meetings.filter((m) => inRange(m.date) && m.mood).map((m) => m.mood);
  const avgMood = moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : null;
  return `<details class="callout" open><summary><b>Evidence ${fmtDate(from)} – ${fmtDate(to)}</b></summary>
    <div class="small">
      <p><b>${w.filter((x) => x.kind !== 'constructive').length}</b> wins/praise · <b>${w.filter((x) => x.kind === 'constructive').length}</b> constructive ·
        ${goals.length} goals (${goals.filter((g) => g.status === 'done').length} done, ${goals.filter((g) => ['at_risk', 'off_track'].includes(g.status)).length} at risk) ·
        ${meetings.filter((m) => inRange(m.date)).length} 1:1s${avgMood ? ` · avg mood ${avgMood}/5` : ''}</p>
      ${w.length ? `<ul>${w.slice(0, 8).map((x) => `<li>${badge(LABELS.feedbackKind[x.kind], LABELS.feedbackTone[x.kind])} ${esc(x.text)}</li>`).join('')}</ul>` : '<p class="muted">No wins or feedback logged in this window.</p>'}
    </div></details>`;
}

async function openRatingModal({ cycle, person, rating, onSaved }) {
  const intro = await evidenceHtml(person, cycle);
  formModal({
    title: `${person.name}: ${cycle.name}`,
    personId: person.id,
    intro,
    fields: [
      { name: 'performance', label: 'Performance', type: 'select', options: [['', 'Not rated'], ...opts(PERF)] },
      { name: 'potential', label: 'Potential', type: 'select', options: [['', 'Not rated'], ...opts(POT)] },
      { name: 'stage', label: 'Review stage', type: 'select', options: opts(LABELS.stage) },
      { type: 'heading', label: '' },
      { name: 'summary', label: 'Summary', type: 'textarea', rows: 3, wide: true },
      { name: 'strengths', label: 'Strengths', type: 'textarea', rows: 3 },
      { name: 'growth_areas', label: 'Growth areas', type: 'textarea', rows: 3 },
      { name: 'action_plan', label: 'Action plan', type: 'textarea', rows: 3, wide: true, help: 'Leave blank to use the suggested plan for the box' },
      { name: 'calibration_notes', label: '🔒 Calibration notes', type: 'textarea', rows: 2, wide: true },
    ],
    values: rating || { stage: 'not_started' },
    onSubmit: async (data) => {
      const box = BOXES[`${data.performance}${data.potential}`];
      if (!data.action_plan && box) data.action_plan = box.action;
      await post('/api/ratings', { cycle_id: cycle.id, person_id: person.id, ...data });
      toast('Saved');
      onSaved();
    },
  });
}

function cycleModal(cycle, onSaved) {
  const y = new Date().getFullYear();
  formModal({
    title: cycle ? 'Edit review cycle' : 'New review cycle',
    wide: false,
    fields: [
      { name: 'name', label: 'Name', required: true, placeholder: `H2 ${y}` },
      { name: 'start_date', label: 'Period start', type: 'date' },
      { name: 'end_date', label: 'Period end / due', type: 'date' },
      { name: 'status', label: 'Status', type: 'select', options: [['open', 'Open'], ['closed', 'Closed']] },
    ],
    values: cycle || { status: 'open' },
    onSubmit: async (data) => {
      const row = cycle ? await put(`/api/review_cycles/${cycle.id}`, data) : await post('/api/review_cycles', data);
      onSaved(row.id);
    },
    onDelete: cycle ? async () => { await del(`/api/review_cycles/${cycle.id}`); onSaved(null); } : null,
  });
}

export default async function page(root) {
  const state = { cycleId: null };

  async function render() {
    await store.load();
    const cycles = await list('review_cycles');
    if (!state.cycleId || !cycles.find((c) => c.id === state.cycleId)) state.cycleId = (cycles.find((c) => c.status === 'open') || cycles[0] || {}).id || null;
    const cycle = cycles.find((c) => c.id === state.cycleId);
    const ratings = cycle ? await list('ratings', { cycle_id: cycle.id }) : [];
    const people = store.active();
    const ratingOf = (pid) => ratings.find((r) => r.person_id === pid);
    root._ctx = { cycle, people, ratingOf };

    const head = `
      <header class="page-head">
        <div><h1>Performance reviews</h1><p class="muted">9-box: performance (what and how they delivered) × potential (ability to grow into bigger scope).</p></div>
        <div class="actions">
          ${cycles.length ? `<select data-change="cycle">${cycles.map((c) => `<option value="${c.id}" ${c.id === state.cycleId ? 'selected' : ''}>${esc(c.name)}${c.status === 'closed' ? ' (closed)' : ''}</option>`).join('')}</select>
            <button class="btn ghost" data-act="editCycle">Edit cycle</button>` : ''}
          <button class="btn primary" data-act="newCycle">+ New cycle</button>
        </div>
      </header>`;

    if (!cycle) {
      root.innerHTML = `${head}<div class="card">${empty('Create a review cycle (e.g. "H2 2026") to start placing your team on the 9-box.', '<button class="btn primary" data-act="newCycle">+ New cycle</button>')}</div>`;
      return;
    }

    const colors = personColors();
    const unplaced = people.filter((p) => !boxOf(ratingOf(p.id)));
    const grid = [3, 2, 1].map((pot) => [1, 2, 3].map((perf) => {
      const b = BOXES[`${perf}${pot}`];
      const inBox = people.filter((p) => { const r = ratingOf(p.id); return r && r.performance === perf && r.potential === pot; });
      return `<div class="box ${b.tone}" data-box="${perf}${pot}">
        <div class="box-name">${b.name}</div>
        <div class="box-chips">${inBox.map((p) => chip(p, ratingOf(p.id), colors.get(p.id))).join('')}</div>
      </div>`;
    }).join('')).join('');

    root.innerHTML = `${head}
      <div class="ninebox-wrap card">
        <div class="ninebox">
          <div class="axis-y"><span>Potential →</span></div>
          <div class="axis-y-labels"><span>High</span><span>Moderate</span><span>Low</span></div>
          <div class="grid9">${grid}</div>
          <div></div><div></div>
          <div class="axis-x-labels"><span>Low</span><span>Moderate</span><span>High</span></div>
          <div></div><div></div>
          <div class="axis-x"><span>Performance →</span></div>
        </div>
        <div class="tray" data-box="">
          <div class="small muted">Not placed yet: drag onto the grid</div>
          <div class="box-chips">${unplaced.map((p) => chip(p, ratingOf(p.id), colors.get(p.id))).join('') || '<span class="muted small">Everyone is placed 🎉</span>'}</div>
        </div>
      </div>

      <section class="card">
        <h2>Review progress</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Person</th><th>Box</th><th>Stage</th><th>Summary</th><th></th></tr></thead>
          <tbody>${people.map((p) => {
            const r = ratingOf(p.id);
            const b = boxOf(r);
            return `<tr class="who-row ${colors.get(p.id)}">
              <td><a href="#/people/${p.id}/reviews">${personTag(p.name)}</a></td>
              <td>${b ? badge(b.name, b.tone) : '<span class="muted">—</span>'}</td>
              <td><select data-change="stage" data-pid="${p.id}">${opts(LABELS.stage).map(([k, v]) => `<option value="${k}" ${(r?.stage || 'not_started') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
              <td class="small">${esc((r?.summary || '').slice(0, 120))}${(r?.summary || '').length > 120 ? '…' : ''}</td>
              <td><button class="btn small" data-act="rate" data-pid="${p.id}">Open</button></td></tr>`;
          }).join('')}</tbody>
        </table></div>
      </section>

      <details class="card">
        <summary><b>Rating rubric & suggested actions</b></summary>
        <div class="grid-2">
          <div><h3>Performance</h3><ul>${Object.values(PERF).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            <h3>Potential</h3><ul>${Object.values(POT).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            <p class="small muted">Tip: rate performance on evidence for the period (wins log, goals). Rate potential on how they handle growing scope, learning speed and aspirations. Keep the two separate.</p></div>
          <div><h3>Boxes</h3><ul class="plain">${Object.values(BOXES).map((b) => `<li>${badge(b.name, b.tone)} ${esc(b.action)}</li>`).join('')}</ul></div>
        </div>
      </details>`;
  }

  // Drag & drop placement
  let dragPid = null;
  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    dragPid = Number(c.dataset.pid);
    e.dataTransfer.setData('text/plain', String(dragPid));
    e.dataTransfer.effectAllowed = 'move';
  });
  root.addEventListener('dragover', (e) => {
    const box = e.target.closest('[data-box]');
    if (!box || dragPid == null) return;
    e.preventDefault();
    root.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over'));
    box.classList.add('drag-over');
  });
  root.addEventListener('dragleave', (e) => {
    const box = e.target.closest('[data-box]');
    if (box && !box.contains(e.relatedTarget)) box.classList.remove('drag-over');
  });
  root.addEventListener('drop', async (e) => {
    const box = e.target.closest('[data-box]');
    if (!box || dragPid == null) return;
    e.preventDefault();
    const key = box.dataset.box;
    const pid = dragPid;
    dragPid = null;
    const { cycle, ratingOf } = root._ctx;
    const existing = ratingOf(pid);
    const body = { cycle_id: cycle.id, person_id: pid, performance: key ? Number(key[0]) : null, potential: key ? Number(key[1]) : null };
    if (key && (!existing || !existing.action_plan)) body.action_plan = BOXES[key].action;
    try { await post('/api/ratings', body); } catch (err) { toast(err.message, 'bad'); }
    render();
  });
  root.addEventListener('dragend', () => { dragPid = null; root.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over')); });

  bind(root, {
    cycle: (s) => { state.cycleId = Number(s.value); render(); },
    newCycle: () => cycleModal(null, (id) => { state.cycleId = id; render(); }),
    editCycle: () => cycleModal(root._ctx.cycle, (id) => { state.cycleId = id; render(); }),
    stage: async (s) => {
      await post('/api/ratings', { cycle_id: root._ctx.cycle.id, person_id: Number(s.dataset.pid), stage: s.value });
      toast('Stage updated');
      render();
    },
    rate: (el) => {
      const pid = Number(el.dataset.pid);
      const { cycle, people, ratingOf } = root._ctx;
      openRatingModal({ cycle, person: people.find((p) => p.id === pid), rating: ratingOf(pid), onSaved: render });
    },
  });
  await render();
}

/** Rating history for one person (person tab). */
export async function reviewHistoryPanel(el, personId) {
  const [cycles, ratings] = await Promise.all([list('review_cycles'), list('ratings', { person_id: personId })]);
  const rows = ratings
    .map((r) => ({ ...r, cycle: cycles.find((c) => c.id === r.cycle_id) }))
    .filter((r) => r.cycle)
    .sort((a, b) => String(b.cycle.start_date || b.cycle.created_at).localeCompare(String(a.cycle.start_date || a.cycle.created_at)));
  el.innerHTML = rows.length ? rows.map((r, i) => {
    const b = boxOf(r);
    const prev = boxOf(rows[i + 1]);
    return `<section class="card">
      <h2>${esc(r.cycle.name)} ${b ? badge(b.name, b.tone) : badge('Not placed')} ${badge(LABELS.stage[r.stage] || r.stage)}
        ${prev && b && prev !== b ? `<span class="muted small">from ${esc(prev.name)}</span>` : ''}</h2>
      <p class="small muted">Performance: ${esc(PERF[r.performance] || '—')} · Potential: ${esc(POT[r.potential] || '—')}</p>
      <dl class="details">
        ${r.summary ? `<dt>Summary</dt><dd>${nl2br(r.summary)}</dd>` : ''}
        ${r.strengths ? `<dt>Strengths</dt><dd>${nl2br(r.strengths)}</dd>` : ''}
        ${r.growth_areas ? `<dt>Growth areas</dt><dd>${nl2br(r.growth_areas)}</dd>` : ''}
        ${r.action_plan ? `<dt>Action plan</dt><dd>${nl2br(r.action_plan)}</dd>` : ''}
        ${r.calibration_notes ? `<dt>🔒 Calibration</dt><dd>${nl2br(r.calibration_notes)}</dd>` : ''}
      </dl>
    </section>`;
  }).join('') : `<div class="card">${empty('No reviews yet.', '<a class="btn" href="#/reviews">Open the 9-box</a>')}</div>`;
}
