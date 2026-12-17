// Adds a career framework's levels to the existing database, after the levels you already have.
// Existing levels, people and promotion checklists are not touched; levels with the same title are skipped.
// Usage: npm run framework -- offsec      (or: software)
const { db, tx } = require('../server/db');
const { FRAMEWORKS, installFramework } = require('../server/frameworks');

const key = process.argv[2];
if (!key || !FRAMEWORKS[key]) {
  console.error(`Usage: npm run framework -- <${Object.keys(FRAMEWORKS).join('|')}>`);
  process.exit(1);
}
const added = installFramework(db, tx, key);
if (!added.length) console.log('Nothing to add: those levels already exist.');
for (const l of added) console.log(`Added ${l.name} · ${l.title} (${l.criteria} criteria)`);
