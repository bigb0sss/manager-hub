// Dashboard "Team KPIs" section: range filter, KPI tiles, and charts (each with a table view).
import { get, esc, bind, personClass } from '../lib.js';
import { COMPETENCIES } from '../lib.js';
import { lineChart, columnChart, barList, segmentedList, tallSegmented, heatmap, sparkline, tableHtml, bindTips, fmtWeek, hideTip } from '../charts.js';

// Chart colours (validated on the dark surface with the dataviz palette checker).
const C = {
  series: 'var(--viz-series)', good: 'var(--viz-good)', warn: 'var(--viz-warn)', bad: 'var(--viz-bad)', neutral: 'var(--viz-neutral)',
};
// Ramp and inks come from the active theme (app.css: --heat-*)
const HEAT = [1, 2, 3, 4, 5].map((i) => `var(--heat-${i})`);
const HEAT_INK = [1, 2, 3, 4, 5].map((i) => `var(--heat-ink-${i})`);
const SHORT = { communication: 'Comm', delivery: 'Delivery', technical: 'Tech', problem_solving: 'Problem', quality: 'Quality', ownership: 'Owner', collaboration: 'Collab', initiative: 'Initiative', adaptability: 'Adapt', mentoring: 'Mentor' };
const RANGES = [[4, '4 weeks'], [12, '12 weeks'], [26, '26 weeks']];

const first = (name) => name.replace(/\s*\(demo\)$/, '');
const person = (id) => `#/people/${id}`;

function delta(now, prev, { digits = 0, upIsGood = true, unit = '' } = {}) {
  if (now == null || prev == null) return '<span class="muted small">no prior data</span>';
  const d = now - prev;
  if (Math.abs(d) < (digits ? 0.05 : 0.5)) return '<span class="muted small">→ flat vs prior period</span>';
  const good = (d > 0) === upIsGood;
  return `<span class="small ${good ? 'text-good' : 'text-bad'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(digits)}${unit} <span class="muted">vs prior period</span></span>`;
}

function statTile({ label, value, sub, spark, href }) {
  return `<a class="tile kpi-tile" ${href ? `href="${href}"` : ''}>
    <div class="tile-label">${esc(label)}</div>
    <div class="kpi-main"><div class="kpi-value">${value}</div>${spark || ''}</div>
    <div>${sub}</div></a>`;
}

/** Card with a chart/table toggle. */
const card = (id, title, subtitle, wide = false) => `
  <section class="card viz-card ${wide ? 'wide' : ''}" data-card="${id}">
    <div class="viz-head"><div><h2>${esc(title)}</h2><p class="muted small">${subtitle}</p></div>
      <button class="btn small ghost" data-act="toggleTable" data-id="${id}" aria-pressed="false">Table</button></div>
    <div class="viz-body" data-chart="${id}"></div>
    <div class="viz-tablebody" data-table="${id}" hidden></div>
  </section>`;

export async function renderKpis(host) {
  bindTips();
  const state = { weeks: Number(localStorage.getItem('mh-kpi-weeks')) || 12, data: null };

  host.innerHTML = `
    <div class="section-head" id="kpis">
      <h2 class="section-title-sm">Team KPIs</h2>
      <div class="range" role="group" aria-label="Time range">${RANGES.map(([w, l]) => `<button data-act="range" data-weeks="${w}">${l}</button>`).join('')}</div>
    </div>
    <div class="kpi-content"></div>`;
  const content = host.querySelector('.kpi-content');

  const charts = {
    mood: {
      draw: (el, d) => lineChart(el, { points: d.weekly.map((w) => ({ x: w.week, y: w.mood, n: w.mood_n })), yMin: 1, yMax: 5, yTicks: [1, 2, 3, 4, 5], label: 'Avg mood' }),
      table: (d) => [['Week of', 'Avg mood', '1:1s rated', '1:1s logged'], d.weekly.map((w) => [fmtWeek(w.week), w.mood ?? '—', w.mood_n, w.one_on_ones])],
    },
    wins: {
      draw: (el, d) => columnChart(el, {
        label: 'Wins and praise logged per week',
        points: d.weekly.map((w) => ({ x: w.week, value: w.wins, tip: [{ value: String(w.wins), label: 'wins & praise', color: C.series }, { value: String(w.constructive), label: 'constructive' }] })),
      }),
      table: (d) => [['Week of', 'Wins & praise', 'Constructive'], d.weekly.map((w) => [fmtWeek(w.week), w.wins, w.constructive])],
    },
    cadence: {
      draw: (el, d) => barList(el, {
        label: '1:1 cadence adherence by person', max: 100, ref: { value: 80, label: 'Target 80%' },
        rows: d.adherence.map((a) => {
          const status = a.pct < 50 ? 'bad' : a.pct < 80 ? 'warn' : null;
          return { name: first(a.name), who: personClass(a.id), href: `${person(a.id)}/one-on-ones`, value: a.pct, figure: `${a.pct}%`, status,
            color: status === 'bad' ? C.bad : status === 'warn' ? C.warn : C.series,
            tip: [{ value: `${a.pct}%`, label: 'of expected 1:1s held' }, { value: `${a.held} / ${a.expected}`, label: `held / expected (every ${a.cadence}d)` }] };
        }),
      }),
      table: (d) => [['Person', 'Held', 'Expected', 'Adherence', 'Counting since'], d.adherence.map((a) => [a.name, a.held, a.expected, `${a.pct}%`, a.since]), d.adherence],
    },
    recognition: {
      draw: (el, d) => {
        const target = d.constants.recognition_target;
        const max = Math.max(target * 1.5, ...d.recognition.map((r) => r.days || 0));
        barList(el, {
          label: 'Days since public recognition', max, ref: { value: target, label: `${target / 7}-week target` },
          rows: [...d.recognition].sort((a, b) => (b.days ?? 1e9) - (a.days ?? 1e9)).map((r) => {
            const over = r.days == null || r.days > target;
            return { name: first(r.name), who: personClass(r.id), href: `${person(r.id)}/feedback`, value: r.days, color: over ? C.warn : C.series,
              status: over ? 'warn' : null, figure: r.days == null ? 'never' : `${r.days}d`,
              tip: [{ value: r.days == null ? 'Never' : `${r.days} days`, label: 'since last public recognition' }] };
          }),
        });
      },
      table: (d) => [['Person', 'Last recognized', 'Days since'], d.recognition.map((r) => [r.name, r.last || 'never', r.days ?? '—']), d.recognition],
    },
    promo: {
      draw: (el, d) => {
        if (!d.promotion.length) { el.innerHTML = '<p class="muted">No promotion candidates. Set a target level on a person\'s Promotion tab.</p>'; return; }
        segmentedList(el, {
          label: 'Promotion readiness',
          legend: [{ name: 'Demonstrating', color: C.good }, { name: 'Developing', color: C.warn }, { name: 'Not started', color: C.neutral }],
          rows: d.promotion.map((p) => {
            const pct = p.total ? Math.round((p.demonstrating / p.total) * 100) : 0;
            return { name: first(p.name), who: personClass(p.id), sub: `→ ${p.target}${p.target_title ? ' · ' + p.target_title : ''}`, href: `${person(p.id)}/promotion`, figure: `${pct}%`,
              parts: [{ value: p.demonstrating, color: C.good }, { value: p.developing, color: C.warn }, { value: p.not_started, color: C.neutral }],
              tip: [{ value: `${pct}%`, label: 'ready' }, { value: String(p.demonstrating), label: 'demonstrating', color: C.good },
                { value: String(p.developing), label: 'developing', color: C.warn }, { value: String(p.not_started), label: 'not started', color: C.neutral }] };
          }),
        });
      },
      table: (d) => [['Person', 'Target', 'Demonstrating', 'Developing', 'Not started', 'Ready'], d.promotion.map((p) => [p.name, p.target, p.demonstrating, p.developing, p.not_started, `${p.total ? Math.round((p.demonstrating / p.total) * 100) : 0}%`]), d.promotion],
    },
    goals: {
      draw: (el, d) => {
        const g = d.goals;
        el.innerHTML = '<div class="goal-split"></div><div class="goal-avg"></div>';
        tallSegmented(el.querySelector('.goal-split'), {
          label: 'Goals by status',
          parts: [
            { name: 'Done', value: g.done, color: C.neutral, ink: 'var(--viz-ink-neutral)' },
            { name: 'On track', value: g.on_track, color: C.good, ink: 'var(--viz-ink-good)' },
            { name: 'At risk', value: g.at_risk, color: C.warn, ink: 'var(--viz-ink-warn)' },
            { name: 'Off track', value: g.off_track, color: C.bad, ink: 'var(--viz-ink-bad)' },
          ],
        });
        const avg = d.headline.goals.avg_progress;
        el.querySelector('.goal-avg').innerHTML = avg == null ? '' : `<div class="meter-row"><span>Average progress of open goals</span>
          <div class="bl-track"><span class="bl-bar" style="width:${avg}%;background:${C.series}"></span></div><b>${avg}%</b></div>`;
      },
      table: (d) => [['Status', 'Goals'], [['Done', d.goals.done], ['On track', d.goals.on_track], ['At risk', d.goals.at_risk], ['Off track', d.goals.off_track]]],
    },
    competencies: {
      draw: (el, d) => heatmap(el, {
        label: 'Competency ratings by person', ramp: HEAT, inks: HEAT_INK,
        cols: COMPETENCIES.map(([key, full]) => ({ key, full, short: SHORT[key] })),
        rows: d.competencies.map((p) => ({ name: first(p.name), who: personClass(p.id), href: person(p.id), cells: COMPETENCIES.map(([k]) => p.scores[k]) })),
      }),
      table: (d) => [['Person', ...COMPETENCIES.map(([, l]) => l)], d.competencies.map((p) => [p.name, ...COMPETENCIES.map(([k]) => p.scores[k] ?? '—')]), d.competencies],
    },
    workload: {
      draw: (el, d) => {
        const cap = d.constants.capacity;
        barList(el, {
          label: 'Open work vs capacity', max: Math.max(cap * 1.3, ...d.workload.map((w) => w.points)), ref: { value: cap, label: `Capacity ${cap} pts` },
          rows: d.workload.map((w) => {
            const status = w.points > cap ? 'bad' : w.points >= cap * 0.8 ? 'warn' : null;
            return { name: first(w.name), who: personClass(w.id), href: `${person(w.id)}/work`, value: w.points, figure: `${w.points} pts`, status,
              color: status === 'bad' ? C.bad : status === 'warn' ? C.warn : C.series,
              tip: [{ value: `${w.points} pts`, label: 'open effort' }, { value: String(w.items), label: 'open items' }, ...(w.blocked ? [{ value: String(w.blocked), label: 'blocked' }] : [])] };
          }),
        });
      },
      table: (d) => [['Person', 'Open points', 'Open items', 'Blocked'], d.workload.map((w) => [w.name, w.points, w.items, w.blocked]), d.workload],
    },
  };

  function drawAll() {
    const d = state.data;
    if (!d) return;
    for (const [id, c] of Object.entries(charts)) {
      const el = content.querySelector(`[data-chart="${id}"]`);
      if (el && !el.hidden) c.draw(el, d);
    }
  }

  async function load() {
    content.classList.add('refreshing'); // hold previous render while refetching
    host.querySelectorAll('[data-act=range]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.weeks) === state.weeks)));
    const d = await get(`/api/kpis?weeks=${state.weeks}`);
    state.data = d;
    const h = d.headline;
    const moodSeries = d.weekly.map((w) => w.mood);
    const winSeries = d.weekly.map((w) => w.wins);
    const oneSeries = d.weekly.map((w) => w.one_on_ones);
    content.innerHTML = `
      <section class="tiles kpi-tiles">
        ${statTile({ label: 'Team mood (last 4 weeks)', href: '#/one-on-ones', value: h.mood.value == null ? '—' : `${h.mood.value.toFixed(1)}<small>/5</small>`, spark: sparkline(moodSeries), sub: delta(h.mood.value, h.mood.previous, { digits: 1 }) })}
        ${statTile({ label: '1:1 cadence kept', href: '#/one-on-ones', value: h.adherence.value == null ? '—' : `${h.adherence.value}%`, spark: sparkline(oneSeries), sub: `<span class="muted small">${h.adherence.held} of ${h.adherence.expected} expected · ${d.weeks} wks</span>` })}
        ${statTile({ label: 'Wins logged (30 days)', href: '#/feedback', value: String(h.wins.value), spark: sparkline(winSeries), sub: delta(h.wins.value, h.wins.previous) })}
        ${statTile({ label: 'Goals on track or done', href: '#/goals', value: h.goals.on_track_pct == null ? '—' : `${h.goals.on_track_pct}%`, sub: `<span class="muted small">${h.goals.total} goals · avg progress ${h.goals.avg_progress ?? '—'}%</span>` })}
      </section>
      <div class="viz-grid">
        ${card('mood', 'Team mood trend', `Average 1:1 mood per week (1–5), each person weighted equally, last ${d.weeks} weeks`)}
        ${card('wins', 'Wins & praise logged', `Positive entries in the wins log per week, last ${d.weeks} weeks`)}
        ${card('cadence', '1:1 cadence by person', `Share of expected 1:1s actually held, last ${d.weeks} weeks`)}
        ${card('recognition', 'Days since public recognition', 'Longest gap first. Aim to recognize everyone at least every 6 weeks')}
        ${card('promo', 'Promotion readiness', 'Next-level checklist status per candidate')}
        ${card('goals', 'Goal health', 'All goals (team + individual) by status')}
        ${card('competencies', 'Competency heatmap', 'Working-style ratings per person. Spot team-wide strengths and gaps', true)}
        ${card('workload', 'Workload vs capacity', 'Open effort points per person (excludes done work)', true)}
      </div>`;
    drawAll();
    content.classList.remove('refreshing');
  }

  bind(host, {
    range: (b) => { state.weeks = Number(b.dataset.weeks); localStorage.setItem('mh-kpi-weeks', String(state.weeks)); load(); },
    toggleTable: (b) => {
      const id = b.dataset.id;
      const chartEl = content.querySelector(`[data-chart="${id}"]`);
      const tableEl = content.querySelector(`[data-table="${id}"]`);
      const showTable = tableEl.hidden;
      if (showTable) { const [h, rows, people = []] = charts[id].table(state.data); tableEl.innerHTML = tableHtml(h, rows, people.map((p) => personClass(p.id))); }
      tableEl.hidden = !showTable; chartEl.hidden = showTable;
      b.textContent = showTable ? 'Chart' : 'Table';
      b.setAttribute('aria-pressed', String(showTable));
      if (!showTable) charts[id].draw(chartEl, state.data);
      hideTip();
    },
  });

  // Redraw on resize (charts are sized to their cards); stop when the view is gone.
  let t;
  const onResize = () => {
    if (!host.isConnected) { window.removeEventListener('resize', onResize); return; }
    clearTimeout(t); t = setTimeout(drawAll, 150);
  };
  window.addEventListener('resize', onResize);

  await load();
}
