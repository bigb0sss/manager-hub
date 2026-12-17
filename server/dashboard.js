'use strict';
const { db } = require('./db');

const RECOGNITION_GAP_DAYS = 42;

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
  const qRec = db.prepare('SELECT MAX(date) AS d FROM feedback WHERE person_id = ? AND recognized = 1');
  const qTopics = db.prepare("SELECT COUNT(*) AS n FROM topics WHERE person_id = ? AND discussed = 0");
  const qPromo = db.prepare(`
    SELECT COUNT(c.id) AS total,
      COALESCE(SUM(CASE WHEN ps.status = 'demonstrating' THEN 1 ELSE 0 END), 0) AS demonstrating,
      COALESCE(SUM(CASE WHEN ps.status = 'developing' THEN 1 ELSE 0 END), 0) AS developing
    FROM level_criteria c
    LEFT JOIN promo_status ps ON ps.criterion_id = c.id AND ps.person_id = ?
    WHERE c.level_id = ?`);

  const alerts = [];
  const upcoming = [];

  const team = people.map((p) => {
    const recent = qLast.all(p.id);
    const last = recent[0] || null;
    const cadence = p.one_on_one_cadence_days || 7;
    const nextDue = last ? addDays(last.date, cadence) : today;
    const daysUntilDue = daysBetween(today, nextDue);
    const lastRecognized = qRec.get(p.id).d;
    const recognitionGap = lastRecognized ? daysBetween(lastRecognized, today) : null;
    const promo = p.target_level_id ? qPromo.get(p.id, p.target_level_id) : null;
    const row = {
      id: p.id, name: p.name, title: p.title,
      level_name: p.level_name, level_title: p.level_title,
      target_level_name: p.target_level_name, target_level_title: p.target_level_title,
      target_promo_date: p.target_promo_date,
      last_1on1: last ? last.date : null,
      next_1on1_due: nextDue,
      days_until_due: daysUntilDue,
      moods: recent.map((r) => r.mood).filter((m) => m != null).reverse(),
      open_actions: qOpen.get(p.id).n,
      open_topics: qTopics.get(p.id).n,
      last_recognized: lastRecognized,
      recognition_gap: recognitionGap,
      flight_risk: p.flight_risk,
      promo,
    };

    const link = `#/people/${p.id}`;
    if (!last) alerts.push({ tone: 'warn', text: `No 1:1 logged with ${p.name} yet`, link: `${link}/one-on-ones` });
    else if (daysUntilDue < 0) alerts.push({ tone: 'bad', text: `1:1 with ${p.name} is ${-daysUntilDue}d overdue`, link: `${link}/one-on-ones` });
    if (recognitionGap === null || recognitionGap > RECOGNITION_GAP_DAYS) {
      alerts.push({
        tone: 'warn',
        text: recognitionGap === null
          ? `You haven't logged public recognition for ${p.name}`
          : `${recognitionGap}d since you publicly recognized ${p.name}`,
        link: `${link}/feedback`,
      });
    }
    if (p.flight_risk === 'high') alerts.push({ tone: 'bad', text: `${p.name} is flagged high flight risk`, link });
    // An unrated 1:1 must not clear a low-mood alert, so use the latest rated one.
    const rated = qLastRated.get(p.id);
    if (rated && rated.mood <= 2) {
      const when = new Date(toUTC(rated.date)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
      alerts.push({ tone: 'warn', text: `${p.name}'s last rated mood was ${rated.mood}/5 on ${when}`, link: `${link}/one-on-ones` });
    }
    if (p.target_promo_date) {
      const d = daysBetween(today, p.target_promo_date);
      if (d >= 0 && d <= 60) alerts.push({ tone: 'info', text: `${p.name}'s promotion target is in ${d}d`, link: `${link}/promotion` });
    }

    const bday = daysToAnniversary(p.birthday, today);
    if (bday && bday.days <= 14) upcoming.push({ days: bday.days, text: `${p.name}'s birthday`, link });
    const anniv = daysToAnniversary(p.start_date, today);
    if (anniv && anniv.days <= 14 && anniv.years > 0) upcoming.push({ days: anniv.days, text: `${p.name}'s ${anniv.years}-year work anniversary`, link });
    return row;
  });

  // Certificates that expired or expire within 60 days
  const certs = db.prepare(`
    SELECT c.name, c.expiry_date, p.id AS person_id, p.name AS person_name FROM certifications c JOIN people p ON p.id = c.person_id
    WHERE p.archived = 0 AND c.status = 'earned' AND c.expiry_date IS NOT NULL AND c.expiry_date <= ? ORDER BY c.expiry_date`).all(addDays(today, 60));
  for (const c of certs) {
    const d = daysBetween(today, c.expiry_date);
    alerts.push({
      tone: d < 0 ? 'warn' : 'info',
      text: d < 0 ? `${c.person_name}'s ${c.name} expired ${-d}d ago` : `${c.person_name}'s ${c.name} expires in ${d}d`,
      link: `#/people/${c.person_id}/certificates`,
    });
  }

  const overdueActions = db.prepare(`
    SELECT a.*, p.name AS person_name FROM action_items a JOIN people p ON p.id = a.person_id
    WHERE a.done = 0 AND a.due_date IS NOT NULL AND a.due_date < ? AND p.archived = 0
    ORDER BY a.due_date`).all(today);
  if (overdueActions.length) alerts.push({ tone: 'bad', text: `${overdueActions.length} overdue action item(s)`, link: '#/one-on-ones' });

  const goalsAtRisk = db.prepare(`
    SELECT g.*, p.name AS person_name FROM goals g LEFT JOIN people p ON p.id = g.person_id
    WHERE g.status IN ('at_risk', 'off_track') AND (p.id IS NULL OR p.archived = 0)
    ORDER BY g.status DESC, g.due_date`).all();

  const recentWins = db.prepare(`
    SELECT f.*, p.name AS person_name FROM feedback f JOIN people p ON p.id = f.person_id
    WHERE f.kind IN ('win', 'praise', 'peer', 'stakeholder') ORDER BY f.date DESC, f.id DESC LIMIT 6`).all();

  const cycle = db.prepare("SELECT * FROM review_cycles WHERE status = 'open' ORDER BY start_date DESC, id DESC LIMIT 1").get() || null;
  let cycleStages = null;
  if (cycle) {
    cycleStages = db.prepare('SELECT stage, COUNT(*) AS n FROM ratings WHERE cycle_id = ? GROUP BY stage').all(cycle.id);
    if (cycle.end_date) {
      const d = daysBetween(today, cycle.end_date);
      if (d >= 0 && d <= 21) alerts.push({ tone: 'info', text: `Review cycle "${cycle.name}" ends in ${d}d`, link: '#/reviews' });
    }
  }

  upcoming.sort((a, b) => a.days - b.days);
  const order = { bad: 0, warn: 1, info: 2 };
  alerts.sort((a, b) => order[a.tone] - order[b.tone]);

  return {
    today, team, alerts, upcoming,
    overdue_actions: overdueActions,
    goals_at_risk: goalsAtRisk,
    recent_wins: recentWins,
    cycle, cycle_stages: cycleStages,
  };
}

module.exports = { buildDashboard, localDate };
