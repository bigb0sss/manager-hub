'use strict';
const { db } = require('./db');

const RECOGNITION_GAP_DAYS = 42;
const CAPACITY = 10; // open effort points per person

function localDate(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function toUTC(s) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
function daysBetween(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 864e5); }
function addDays(s, n) { return new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10); }

/** Days until the next yearly occurrence of a YYYY-MM-DD date's month/day. */
function daysToAnniversary(dateStr, today) {
  if (!dateStr) return null;
  const year = Number(today.slice(0, 4));
  const md = dateStr.slice(5, 10);
  let next = `${year}-${md}`;
  if (daysBetween(today, next) < 0) next = `${year + 1}-${md}`;
  return { days: daysBetween(today, next), years: Number(next.slice(0, 4)) - Number(dateStr.slice(0, 4)) };
}

function inDays(n) {
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n}d`;
}

function certLabel(name) {
  return name.match(/\(([A-Z]+)\)/)?.[1] || name;
}

/**
 * Everything that needs the manager for one person, most urgent first.
 * tone: bad | warn need attention; info is only a heads-up.
 * cta: the next step, set only when the next move is the manager's.
 */
function personIssues(p, { today, actions, goals, certs, blocked }) {
  const issues = [];
  const add = (rank, tone, text, tab, cta = null) =>
    issues.push({ rank, tone, text, cta, link: `#/people/${p.id}${tab ? `/${tab}` : ''}` });

  if (p.flight_risk === 'high') add(100, 'bad', 'High flight risk', '');

  if (!p.last_1on1) add(60, 'warn', 'No 1:1 logged yet', 'one-on-ones', 'Prep 1:1');
  else if (p.days_until_due < 0) {
    const late = -p.days_until_due;
    add(60 + Math.min(late, 30), late >= 3 ? 'bad' : 'warn', `1:1 is ${late}d overdue`, 'one-on-ones', 'Prep 1:1');
  }

  // An unrated 1:1 must not clear a low-mood alert, so this is the latest rated one.
  if (p.mood != null && p.mood <= 2) {
    const when = new Date(toUTC(p.mood_date)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
    add(58, 'warn', `Mood ${p.mood}/5 on ${when}`, 'one-on-ones');
  }

  for (const a of actions) {
    const d = daysBetween(today, a.due_date);
    const mine = a.owner === 'me';
    const cta = mine ? 'Open action' : null;
    if (d < 0) add(mine ? 64 : 50, 'bad', `${a.text}: ${-d}d overdue`, 'one-on-ones', cta);
    else add(35, 'warn', `${a.text}: due today`, 'one-on-ones', cta);
  }

  for (const w of blocked) add(56, 'bad', `Blocked: ${w.title}`, 'work', 'Unblock');
  if (p.load > CAPACITY) add(54, 'bad', `${p.load - CAPACITY} pt${p.load - CAPACITY === 1 ? '' : 's'} over capacity`, 'work', 'Rebalance');

  for (const g of goals) {
    if (g.status === 'off_track') add(48, 'bad', `Goal off track: ${g.title}`, 'goals');
    else add(30, 'warn', `Goal at risk: ${g.title}`, 'goals');
  }

  if (p.recognition_gap === null) add(45, 'warn', 'Never publicly recognized', 'feedback', 'Log a win');
  else if (p.recognition_gap > RECOGNITION_GAP_DAYS) add(45, 'warn', `Not recognized in ${p.recognition_gap}d`, 'feedback', 'Log a win');

  if (p.target_promo_date) {
    const d = daysBetween(today, p.target_promo_date);
    const pct = p.promo?.total ? Math.round((p.promo.demonstrating / p.promo.total) * 100) : null;
    if (pct !== null && pct < 50 && d <= 90) {
      add(40, 'warn', `${d < 0 ? `Promotion date passed ${-d}d ago` : `Promotion ${inDays(d)}`}, ${pct}% ready`, 'promotion', 'Open checklist');
    } else if (d >= 0 && d <= 60) {
      add(12, 'info', `Promotion target ${inDays(d)}`, 'promotion');
    }
  }

  for (const c of certs) {
    const d = daysBetween(today, c.expiry_date);
    if (d < 0) add(25, 'warn', `${certLabel(c.name)} expired ${-d}d ago`, 'certificates');
    else add(10, 'info', `${certLabel(c.name)} expires ${inDays(d)}`, 'certificates');
  }

  return issues.sort((a, b) => b.rank - a.rank);
}

function buildDashboard() {
  const today = localDate();
  const people = db.prepare(`
    SELECT p.*, l.name AS level_name, l.title AS level_title, tl.name AS target_level_name, tl.title AS target_level_title
    FROM people p
    LEFT JOIN levels l ON l.id = p.level_id
    LEFT JOIN levels tl ON tl.id = p.target_level_id
    WHERE p.archived = 0 ORDER BY p.name COLLATE NOCASE`).all();

  const qLast = db.prepare('SELECT date, mood FROM one_on_ones WHERE person_id = ? ORDER BY date DESC, id DESC LIMIT 5');
  const qLastRated = db.prepare('SELECT date, mood FROM one_on_ones WHERE person_id = ? AND mood IS NOT NULL ORDER BY date DESC, id DESC LIMIT 1');
  const qOpen = db.prepare('SELECT COUNT(*) AS n FROM action_items WHERE person_id = ? AND done = 0');
  const qDue = db.prepare('SELECT text, owner, due_date FROM action_items WHERE person_id = ? AND done = 0 AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date, id');
  const qRec = db.prepare('SELECT MAX(date) AS d FROM feedback WHERE person_id = ? AND recognized = 1');
  const qWin = db.prepare("SELECT text FROM feedback WHERE person_id = ? AND kind IN ('win', 'praise', 'peer', 'stakeholder') ORDER BY date DESC, id DESC LIMIT 1");
  const qTopics = db.prepare('SELECT text FROM topics WHERE person_id = ? AND discussed = 0 ORDER BY id');
  const qWork = db.prepare("SELECT title, status, effort FROM work_items WHERE person_id = ? AND status != 'done' ORDER BY id");
  const qGoals = db.prepare("SELECT title, status FROM goals WHERE person_id = ? AND status IN ('at_risk', 'off_track') ORDER BY status DESC, due_date, id");
  const qCerts = db.prepare("SELECT name, expiry_date FROM certifications WHERE person_id = ? AND status = 'earned' AND expiry_date IS NOT NULL AND expiry_date <= ? ORDER BY expiry_date");
  const qPromo = db.prepare(`
    SELECT COUNT(c.id) AS total,
      COALESCE(SUM(CASE WHEN ps.status = 'demonstrating' THEN 1 ELSE 0 END), 0) AS demonstrating,
      COALESCE(SUM(CASE WHEN ps.status = 'developing' THEN 1 ELSE 0 END), 0) AS developing
    FROM level_criteria c
    LEFT JOIN promo_status ps ON ps.criterion_id = c.id AND ps.person_id = ?
    WHERE c.level_id = ?`);

  const upcoming = [];
  const team = people.map((p) => {
    const recent = qLast.all(p.id);
    const last = recent[0] || null;
    const nextDue = last ? addDays(last.date, p.one_on_one_cadence_days || 7) : today;
    const rated = qLastRated.get(p.id);
    const lastRecognized = qRec.get(p.id).d;
    const topics = qTopics.all(p.id);
    const work = qWork.all(p.id);
    const blocked = work.filter((w) => w.status === 'blocked');
    const actions = qDue.all(p.id, today);
    const goals = qGoals.all(p.id);
    const row = {
      id: p.id, name: p.name, title: p.title,
      level_name: p.level_name, level_title: p.level_title,
      target_level_name: p.target_level_name, target_level_title: p.target_level_title,
      target_promo_date: p.target_promo_date,
      last_1on1: last ? last.date : null,
      next_1on1_due: nextDue,
      days_until_due: daysBetween(today, nextDue),
      mood: rated ? rated.mood : null,
      mood_date: rated ? rated.date : null,
      open_actions: qOpen.get(p.id).n,
      overdue_actions: actions.filter((a) => a.due_date < today).length,
      open_topics: topics.length,
      next_topic: topics[0]?.text || null,
      latest_win: qWin.get(p.id)?.text || null,
      load: work.reduce((sum, w) => sum + (w.effort || 0), 0),
      open_work: work.length,
      blocked: blocked.length,
      goals_at_risk: goals.filter((g) => g.status === 'at_risk').length,
      goals_off_track: goals.filter((g) => g.status === 'off_track').length,
      last_recognized: lastRecognized,
      recognition_gap: lastRecognized ? daysBetween(lastRecognized, today) : null,
      flight_risk: p.flight_risk,
      promo: p.target_level_id ? qPromo.get(p.id, p.target_level_id) : null,
    };
    row.issues = personIssues(row, { today, actions, goals, blocked, certs: qCerts.all(p.id, addDays(today, 60)) });
    row.needs_attention = row.issues.some((i) => i.tone !== 'info');
    // The worst issue sets the order; several issues move a person up.
    row.urgency = (row.issues[0]?.rank || 0) + row.issues.length * 3;

    const link = `#/people/${p.id}`;
    const bday = daysToAnniversary(p.birthday, today);
    if (bday && bday.days <= 14) upcoming.push({ days: bday.days, text: `${p.name}'s birthday`, link });
    const anniv = daysToAnniversary(p.start_date, today);
    if (anniv && anniv.days <= 14 && anniv.years > 0) upcoming.push({ days: anniv.days, text: `${p.name}'s ${anniv.years}-year work anniversary`, link });
    return row;
  });

  // Problems that don't belong to one person
  const unassigned = db.prepare("SELECT title, status FROM work_items WHERE person_id IS NULL AND status != 'done' ORDER BY id").all();
  const teamGoals = db.prepare("SELECT title, status FROM goals WHERE person_id IS NULL AND status IN ('at_risk', 'off_track') ORDER BY status DESC, due_date, id").all();
  const teamIssues = [
    ...unassigned.filter((w) => w.status === 'blocked').map((w) => ({ tone: 'bad', text: `Blocked, unassigned: ${w.title}`, link: '#/work' })),
    ...teamGoals.map((g) => ({
      tone: g.status === 'off_track' ? 'bad' : 'warn',
      text: `Team goal ${g.status === 'off_track' ? 'off track' : 'at risk'}: ${g.title}`,
      link: '#/goals',
    })),
  ];

  const cycle = db.prepare("SELECT * FROM review_cycles WHERE status = 'open' ORDER BY start_date DESC, id DESC LIMIT 1").get() || null;
  let cycleStages = null;
  if (cycle) {
    cycleStages = db.prepare(`
      SELECT r.stage, COUNT(*) AS n FROM ratings r JOIN people p ON p.id = r.person_id
      WHERE r.cycle_id = ? AND p.archived = 0 GROUP BY r.stage`).all(cycle.id);
    if (cycle.end_date) {
      const d = daysBetween(today, cycle.end_date);
      if (d <= 21) upcoming.push({ days: d, text: `${cycle.name} reviews due`, link: '#/reviews' });
    }
  }
  upcoming.sort((a, b) => a.days - b.days);

  return {
    today, team, upcoming,
    team_issues: teamIssues,
    summary: {
      needs_attention: team.filter((p) => p.needs_attention).length,
      // Overdue and due soon never overlap. Someone with no 1:1 yet is due today.
      one_on_ones_overdue: team.filter((p) => p.days_until_due < 0).length,
      one_on_ones_due_soon: team.filter((p) => p.days_until_due >= 0 && p.days_until_due <= 7).length,
      overloaded: team.filter((p) => p.load > CAPACITY).length,
      blocked: team.reduce((n, p) => n + p.blocked, 0) + unassigned.filter((w) => w.status === 'blocked').length,
      open_work: team.reduce((n, p) => n + p.open_work, 0) + unassigned.length,
      load: team.reduce((n, p) => n + p.load, 0),
    },
    constants: { capacity: CAPACITY, recognition_target: RECOGNITION_GAP_DAYS },
    cycle, cycle_stages: cycleStages,
  };
}

module.exports = { buildDashboard, localDate, addDays, CAPACITY, RECOGNITION_GAP_DAYS };
