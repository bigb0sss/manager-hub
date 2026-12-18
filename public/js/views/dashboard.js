// Dashboard: team scorecard, who to start with, a card and a signal row per person, KPI charts on demand.
import { get, esc, fmtDate, badge, progress, empty, bind, LABELS, MOODS, initials, store, personColors } from '../lib.js';
import { openFeedbackModal } from './feedback.js';
import { renderKpis } from './kpis.js';

const MAX_CARDS = 6; // bigger teams get the signal table only
const SHOWN = 3; // issues shown before "+N more"
const CADENCE_TARGET = 80;

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; };
const short = (name) => String(name ?? '').replace(/ \(demo\)/g, '');
const dueText = (n) => (n < 0 ? `${-n}d overdue` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n}d`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const readiness = (p) => (p.promo?.total ? Math.round((p.promo.demonstrating / p.promo.total) * 100) : null);
const personUrl = (p, tab) => `#/people/${p.id}${tab ? `/${tab}` : ''}`;

function scoreBox({ label, value, sub, status, tone, href }) {
  return `<a class="card dash-score" href="${href}">
    <span class="dash-label">${esc(label)}</span><b>${esc(value)}</b>
    <span class="muted small">${esc(sub)}</span>${badge(status, tone)}</a>`;
}

function barRow({ label, value, total, tone = '', href }) {
  return `<a class="dash-line" href="${href}"><span>${esc(label)}</span>${progress(total ? Math.round((value / total) * 100) : 0, value ? tone : '')}<b>${value}</b></a>`;
}

/** The seven boxes at the top: four scores, then three breakdowns. */
function scorecard(d, k) {
  const { adherence, goals, wins } = k.headline;
  const s = d.summary;
  const g = k.goals;
  const n = d.team.length;

  const cadence = adherence.value == null ? ['No data yet', 'muted']
    : adherence.value < CADENCE_TARGET ? [`Below ${CADENCE_TARGET}% target`, 'warn'] : ['On target', 'good'];
  const goalState = !goals.total ? ['No goals yet', 'muted']
    : g.off_track ? [`${g.off_track} off track`, 'bad']
      : g.at_risk ? [`${g.at_risk} at risk`, 'warn'] : ['None at risk', 'good'];
  const capacity = s.overloaded ? [`${s.overloaded} overloaded`, 'bad'] : ['No one overloaded', 'good'];
  const winState = !wins.value && !wins.previous ? ['None logged', 'muted']
    : wins.value >= wins.previous ? ['Up or steady', 'good'] : ['Down', 'warn'];

  const stages = Object.fromEntries((d.cycle_stages || []).map((x) => [x.stage, x.n]));
  // Someone without a rating in this cycle hasn't started.
  stages.not_started = n - Object.entries(stages).reduce((sum, [key, v]) => (key === 'not_started' ? sum : sum + v), 0);
  const always = ['self_review', 'manager_draft', 'calibrated', 'delivered'];
  const stageRows = Object.entries(LABELS.stage).filter(([key]) => always.includes(key) || stages[key] > 0);

  return `<section class="dash-scorecard" aria-label="Team scorecard">
    <div class="dash-scores">
      ${scoreBox({ label: '1:1 cadence, 12 weeks', value: adherence.value == null ? '—' : `${adherence.value}%`, sub: `${adherence.held} of ${adherence.expected} held`, status: cadence[0], tone: cadence[1], href: '#/one-on-ones' })}
      ${scoreBox({ label: 'Goals on track or done', value: goals.on_track_pct == null ? '—' : `${goals.on_track_pct}%`, sub: plural(goals.total, 'goal'), status: goalState[0], tone: goalState[1], href: '#/goals' })}
      ${scoreBox({ label: 'Team capacity', value: `${s.load}/${d.constants.capacity * n}`, sub: 'points committed', status: capacity[0], tone: capacity[1], href: '#/work' })}
      ${scoreBox({ label: 'Wins, 30 days', value: wins.value, sub: `${wins.previous} in prior 30`, status: winState[0], tone: winState[1], href: '#/feedback' })}
    </div>
    <div class="dash-panels">
      <section class="card dash-panel"><h2>Goal health</h2>
        ${g.done ? barRow({ label: 'Done', value: g.done, total: goals.total, href: '#/goals' }) : ''}
        ${barRow({ label: 'On track', value: g.on_track, total: goals.total, tone: 'good', href: '#/goals' })}
        ${barRow({ label: 'At risk', value: g.at_risk, total: goals.total, tone: 'warn', href: '#/goals' })}
        ${barRow({ label: 'Off track', value: g.off_track, total: goals.total, tone: 'bad', href: '#/goals' })}
      </section>
      <section class="card dash-panel"><h2>Operating risks</h2>
        ${barRow({ label: '1:1s overdue', value: s.one_on_ones_overdue, total: n, tone: 'bad', href: '#/one-on-ones' })}
        ${barRow({ label: '1:1s due in 7 days', value: s.one_on_ones_due_soon, total: n, href: '#/one-on-ones' })}
        ${barRow({ label: 'Blocked work', value: s.blocked, total: s.open_work, tone: 'bad', href: '#/work' })}
        ${barRow({ label: 'Overloaded', value: s.overloaded, total: n, tone: 'bad', href: '#/work' })}
      </section>
      <section class="card dash-panel"><h2>Review cycle</h2>
        ${d.cycle ? stageRows.map(([key, label]) => barRow({ label, value: stages[key] || 0, total: n, href: '#/reviews' })).join('')
          : '<p class="muted small">No open review cycle. <a href="#/reviews">Open Reviews</a></p>'}
      </section>
    </div>
  </section>`;
}

const issuePill = (i) => `<a class="badge ${i.tone}" href="${esc(i.link)}">${esc(i.text)}</a>`;

function startHere(top, colors) {
  return `<section class="card dash-start">
    <div class="dash-head"><h2>Start here</h2>${top.length ? '<span class="muted small">Who most needs you, and why</span>' : ''}</div>
    ${top.length ? `<ol class="dash-top">${top.map((p, i) => {
      const step = p.issues.find((x) => x.cta) || p.issues[0];
      const cls = `btn small ${i === 0 ? 'primary' : ''}`;
      const button = step.cta === 'Log a win'
        ? `<button class="${cls}" data-act="win" data-id="${p.id}">${esc(step.cta)}</button>`
        : `<a class="${cls}" href="${esc(step.link)}">${esc(step.cta || 'Review')}</a>`;
      const more = p.issues.slice(SHOWN);
      return `<li class="who-surface ${colors.get(p.id) || ''}">
        <span class="dash-rank">${i + 1}</span>
        <div class="dash-grow"><a class="dash-name" href="${personUrl(p)}">${esc(short(p.name))}</a>
          <div class="dash-why">${p.issues.slice(0, SHOWN).map(issuePill).join('')}
            ${more.length ? `<details class="dash-more"><summary>+${more.length} more</summary><div>${more.map(issuePill).join('')}</div></details>` : ''}</div></div>
        ${button}</li>`;
    }).join('')}</ol>` : empty('All clear. Nice work.')}
  </section>`;
}

function comingUp(d, colors) {
  return `<section class="card dash-upcoming"><h2>Coming up</h2>
    ${d.upcoming.length ? `<ul class="dash-list">${d.upcoming.map((u) => {
      const id = Number(u.link.match(/^#\/people\/(\d+)/)?.[1]);
      const who = store.people.find((p) => p.id === id);
      return `<li class="${who ? `who-row ${colors.get(id)}` : ''}">${who ? `<span class="avatar xs" aria-hidden="true">${esc(initials(short(who.name)))}</span>` : ''}<a href="${esc(u.link)}">${esc(short(u.text))}</a> <span class="${u.days < 0 ? 'text-bad' : 'muted'}">${dueText(u.days)}</span></li>`;
    }).join('')}</ul>`
      : '<p class="muted small">Nothing in the next two weeks.</p>'}
    ${d.team_issues.length ? `<h3>Team-wide</h3><ul class="dash-issues">${d.team_issues.map((i) =>
      `<li class="${i.tone}"><a href="${esc(i.link)}">${esc(i.text)}</a></li>`).join('')}</ul>` : ''}
  </section>`;
}

/** People already explained in "Start here" get context here, so no problem is listed twice. */
function personCard(p, d, colors, briefed) {
  const pct = readiness(p);
  const fact = (label, value, tab, tone = '') => `<a href="${personUrl(p, tab)}"><small>${label}</small><b class="${tone}">${esc(value)}</b></a>`;
  const issueItem = (i) => `<li class="${i.tone}"><a href="${esc(i.link)}">${esc(i.text)}</a></li>`;
  const more = p.issues.slice(SHOWN);
  const body = briefed
    ? `<dl class="dash-context">
        <dt>To discuss</dt><dd>${p.next_topic ? esc(p.next_topic) : '<span class="muted">No topics yet</span>'}</dd>
        <dt>Latest win</dt><dd>${p.latest_win ? esc(p.latest_win) : '<span class="muted">None logged yet</span>'}</dd></dl>`
    : `<ul class="dash-issues">${p.issues.slice(0, SHOWN).map(issueItem).join('') || '<li class="good">All clear</li>'}</ul>
      ${more.length ? `<details class="dash-more"><summary>+${more.length} more</summary><ul class="dash-issues">${more.map(issueItem).join('')}</ul></details>` : ''}`;
  return `<article class="card dash-person who-surface ${colors.get(p.id) || ''}">
    <div class="dash-person-head"><span class="avatar">${esc(initials(short(p.name)))}</span>
      <div class="dash-grow"><a class="dash-name" href="${personUrl(p)}">${esc(short(p.name))}</a>
        <div class="muted small">${esc(p.level_name || '')}${p.target_level_name ? ` → ${esc(p.target_level_name)}` : ''}</div></div>
      ${p.flight_risk === 'high' || p.flight_risk === 'medium' ? badge(`${p.flight_risk} risk`, LABELS.riskTone[p.flight_risk]) : ''}</div>
    <div class="dash-facts">
      ${fact('Next 1:1', dueText(p.days_until_due), 'one-on-ones', p.days_until_due < 0 ? 'text-bad' : '')}
      ${fact('Mood', p.mood ? `${p.mood}/5` : '—', 'one-on-ones')}
      ${fact('Load', `${p.load}/${d.constants.capacity}`, 'work', p.load > d.constants.capacity ? 'text-bad' : '')}
      ${fact('Promo', pct == null ? '—' : `${pct}%`, 'promotion')}
    </div>
    ${body}
    <a class="btn small dash-prep" href="${personUrl(p, 'one-on-ones')}">Prep 1:1 · ${plural(p.open_topics, 'topic')}</a>
  </article>`;
}

function signalTable(ranked, d, mood, colors) {
  const { capacity, recognition_target: target } = d.constants;
  const rows = ranked.map((p) => {
    const cell = (value, tab, tone = '', title = '') =>
      `<td class="${tone}"><a href="${personUrl(p, tab)}" ${title ? `title="${esc(title)}"` : ''}>${esc(value)}</a></td>`;
    const pct = readiness(p);
    const promoLate = p.issues.some((i) => i.tone === 'warn' && i.link.endsWith('/promotion'));
    const late = -p.days_until_due;
    const goals = [p.goals_off_track ? `${p.goals_off_track} off track` : '', p.goals_at_risk ? `${p.goals_at_risk} at risk` : ''].filter(Boolean).join(', ');
    return `<tr class="who-row ${colors.get(p.id) || ''}">
      <th scope="row"><a class="dash-who ${colors.get(p.id) || ''}" href="${personUrl(p)}" title="${esc(p.level_name || '')}"><span class="avatar sm">${esc(initials(short(p.name)))}</span><span>${esc(short(p.name))}</span></a></th>
      ${cell(p.last_1on1 ? dueText(p.days_until_due) : 'none yet', 'one-on-ones', !p.last_1on1 ? 'warn' : late >= 3 ? 'bad' : late > 0 ? 'warn' : '')}
      ${cell(p.mood ? `${MOODS[p.mood] || ''} ${p.mood}/5` : '—', 'one-on-ones', p.mood && p.mood <= 2 ? 'warn' : '', p.mood_date ? `Rated ${fmtDate(p.mood_date)}` : '')}
      ${cell(LABELS.risk[p.flight_risk] || '—', '', p.flight_risk === 'high' ? 'bad' : p.flight_risk === 'medium' ? 'warn' : '')}
      ${cell(`${p.load}/${capacity}`, 'work', p.load > capacity ? 'bad' : p.load === capacity ? 'warn' : '')}
      ${cell(p.blocked || '—', 'work', p.blocked ? 'bad' : '')}
      ${cell(p.overdue_actions || '—', 'one-on-ones', p.overdue_actions ? 'bad' : '', plural(p.open_actions, 'open action'))}
      ${cell(goals || 'OK', 'goals', p.goals_off_track ? 'bad' : p.goals_at_risk ? 'warn' : '')}
      ${cell(p.recognition_gap == null ? 'never' : `${p.recognition_gap}d`, 'feedback', p.recognition_gap == null || p.recognition_gap > target ? 'warn' : '')}
      ${cell(pct == null ? '—' : `${pct}%`, 'promotion', promoLate ? 'warn' : '')}
    </tr>`;
  });
  const teamMood = mood.value == null ? ''
    : `<span class="small muted">Team mood <b class="dash-mood">${mood.value.toFixed(1)}/5</b>${mood.previous == null ? '' : `, was ${mood.previous.toFixed(1)}`} (4 weeks)</span>`;
  const heads = ['Person', '1:1', 'Mood', 'Flight risk', 'Load', 'Blocked', 'Overdue', 'Goals', 'Recognized', 'Promo'];
  return `<section class="card dash-signals">
    <div class="dash-head"><h2>Team signals</h2>${teamMood}</div>
    <div class="table-wrap"><table class="dash-matrix">
      <thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>
  </section>`;
}

export default async function render(root) {
  const [d, k] = await Promise.all([get('/api/dashboard'), get('/api/kpis?weeks=12'), store.load()]);
  const colors = personColors();
  const ranked = [...d.team].sort((a, b) => b.urgency - a.urgency);
  const top = ranked.filter((p) => p.needs_attention).slice(0, 3);
  const n = d.team.length;
  const insightsOpen = !!root.querySelector('.dash-insights')?.open; // keep it open when re-drawing after a save

  root.innerHTML = `
    <header class="page-head">
      <div><h1>Good ${greeting()} 👋</h1>
        <p class="muted">${fmtDate(d.today, true)}${n ? ` · <b>${d.summary.needs_attention} of ${n}</b> ${n === 1 ? 'person needs' : 'people need'} attention` : ''}</p></div>
      <div class="actions">
        <button class="btn" data-act="win">Log a win</button>
        <a class="btn primary" href="#/one-on-ones">Prep 1:1s</a>
      </div>
    </header>
    ${n ? `
      ${scorecard(d, k)}
      <div class="dash-split">${startHere(top, colors)}${comingUp(d, colors)}</div>
      ${n <= MAX_CARDS ? `<section class="dash-people" aria-label="People">${ranked.map((p) => personCard(p, d, colors, top.includes(p))).join('')}</section>` : ''}
      ${signalTable(ranked, d, k.headline.mood, colors)}
      <details class="card dash-insights">
        <summary><b>Insights</b> <span class="muted">· all 8 KPI charts</span></summary>
        <div class="dash-insights-body"></div>
      </details>`
    : `<section class="card onboarding">
      <h2>Let's set up your team</h2>
      <ol>
        <li><a href="#/levels">Review the level framework</a>: a starter checklist is included; replace it with your company's.</li>
        <li><a href="#/team">Add your direct reports</a></li>
        <li>For promotion candidates, open their profile → <b>Promotion</b> tab and set the target level.</li>
        <li>Log your next 1:1 and start capturing wins as they happen.</li>
      </ol>
    </section>`}`;

  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    bind(root, {
      win: (el) => openFeedbackModal({ personId: el.dataset.id ? Number(el.dataset.id) : undefined, onSaved: () => render(root) }),
    });
  }

  // Charts size themselves to their cards, so they are drawn only while the section is open.
  const insights = root.querySelector('.dash-insights');
  if (!insights) return;
  insights.addEventListener('toggle', () => {
    const body = insights.querySelector('.dash-insights-body');
    body.replaceChildren();
    if (!insights.open) return;
    const host = document.createElement('div');
    host.className = 'kpi-host';
    body.append(host);
    renderKpis(host).catch((e) => { host.textContent = `Couldn't load the charts: ${e.message}`; });
  });
  if (insightsOpen) insights.open = true;
}
