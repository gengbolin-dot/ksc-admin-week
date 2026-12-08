import { config } from '../config.js';
import { createDatabase } from './index.js';
import { migrate } from './migrate.js';

const db = createDatabase(config.dbPath);
try {
  migrate(db);
  console.log(`[migrate] ok: ${config.dbPath}`);
} finally {
  db.close();
}
