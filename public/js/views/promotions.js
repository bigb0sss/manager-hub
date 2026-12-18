import { get, list, post, put, esc, bind, modal, badge, progress, fmtDate, store, empty, LABELS, duration, copyText, download, toast, initials, peopleChanged, personColors, personTag } from '../lib.js';

const STATUS_ICON = { demonstrating: '✅', developing: '🟡', not_started: '⬜' };

async function loadPromo(personId) {
  await store.load();
  const person = await get(`/api/people/${personId}`);
  const levelId = person.target_level_id;
  const [criteria, statuses, wins, work, goals] = await Promise.all([
    levelId ? list('level_criteria', { level_id: levelId }) : [],
    list('promo_status', { person_id: personId }),
    list('feedback', { person_id: personId }),
    list('work_items', { person_id: personId }),
    list('goals', { person_id: personId }),
  ]);
  const statusOf = (cid) => statuses.find((s) => s.criterion_id === cid) || { status: 'not_started', evidence: '' };
  const categories = [...new Set(criteria.map((c) => c.category))];
  const score = (items) => {
    const total = items.length;
    const demo = items.filter((c) => statusOf(c.id).status === 'demonstrating').length;
    const dev = items.filter((c) => statusOf(c.id).status === 'developing').length;
    return { total, demo, dev, pct: total ? Math.round((demo / total) * 100) : 0 };
  };
  return { person, criteria, statusOf, categories, score, wins, work, goals };
}

export function readinessTone(pct) { return pct >= 80 ? 'good' : pct >= 50 ? 'warn' : ''; }

function buildPacket(d) {
  const { person: p, criteria, statusOf, categories, score } = d;
  const s = score(criteria);
  const lines = [
    `# Promotion case: ${p.name}`,
    '',
    `**Current level:** ${store.levelLabel(p.level_id)}  `,
    `**Proposed level:** ${store.levelLabel(p.target_level_id)}  `,
    `**Time at current level:** ${duration(p.level_start_date)}  `,
    p.target_promo_date ? `**Target cycle:** ${fmtDate(p.target_promo_date)}  ` : '',
    '',
    '## Summary',
    '',
    `_${s.demo} of ${s.total} next-level expectations consistently demonstrated (${s.pct}%); ${s.dev} developing._`,
    '',
    '<!-- Write 3–5 sentences: the scope they operate at today and why it matches the next level. -->',
    '',
    '## Evidence against next-level expectations',
  ];
  for (const cat of categories) {
    lines.push('', `### ${cat}`);
    for (const c of criteria.filter((x) => x.category === cat)) {
      const st = statusOf(c.id);
      lines.push(`- ${STATUS_ICON[st.status]} **${c.text}**${st.status === 'developing' ? ' _(developing)_' : ''}`);
      if (st.evidence) st.evidence.split('\n').filter(Boolean).forEach((e) => lines.push(`  - ${e}`));
    }
  }
  const wins = d.wins.filter((w) => ['win', 'praise', 'peer', 'stakeholder'].includes(w.kind)).slice(0, 15);
  if (wins.length) {
    lines.push('', '## Key wins & feedback');
    wins.forEach((w) => lines.push(`- **${fmtDate(w.date)}**: ${w.text}${w.impact ? ` (Impact: ${w.impact})` : ''}${w.source && w.source !== 'Me' ? ` (${w.source})` : ''}`));
  }
  const work = d.work.filter((w) => w.promo_relevant);
  if (work.length) {
    lines.push('', '## Scope of work');
    work.forEach((w) => lines.push(`- ${w.title} (${LABELS.workStatus[w.status]})${w.link ? ` [link](${w.link})` : ''}`));
  }
  const goals = d.goals.filter((g) => g.status === 'done' || (g.progress || 0) >= 70);
  if (goals.length) {
    lines.push('', '## Goals delivered');
    goals.forEach((g) => lines.push(`- ${g.title}${g.period ? ` (${g.period})` : ''}: ${g.progress || 0}%`));
  }
  if (p.sponsor_notes) lines.push('', '## Sponsors / stakeholders', '', p.sponsor_notes);
  const gaps = criteria.filter((c) => statusOf(c.id).status !== 'demonstrating');
  if (gaps.length) {
    lines.push('', '## Remaining gaps / growth plan');
    gaps.forEach((c) => lines.push(`- ${c.text}`));
  }
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

/** Promotion checklist for one person (person tab). */
export async function promoPanel(el, personId) {
  let d;
  async function render() {
    d = await loadPromo(personId);
    const p = d.person;
    const currentSort = store.level(p.level_id)?.sort ?? -Infinity;
    const nextLevel = store.levels.find((l) => l.sort > currentSort);
    const setup = `
      <form class="card form-inline" data-submit="saveTarget">
        <label>Target level<select name="target_level_id">${store.levelOptions('Not a candidate right now').map(([v, l]) =>
          `<option value="${v}" ${String(v) === String(p.target_level_id ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label>Target date / cycle<input type="date" name="target_promo_date" value="${esc(p.target_promo_date || '')}"></label>
        <label class="grow">Sponsors & stakeholders<input name="sponsor_notes" value="${esc(p.sponsor_notes || '')}" placeholder="Who will vouch? e.g. Staff eng Alex, PM Sam"></label>
        <button class="btn">Save</button>
      </form>`;

    if (!p.target_level_id) {
      el.innerHTML = `${setup}<div class="card">${empty(`Set a target level to get a checklist of next-level expectations.${nextLevel ? ` Suggested: ${nextLevel.name}${nextLevel.title ? ' · ' + nextLevel.title : ''}.` : ''}`)}</div>`;
      return;
    }
    const overall = d.score(d.criteria);
    el.innerHTML = `
      ${setup}
      <section class="card readiness">
        <div class="readiness-main">
          <div class="big-num">${overall.pct}%</div>
          <div><b>Ready for ${esc(store.levelLabel(p.target_level_id))}</b>
            <div class="muted small">${overall.demo} demonstrating · ${overall.dev} developing · ${overall.total - overall.demo - overall.dev} not started · ${duration(p.level_start_date)} at current level</div>
            ${progress(overall.pct, readinessTone(overall.pct))}</div>
          <button class="btn primary" data-act="packet">Build promo packet</button>
        </div>
        <div class="cat-bars">${d.categories.map((cat) => {
          const s = d.score(d.criteria.filter((c) => c.category === cat));
          return `<div><span>${esc(cat)}</span>${progress(s.pct, readinessTone(s.pct))}<small>${s.demo}/${s.total}</small></div>`;
        }).join('')}</div>
      </section>
      ${!d.criteria.length ? `<div class="card">${empty('This level has no criteria yet.', '<a class="btn" href="#/levels">Edit level framework</a>')}</div>` : ''}
      ${d.categories.map((cat) => `
        <section class="card">
          <h2>${esc(cat)}</h2>
          <ul class="criteria">${d.criteria.filter((c) => c.category === cat).map((c) => {
            const st = d.statusOf(c.id);
            return `<li class="criterion ${st.status}">
              <div class="criterion-head">
                <span>${esc(c.text)}</span>
                <div class="segmented">${Object.entries(LABELS.promo).map(([k, v]) =>
                  `<button class="${st.status === k ? 'on ' + k : ''}" data-act="status" data-cid="${c.id}" data-status="${k}">${v}</button>`).join('')}</div>
              </div>
              <textarea rows="2" data-change="evidence" data-cid="${c.id}" placeholder="Evidence: project, date, link, quote… (one per line)">${esc(st.evidence || '')}</textarea>
            </li>`;
          }).join('')}</ul>
        </section>`).join('')}
      <section class="card">
        <h2>Evidence you've already logged</h2>
        <p class="muted small">From the wins log and work tracker. Use these when filling in the checklist above.</p>
        ${d.wins.length ? `<ul class="plain rows">${d.wins.slice(0, 12).map((w) => `<li><span>${esc(w.text)}${w.impact ? ` <span class="muted">· ${esc(w.impact)}</span>` : ''}</span><span class="muted small">${fmtDate(w.date)}</span></li>`).join('')}</ul>` : `<p class="muted">No wins logged yet. <a href="#/people/${personId}/feedback">Log some →</a></p>`}
        ${d.work.filter((w) => w.promo_relevant).length ? `<h3>Promo-relevant work</h3><ul class="plain">${d.work.filter((w) => w.promo_relevant).map((w) => `<li>⭐ ${esc(w.title)} ${badge(LABELS.workStatus[w.status])}</li>`).join('')}</ul>` : ''}
      </section>`;
  }

  bind(el, {
    saveTarget: async (form) => {
      await put(`/api/people/${personId}`, {
        target_level_id: form.elements.target_level_id.value,
        target_promo_date: form.elements.target_promo_date.value,
        sponsor_notes: form.elements.sponsor_notes.value,
      });
      peopleChanged();
      toast('Saved');
      render();
    },
    status: async (b) => {
      await post('/api/promo_status', { person_id: personId, criterion_id: Number(b.dataset.cid), status: b.dataset.status });
      render();
    },
    evidence: async (ta) => {
      // Only send evidence so a concurrent status click is never overwritten.
      await post('/api/promo_status', { person_id: personId, criterion_id: Number(ta.dataset.cid), evidence: ta.value });
      toast('Evidence saved');
    },
    packet: () => {
      const md = buildPacket(d);
      const m = modal({
        title: `Promo packet: ${d.person.name}`,
        wide: true,
        body: `<p class="muted small">Markdown draft generated from the checklist, wins log, work and goals. Edit freely before sharing with your promo committee.</p><textarea class="packet mono" rows="24">${esc(md)}</textarea>`,
        actions: '<button class="btn" data-act="copy">Copy</button><button class="btn primary" data-act="dl">Download .md</button>',
      });
      const ta = m.el.querySelector('textarea');
      bind(m.el, {
        copy: () => copyText(ta.value),
        dl: () => download(`promo-packet-${d.person.name.replace(/\s+/g, '-').toLowerCase()}.md`, ta.value),
      });
    },
  });
  await render();
}

/** Promotions overview page. */
export default async function page(root) {
  await store.load();
  const people = store.active();
  const candidates = people.filter((p) => p.target_level_id);
  const others = people.filter((p) => !p.target_level_id);
  const data = await Promise.all(candidates.map((p) => loadPromo(p.id)));

  const colors = personColors();
  root.innerHTML = `
    <header class="page-head"><div><h1>Promotions</h1><p class="muted">Track each candidate against the expectations of their target level.</p></div>
      <div class="actions"><a class="btn" href="#/levels">Edit level framework</a></div></header>
    ${data.length ? `<div class="people-grid wide">${data.map((d) => {
      const s = d.score(d.criteria);
      return `<a class="card person-card who-surface ${colors.get(d.person.id) || ''}" href="#/people/${d.person.id}/promotion">
        <div class="person-card-head"><span class="avatar">${esc(initials(d.person.name))}</span>
          <div><h3>${esc(d.person.name)}</h3><div class="muted small">${esc(store.level(d.person.level_id)?.name || '?')} → <b>${esc(store.levelLabel(d.person.target_level_id))}</b></div></div>
          <div class="big-num right">${s.pct}%</div></div>
        ${progress(s.pct, readinessTone(s.pct))}
        <div class="cat-bars compact">${d.categories.map((cat) => {
          const c = d.score(d.criteria.filter((x) => x.category === cat));
          return `<div><span>${esc(cat)}</span>${progress(c.pct, readinessTone(c.pct))}<small>${c.demo}/${c.total}</small></div>`;
        }).join('')}</div>
        <div class="muted small">${duration(d.person.level_start_date)} at level${d.person.target_promo_date ? ` · target ${fmtDate(d.person.target_promo_date)}` : ''}</div>
      </a>`;
    }).join('')}</div>` : `<div class="card">${empty('No promotion candidates yet. Open a person\'s Promotion tab and set a target level.')}</div>`}
    ${others.length ? `<section class="card"><h2>Not currently tracked</h2><ul class="plain rows">${others.map((p) =>
      `<li class="who-row ${colors.get(p.id)}"><span>${personTag(p.name)} <span class="muted">· ${esc(store.levelLabel(p.level_id))}</span></span><a href="#/people/${p.id}/promotion">Set target →</a></li>`).join('')}</ul></section>` : ''}`;
}
