import { get, esc, fmtDate, relDays, badge, progress, empty, bind, LABELS, MOODS, initials } from '../lib.js';
import { openFeedbackModal } from './feedback.js';
import { renderKpis } from './kpis.js';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; };

const tile = (label, value, tone = '', href = '') =>
  `<a class="tile ${tone}" ${href ? `href="${href}"` : ''}><div class="tile-value">${esc(value)}</div><div class="tile-label">${esc(label)}</div></a>`;

function moodTrend(moods) {
  if (!moods.length) return '<span class="muted">—</span>';
  return `<span class="mood-trend" title="Last ${moods.length} 1:1 moods">${moods.map((m) => `<i class="m${m}" style="height:${m * 4}px"></i>`).join('')}</span> ${MOODS[moods[moods.length - 1]] || ''}`;
}

function promoCell(p) {
  if (!p.promo || !p.promo.total) return '<span class="muted">—</span>';
  const pct = Math.round((p.promo.demonstrating / p.promo.total) * 100);
  return `<a href="#/people/${p.id}/promotion" class="promo-cell">${progress(pct, pct >= 80 ? 'good' : pct >= 50 ? 'warn' : '')}<small>${pct}% → ${esc(p.target_level_name)}</small></a>`;
}

export default async function render(root) {
  const d = await get('/api/dashboard');
  const due7 = d.team.filter((p) => p.days_until_due <= 7).length;
  const stageCount = (s) => (d.cycle_stages || []).find((x) => x.stage === s)?.n || 0;

  root.innerHTML = `
    <header class="page-head">
      <div><h1>Good ${greeting()} 👋</h1><p class="muted">${fmtDate(d.today, true)}</p></div>
      <div class="actions">
        ${d.team.length ? '<button class="btn ghost" data-act="toKpis">KPIs</button>' : ''}
        <button class="btn" data-act="win">Log a win</button>
        <a class="btn primary" href="#/one-on-ones">Prep 1:1s</a>
      </div>
    </header>

    <section class="tiles">
      ${tile('Direct reports', d.team.length, '', '#/team')}
      ${tile('1:1s due in 7 days', due7, due7 ? 'info' : '', '#/one-on-ones')}
      ${tile('Overdue action items', d.overdue_actions.length, d.overdue_actions.length ? 'bad' : '', '#/one-on-ones')}
      ${tile('Goals at risk', d.goals_at_risk.length, d.goals_at_risk.length ? 'warn' : '', '#/goals')}
    </section>

    ${!d.team.length ? `<section class="card onboarding">
      <h2>Let's set up your team</h2>
      <ol>
        <li><a href="#/levels">Review the level framework</a>: a starter Senior Engineer checklist is included; replace it with your company's.</li>
        <li><a href="#/team">Add your direct reports</a></li>
        <li>For promotion candidates, open their profile → <b>Promotion</b> tab and set the target level.</li>
        <li>Log your next 1:1 and start capturing wins as they happen.</li>
      </ol>
    </section>` : ''}

    <div class="grid-2">
      <section class="card">
        <h2>Needs attention</h2>
        ${d.alerts.length ? `<ul class="alerts">${d.alerts.map((a) =>
          `<li class="${a.tone}"><a href="${a.link}">${esc(a.text)}</a></li>`).join('')}</ul>` : empty('All clear. Nice work.')}
        ${d.upcoming.length ? `<h3>Coming up</h3><ul class="plain">${d.upcoming.map((u) =>
          `<li><a href="${u.link}">${esc(u.text)}</a> <span class="muted">${u.days === 0 ? 'today' : `in ${u.days}d`}</span></li>`).join('')}</ul>` : ''}
      </section>
      <section class="card">
        <h2>Upcoming 1:1s</h2>
        ${d.team.length ? `<ul class="plain rows">${[...d.team].sort((a, b) => a.days_until_due - b.days_until_due).map((p) => `
          <li><a href="#/people/${p.id}/one-on-ones"><span class="avatar sm">${esc(initials(p.name))}</span>${esc(p.name)}</a>
            <span>${p.open_topics ? badge(`${p.open_topics} topic${p.open_topics > 1 ? 's' : ''}`, 'info') : ''}
            ${p.days_until_due < 0 ? badge(`${-p.days_until_due}d overdue`, 'bad') : badge(relDays(p.next_1on1_due), p.days_until_due <= 1 ? 'warn' : 'muted')}</span></li>`).join('')}</ul>`
          : empty('Add team members to start tracking 1:1s.')}
        ${d.cycle ? `<h3>Review cycle: ${esc(d.cycle.name)}</h3>
          <p class="muted small">${Object.entries(LABELS.stage).map(([k, v]) => `${v}: <b>${stageCount(k)}</b>`).join(' · ')}</p>
          <a href="#/reviews" class="small">Open 9-box →</a>` : ''}
      </section>
    </div>

    ${d.team.length ? '<div class="kpi-host"></div>' : ''}

    ${d.team.length ? `<section class="card">
      <h2>Team at a glance</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Person</th><th>Level</th><th>Last 1:1</th><th>Mood</th><th>Open actions</th><th>Last recognized</th><th>Flight risk</th><th>Promotion readiness</th></tr></thead>
        <tbody>${d.team.map((p) => `<tr>
          <td><a href="#/people/${p.id}" class="person-link"><span class="avatar sm">${esc(initials(p.name))}</span>${esc(p.name)}</a></td>
          <td>${esc(p.level_name || '—')}</td>
          <td>${p.last_1on1 ? relDays(p.last_1on1) : '<span class="muted">never</span>'}</td>
          <td>${moodTrend(p.moods)}</td>
          <td>${p.open_actions || '<span class="muted">0</span>'}</td>
          <td>${p.last_recognized ? `<span class="${p.recognition_gap > 42 ? 'text-warn' : ''}">${relDays(p.last_recognized)}</span>` : '<span class="text-warn">never</span>'}</td>
          <td>${badge(LABELS.risk[p.flight_risk] || '—', LABELS.riskTone[p.flight_risk])}</td>
          <td>${promoCell(p)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>` : ''}

    <div class="grid-2">
      <section class="card">
        <h2>Overdue action items</h2>
        ${d.overdue_actions.length ? `<ul class="plain rows">${d.overdue_actions.map((a) => `
          <li><span>${esc(a.text)} <span class="muted">· ${esc(a.person_name)} · ${a.owner === 'me' ? 'you' : 'them'}</span></span>
          <a href="#/people/${a.person_id}/one-on-ones">${badge(relDays(a.due_date), 'bad')}</a></li>`).join('')}</ul>` : empty('Nothing overdue.')}
        <h2 class="mt">Goals at risk</h2>
        ${d.goals_at_risk.length ? `<ul class="plain rows">${d.goals_at_risk.map((g) => `
          <li><span>${esc(g.title)} <span class="muted">· ${esc(g.person_name || 'Team')}</span></span>${badge(LABELS.goalStatus[g.status], LABELS.goalTone[g.status])}</li>`).join('')}</ul>` : empty('No goals at risk.')}
      </section>
      <section class="card">
        <h2>Recent wins</h2>
        ${d.recent_wins.length ? `<ul class="feed">${d.recent_wins.map((w) => `
          <li><div><b>${esc(w.person_name)}</b> ${badge(LABELS.feedbackKind[w.kind] || w.kind, LABELS.feedbackTone[w.kind])}
          <span class="muted small">${fmtDate(w.date)}</span></div><div>${esc(w.text)}</div></li>`).join('')}</ul>`
          : empty('Capture wins as they happen. Your future self will thank you at review time.')}
      </section>
    </div>`;

  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    bind(root, {
      win: () => openFeedbackModal({ onSaved: () => render(root) }),
      toKpis: () => root.querySelector('#kpis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    });
  }
  const kpiHost = root.querySelector('.kpi-host');
  if (kpiHost) await renderKpis(kpiHost);
}
