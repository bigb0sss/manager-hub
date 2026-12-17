#!/usr/bin/env node
'use strict';
// Writes a consistent copy of the SQLite database to ./backups/manager-YYYY-MM-DD-HHMMSS.db
const fs = require('fs');
const path = require('path');
const { db } = require('../server/db');

const dir = path.join(__dirname, '..', 'backups');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const file = path.join(dir, `manager-${stamp}.db`);
db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
fs.chmodSync(file, 0o600);
console.log(`Backup written to ${file}`);
