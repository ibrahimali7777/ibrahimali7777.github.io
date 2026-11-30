'use strict';
// Deletes the local database so the next start re-seeds the demo data.  Run: npm run reset
const fs = require('node:fs');
const path = require('node:path');
const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
for (const f of ['restaurant.db', 'restaurant.db-wal', 'restaurant.db-shm']) {
  const p = path.join(dir, f);
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('removed', p); }
}
console.log('Database reset. Run "npm start" to re-seed.');
