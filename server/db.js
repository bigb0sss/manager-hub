'use strict';
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
try { fs.chmodSync(DATA_DIR, 0o700); } catch { /* best effort */ }
const DB_PATH = path.join(DATA_DIR, 'manager.db');

const db = new DatabaseSync(DB_PATH);
try { fs.chmodSync(DB_PATH, 0o600); } catch { /* best effort */ }
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  at TEXT DEFAULT (datetime('now')),
  table_name TEXT, row_id INTEGER, action TEXT, data TEXT
);

CREATE TABLE IF NOT EXISTS levels (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT,
  sort INTEGER DEFAULT 0,
  description TEXT
);
CREATE TABLE IF NOT EXISTS level_criteria (
  id INTEGER PRIMARY KEY,
  level_id INTEGER NOT NULL REFERENCES levels(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  text TEXT NOT NULL,
  sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT,
  level_id INTEGER REFERENCES levels(id) ON DELETE SET NULL,
  email TEXT, location TEXT, timezone TEXT,
  start_date TEXT, level_start_date TEXT, birthday TEXT,
  feedback_pref TEXT, comm_pref TEXT,
  aspirations TEXT, interests TEXT, skills TEXT, personal_notes TEXT,
  one_on_one_cadence_days INTEGER DEFAULT 7,
  target_level_id INTEGER REFERENCES levels(id) ON DELETE SET NULL,
  target_promo_date TEXT, sponsor_notes TEXT,
  flight_risk TEXT DEFAULT 'low', flight_risk_reason TEXT,
  share_token TEXT UNIQUE, share_promo INTEGER DEFAULT 0,
  archived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS one_on_ones (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  template TEXT,
  mood INTEGER,
  shared_notes TEXT,
  private_notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  one_on_one_id INTEGER REFERENCES one_on_ones(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  added_by TEXT DEFAULT 'me',
  discussed INTEGER DEFAULT 0,
  private INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS action_items (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  one_on_one_id INTEGER REFERENCES one_on_ones(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  owner TEXT DEFAULT 'them',
  due_date TEXT,
  done INTEGER DEFAULT 0,
  done_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY,
  person_id INTEGER REFERENCES people(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  kind TEXT DEFAULT 'delivery',
  period TEXT,
  status TEXT DEFAULT 'on_track',
  progress INTEGER DEFAULT 0,
  due_date TEXT,
  shared INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS goal_updates (
  id INTEGER PRIMARY KEY,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  date TEXT,
  progress INTEGER,
  status TEXT,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  date TEXT,
  kind TEXT DEFAULT 'win',
  source TEXT,
  text TEXT NOT NULL,
  impact TEXT,
  recognized INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS review_cycles (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  start_date TEXT,
  end_date TEXT,
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ratings (
  id INTEGER PRIMARY KEY,
  cycle_id INTEGER NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  performance INTEGER,
  potential INTEGER,
  stage TEXT DEFAULT 'not_started',
  summary TEXT, strengths TEXT, growth_areas TEXT,
  calibration_notes TEXT, action_plan TEXT,
  UNIQUE (cycle_id, person_id)
);

CREATE TABLE IF NOT EXISTS promo_status (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  criterion_id INTEGER NOT NULL REFERENCES level_criteria(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'not_started',
  evidence TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE (person_id, criterion_id)
);

CREATE TABLE IF NOT EXISTS certifications (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  issuer TEXT,
  status TEXT DEFAULT 'earned',
  target_date TEXT,
  earned_date TEXT,
  expiry_date TEXT,
  credential_id TEXT,
  url TEXT,
  cost TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS work_items (
  id INTEGER PRIMARY KEY,
  person_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status TEXT DEFAULT 'todo',
  priority TEXT DEFAULT 'medium',
  due_date TEXT,
  link TEXT,
  effort INTEGER DEFAULT 1,
  promo_relevant INTEGER DEFAULT 0,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Starter career framework for a brand-new database (edit it in the app: Level framework page).
// Other frameworks can be added later with: npm run framework -- offsec
function seed() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM levels').get().n;
  if (count > 0) return;
  require('./frameworks').installFramework(db, tx, 'offsec');
}
seed();

// Lightweight migrations for databases created by earlier versions.
function addColumn(table, column, type) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}
addColumn('people', 'competencies', 'TEXT');            // JSON: { communication: 4, delivery: 3, ... }
addColumn('people', 'competencies_updated_at', 'TEXT');

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value);
}

module.exports = { db, tx, DB_PATH, DATA_DIR, getSetting, setSetting };
