'use strict';
/*
 * Read-mostly view for a direct report, reached through an unguessable link (/s/<token>).
 * Only data explicitly meant for the report is exposed: never private notes, private topics,
 * ratings, flight risk, wins log or the work tracker.
 */
const crypto = require('crypto');
const express = require('express');
const { db } = require('./db');
const { localDate, addDays } = require('./dashboard');
const { assignPersonColors } = require('../public/js/person-colors.mjs');

const router = express.Router();

function personForToken(token) {
  if (!token || token.length < 20) return null;
  return db.prepare('SELECT * FROM people WHERE share_token = ? AND archived = 0').get(token) || null;
}

router.use('/:token', (req, res, next) => {
  const person = personForToken(req.params.token);
  if (!person) return res.status(404).json({ error: 'This link is invalid or was revoked' });
  req.person = person;
  next();
});

router.get('/:token', (req, res) => {
  const p = req.person;
  const level = p.level_id ? db.prepare('SELECT name, title FROM levels WHERE id = ?').get(p.level_id) : null;
  const target = p.target_level_id ? db.prepare('SELECT name, title FROM levels WHERE id = ?').get(p.target_level_id) : null;

  const topics = db.prepare('SELECT id, text, added_by, created_at FROM topics WHERE person_id = ? AND discussed = 0 AND private = 0 ORDER BY id').all(p.id);
  const actions = db.prepare(`SELECT id, text, owner, due_date, done, done_at FROM action_items
    WHERE person_id = ? AND (done = 0 OR done_at >= ?) ORDER BY done, due_date IS NULL, due_date`).all(p.id, addDays(localDate(), -30));
  const meetings = db.prepare(`SELECT id, date, shared_notes FROM one_on_ones WHERE person_id = ? AND shared_notes IS NOT NULL AND shared_notes != ''
    ORDER BY date DESC LIMIT 10`).all(p.id);
  const goals = db.prepare(`SELECT id, person_id, parent_id, title, description, kind, period, status, progress, due_date FROM goals
    WHERE shared = 1 AND (person_id = ? OR person_id IS NULL) ORDER BY person_id IS NULL, period DESC, id`).all(p.id);

  let promo = null;
  if (p.share_promo && p.target_level_id) {
    promo = {
      criteria: db.prepare(`SELECT c.id, c.category, c.text, COALESCE(ps.status, 'not_started') AS status
        FROM level_criteria c LEFT JOIN promo_status ps ON ps.criterion_id = c.id AND ps.person_id = ?
        WHERE c.level_id = ? ORDER BY c.sort, c.id`).all(p.id, p.target_level_id),
    };
  }

  // Same color the manager sees. Only this person's class names leave the server.
  const color = assignPersonColors(db.prepare('SELECT id, archived FROM people').all()).get(p.id);
  res.json({
    person: { name: p.name, title: p.title, color, level, target_level: target },
    topics, actions, meetings, goals, promo,
  });
});

router.post('/:token/topics', (req, res) => {
  const text = String((req.body && req.body.text) || '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'Topic is empty' });
  const open = db.prepare('SELECT COUNT(*) AS n FROM topics WHERE person_id = ? AND discussed = 0').get(req.person.id).n;
  if (open >= 50) return res.status(429).json({ error: 'Too many open topics' });
  db.prepare("INSERT INTO topics (person_id, text, added_by) VALUES (?, ?, 'them')").run(req.person.id, text);
  res.status(201).json({ ok: true });
});

// The report may tick off action items they own.
router.put('/:token/actions/:id', (req, res) => {
  const done = req.body && req.body.done ? 1 : 0;
  const info = db.prepare(`UPDATE action_items SET done = ?, done_at = CASE WHEN ? = 1 THEN ? ELSE NULL END
    WHERE id = ? AND person_id = ? AND owner = 'them'`).run(done, done, localDate(), req.params.id, req.person.id);
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

/** Manager-side helpers (mounted behind auth). */
const manage = express.Router();
manage.post('/people/:id/share', (req, res) => {
  const token = crypto.randomBytes(24).toString('base64url');
  // A brand-new link starts without the promotion checklist; regenerating keeps the current choice.
  const info = db.prepare(`UPDATE people SET share_promo = CASE WHEN share_token IS NULL THEN 0 ELSE share_promo END,
    share_token = ? WHERE id = ?`).run(token, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ token });
});
manage.delete('/people/:id/share', (req, res) => {
  db.prepare('UPDATE people SET share_token = NULL, share_promo = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = { router, manage };
