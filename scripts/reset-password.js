#!/usr/bin/env node
'use strict';
// Removes the password and signs out every session. Next visit to http://localhost:<port> asks for a new password.
const { db } = require('../server/db');

db.prepare("DELETE FROM settings WHERE key = 'password_hash'").run();
db.prepare('DELETE FROM sessions').run();
console.log('Password cleared. Open the app on this computer (http://localhost:3000) to set a new one.');
