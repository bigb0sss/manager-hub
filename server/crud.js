'use strict';
const express = require('express');
const { db } = require('./db');

// Whitelisted tables and writable columns. Anything not listed here cannot be read or written via the API.
const TABLES = {
  people: {
    cols: ['name', 'title', 'level_id', 'email', 'location', 'timezone', 'start_date', 'level_start_date', 'birthday',
      'feedback_pref', 'comm_pref', 'aspirations', 'interests', 'skills', 'personal_notes', 'one_on_one_cadence_days',
      'target_level_id', 'target_promo_date', 'sponsor_notes', 'flight_risk', 'flight_risk_reason', 'share_promo', 'archived', 'competencies', 'competencies_updated_at'],
    order: 'archived, name COLLATE NOCASE',
  },
  levels: { cols: ['name', 'title', 'sort', 'description'], order: 'sort, id' },
  level_criteria: { cols: ['level_id', 'category', 'text', 'sort'], order: 'level_id, sort, id' },
  one_on_ones: { cols: ['person_id', 'date', 'template', 'mood', 'shared_notes', 'private_notes'], order: 'date DESC, id DESC' },
  topics: { cols: ['person_id', 'one_on_one_id', 'text', 'added_by', 'discussed', 'private'], order: 'discussed, id' },
  action_items: {
    cols: ['person_id', 'one_on_one_id', 'text', 'owner', 'due_date', 'done'],
    order: 'done, due_date IS NULL, due_date, id',
  },
  goals: {
    cols: ['person_id', 'parent_id', 'title', 'description', 'kind', 'period', 'status', 'progress', 'due_date', 'shared'],
    order: 'period DESC, id',
  },
  goal_updates: { cols: ['goal_id', 'date', 'progress', 'status', 'note'], order: 'date DESC, id DESC' },
  feedback: { cols: ['person_id', 'date', 'kind', 'source', 'text', 'impact', 'recognized'], order: 'date DESC, id DESC' },
  review_cycles: { cols: ['name', 'start_date', 'end_date', 'status'], order: 'start_date DESC, id DESC' },
  ratings: {
    cols: ['cycle_id', 'person_id', 'performance', 'potential', 'stage', 'summary', 'strengths', 'growth_areas',
      'calibration_notes', 'action_plan'],
    order: 'id',
    upsert: ['cycle_id', 'person_id'],
  },
  promo_status: {
    cols: ['person_id', 'criterion_id', 'status', 'evidence'],
    order: 'id',
    upsert: ['person_id', 'criterion_id'],
    touch: 'updated_at',
  },
  certifications: {
    cols: ['person_id', 'name', 'issuer', 'status', 'target_date', 'earned_date', 'expiry_date', 'credential_id', 'url', 'cost', 'notes'],
    order: 'earned_date DESC, id DESC',
  },
  work_items: {
    cols: ['person_id', 'title', 'status', 'priority', 'due_date', 'link', 'effort', 'promo_relevant', 'notes'],
    order: "CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, due_date IS NULL, due_date, id",
  },
};

// Tables whose changes are kept in the audit log (sensitive / evaluative data).
const AUDITED = new Set(['ratings', 'promo_status', 'people', 'review_cycles']);

function clean(v) {
  if (v === undefined) return undefined;
  if (v === true) return 1;
  if (v === false) return 0;
  if (v === '' || v === null) return null;
  if (typeof v === 'number' || typeof v === 'string') return v;
  return JSON.stringify(v);
}

function pick(cfg, body) {
  const out = {};
  for (const c of cfg.cols) {
    const v = clean(body[c]);
    if (v !== undefined) out[c] = v;
  }
  return out;
}

function audit(table, rowId, action, data) {
  if (!AUDITED.has(table)) return;
  db.prepare('INSERT INTO audit_log (table_name, row_id, action, data) VALUES (?, ?, ?, ?)')
    .run(table, rowId, action, data ? JSON.stringify(data) : null);
}

const getRow = (table, id) => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);

const router = express.Router();

router.param('table', (req, res, next, table) => {
  if (!Object.hasOwn(TABLES, table)) return res.status(404).json({ error: 'Unknown resource' });
  req.cfg = TABLES[table];
  next();
});

router.get('/:table', (req, res) => {
  const where = [];
  const params = [];
  for (const [k, v] of Object.entries(req.query)) {
    if (k !== 'id' && !req.cfg.cols.includes(k)) continue;
    if (v === 'null') where.push(`${k} IS NULL`);
    else { where.push(`${k} = ?`); params.push(String(v)); }
  }
  const sql = `SELECT * FROM ${req.params.table}${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY ${req.cfg.order}`;
  res.json(db.prepare(sql).all(...params));
});

router.get('/:table/:id', (req, res) => {
  const row = getRow(req.params.table, req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

router.post('/:table', (req, res) => {
  const { table } = req.params;
  const cfg = req.cfg;
  const data = pick(cfg, req.body || {});
  if (table === 'action_items' && 'done' in data) data.done_at = data.done ? new Date().toISOString().slice(0, 10) : null;
  const cols = Object.keys(data);
  if (!cols.length) return res.status(400).json({ error: 'No data' });
  const vals = cols.map((c) => data[c]);
  let sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  if (cfg.upsert) {
    const updatable = cols.filter((c) => !cfg.upsert.includes(c));
    if (cfg.touch) updatable.push(cfg.touch);
    const sets = updatable.map((c) => (c === cfg.touch ? `${c} = datetime('now')` : `${c} = excluded.${c}`));
    sql += ` ON CONFLICT (${cfg.upsert.join(', ')}) DO ${sets.length ? 'UPDATE SET ' + sets.join(', ') : 'NOTHING'}`;
  }
  db.prepare(sql).run(...vals);
  let row;
  if (cfg.upsert) {
    row = db.prepare(`SELECT * FROM ${table} WHERE ${cfg.upsert.map((k) => `${k} = ?`).join(' AND ')}`)
      .get(...cfg.upsert.map((k) => data[k]));
  } else {
    row = db.prepare(`SELECT * FROM ${table} WHERE id = last_insert_rowid()`).get();
  }
  audit(table, row && row.id, cfg.upsert ? 'upsert' : 'create', data);
  res.status(201).json(row);
});

router.put('/:table/:id', (req, res) => {
  const { table, id } = req.params;
  const data = pick(req.cfg, req.body || {});
  if (table === 'action_items' && 'done' in data) data.done_at = data.done ? new Date().toISOString().slice(0, 10) : null;
  if (req.cfg.touch) data[req.cfg.touch] = new Date().toISOString();
  const cols = Object.keys(data);
  if (!cols.length) return res.status(400).json({ error: 'No data' });
  const info = db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .run(...cols.map((c) => data[c]), id);
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  audit(table, Number(id), 'update', data);
  res.json(getRow(table, id));
});

router.delete('/:table/:id', (req, res) => {
  const { table, id } = req.params;
  const info = db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  audit(table, Number(id), 'delete', null);
  res.json({ ok: true });
});

module.exports = { router, TABLES };
