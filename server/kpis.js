'use strict';
/*
 * KPI data for the dashboard charts. All numbers are computed from the live tables
 * for active (non-archived) people over a window of N weeks ending this week.
 */
const { db } = require('./db');
const { localDate, CAPACITY, RECOGNITION_GAP_DAYS } = require('./dashboard');

const toUTC = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (s, n) => new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
const POSITIVE = ['win', 'praise', 'peer', 'stakeholder'];
const COMPETENCY_KEYS = ['communication', 'delivery', 'technical', 'problem_solving', 'quality', 'ownership',
  'collaboration', 'initiative', 'adaptability', 'mentoring'];

/** Monday of the week containing `date` (YYYY-MM-DD). */
function weekStart(date) {
  const dow = new Date(toUTC(date)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

function buildKpis(weeks = 12) {
  const today = localDate();
  const thisWeek = weekStart(today);
  const starts = Array.from({ length: weeks }, (_, i) => addDays(thisWeek, -7 * (weeks - 1 - i)));
  const from = starts[0];
  const people = db.prepare('SELECT * FROM people WHERE archived = 0 ORDER BY name COLLATE NOCASE').all();
  const ids = people.map((p) => p.id);
  const inTeam = (pid) => ids.includes(pid);

  // ---------- Weekly series ----------
  const meetings = db.prepare('SELECT person_id, date, mood FROM one_on_ones WHERE date >= ? AND date <= ?').all(addDays(from, -56), today)
    .filter((m) => inTeam(m.person_id));
  const feedback = db.prepare('SELECT person_id, date, kind, recognized FROM feedback WHERE date >= ? AND date <= ?').all(addDays(from, -60), today)
    .filter((f) => inTeam(f.person_id));

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  // Team mood is the average of each person's average, so people with more frequent 1:1s don't count for more.
  const teamMood = (rated) => {
    const byPerson = new Map();
    for (const m of rated) byPerson.set(m.person_id, [...(byPerson.get(m.person_id) || []), m.mood]);
    return avg([...byPerson.values()].map(avg));
  };

  const weekly = starts.map((ws) => {
    const we = addDays(ws, 6);
    const inWeek = (d) => d >= ws && d <= we;
    const wm = meetings.filter((m) => inWeek(m.date));
    const rated = wm.filter((m) => m.mood != null);
    const mood = teamMood(rated);
    const wf = feedback.filter((f) => inWeek(f.date));
    return {
      week: ws,
      one_on_ones: wm.length,
      mood: mood == null ? null : Math.round(mood * 10) / 10,
      mood_n: rated.length,
      wins: wf.filter((f) => POSITIVE.includes(f.kind)).length,
      constructive: wf.filter((f) => f.kind === 'constructive').length,
    };
  });

  // ---------- Headline KPIs with deltas ----------
  const moodBetween = (a, b) => teamMood(meetings.filter((m) => m.date >= a && m.date <= b && m.mood != null));
  const moodNow = moodBetween(addDays(today, -27), today);
  const moodPrev = moodBetween(addDays(today, -55), addDays(today, -28));
  const winsBetween = (a, b) => feedback.filter((f) => f.date >= a && f.date <= b && POSITIVE.includes(f.kind)).length;
  const winsNow = winsBetween(addDays(today, -29), today);
  const winsPrev = winsBetween(addDays(today, -59), addDays(today, -30));

  // 1:1 cadence adherence over the window: held / expected, per person and overall
  const windowDays = daysBetween(from, today) + 1;
  // Count expected 1:1s only from when tracking began for that person (first logged 1:1,
  // else when they were added), so history from before using the app doesn't count as missed.
  const qFirst = db.prepare('SELECT MIN(date) AS d FROM one_on_ones WHERE person_id = ?');
  const adherence = people.map((p) => {
    const cadence = p.one_on_one_cadence_days || 7;
    // created_at is stored in UTC; count from the local day it falls on.
    const trackedSince = qFirst.get(p.id).d || (p.created_at ? localDate(new Date(`${p.created_at.replace(' ', 'T')}Z`)) : today);
    const startedInWindow = trackedSince > from ? trackedSince : from;
    const days = Math.max(1, daysBetween(startedInWindow, today) + 1);
    const expected = Math.max(1, Math.ceil(days / cadence));
    const held = meetings.filter((m) => m.person_id === p.id && m.date >= from).length;
    return { id: p.id, name: p.name, held, expected, cadence, since: startedInWindow, pct: Math.min(100, Math.round((held / expected) * 100)) };
  });
  const heldTotal = adherence.reduce((s, a) => s + Math.min(a.held, a.expected), 0);
  const expectedTotal = adherence.reduce((s, a) => s + a.expected, 0);

  // ---------- Goals ----------
  const goals = db.prepare(`SELECT g.status, g.progress FROM goals g LEFT JOIN people p ON p.id = g.person_id
    WHERE g.status != 'dropped' AND (g.person_id IS NULL OR p.archived = 0)`).all();
  const goalCounts = { done: 0, on_track: 0, at_risk: 0, off_track: 0 };
  goals.forEach((g) => { if (g.status in goalCounts) goalCounts[g.status]++; });
  const activeGoals = goals.filter((g) => g.status !== 'done');

  // ---------- Per-person snapshots ----------
  const lastRec = db.prepare('SELECT MAX(date) AS d FROM feedback WHERE person_id = ? AND recognized = 1');
  const recognition = people.map((p) => {
    const d = lastRec.get(p.id).d;
    return { id: p.id, name: p.name, last: d, days: d ? daysBetween(d, today) : null };
  });

  const qPromo = db.prepare(`SELECT COUNT(c.id) AS total,
      COALESCE(SUM(ps.status = 'demonstrating'), 0) AS demonstrating,
      COALESCE(SUM(ps.status = 'developing'), 0) AS developing
    FROM level_criteria c LEFT JOIN promo_status ps ON ps.criterion_id = c.id AND ps.person_id = ? WHERE c.level_id = ?`);
  const qLevel = db.prepare('SELECT name, title FROM levels WHERE id = ?');
  const promotion = people.filter((p) => p.target_level_id).map((p) => {
    const r = qPromo.get(p.id, p.target_level_id);
    const lvl = qLevel.get(p.target_level_id) || {};
    return { id: p.id, name: p.name, target: lvl.name || '', target_title: lvl.title || '', target_date: p.target_promo_date,
      total: r.total, demonstrating: r.demonstrating, developing: r.developing,
      not_started: r.total - r.demonstrating - r.developing };
  });

  const workload = people.map((p) => {
    const r = db.prepare("SELECT COALESCE(SUM(effort), 0) AS pts, COUNT(*) AS n, COALESCE(SUM(status = 'blocked'), 0) AS blocked FROM work_items WHERE person_id = ? AND status != 'done'").get(p.id);
    return { id: p.id, name: p.name, points: r.pts, items: r.n, blocked: r.blocked };
  });

  const competencies = people.map((p) => {
    let c = {};
    try { c = p.competencies ? JSON.parse(p.competencies) : {}; } catch { c = {}; }
    return { id: p.id, name: p.name, scores: Object.fromEntries(COMPETENCY_KEYS.map((k) => [k, c[k] || null])) };
  });

  return {
    today, weeks, window_from: from, window_days: windowDays,
    constants: { capacity: CAPACITY, recognition_target: RECOGNITION_GAP_DAYS },
    headline: {
      mood: { value: moodNow, previous: moodPrev },
      adherence: { value: expectedTotal ? Math.round((heldTotal / expectedTotal) * 100) : null, held: heldTotal, expected: expectedTotal },
      wins: { value: winsNow, previous: winsPrev },
      goals: {
        on_track_pct: goals.length ? Math.round(((goalCounts.on_track + goalCounts.done) / goals.length) * 100) : null,
        total: goals.length,
        avg_progress: activeGoals.length ? Math.round(avg(activeGoals.map((g) => g.progress || 0))) : null,
      },
    },
    weekly, adherence, goals: goalCounts, recognition, promotion, workload, competencies,
  };
}

module.exports = { buildKpis };
