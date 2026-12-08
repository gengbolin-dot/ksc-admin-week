import { withTransaction } from '../../db/index.js';
import { nowIso } from '../../lib/clock.js';

function mapRow(row) {
  if (!row) return null;
  return {
    key: row.key,
    value: row.value,
    updatedAt: row.updated_at
  };
}

export class StateRepository {
  /** @param {import('node:sqlite').DatabaseSync} db */
  constructor(db) {
    this.db = db;
  }

  list() {
    return this.db
      .prepare('SELECT key, value, updated_at FROM app_state ORDER BY key ASC')
      .all()
      .map(mapRow);
  }

  get(key) {
    return mapRow(
      this.db.prepare('SELECT key, value, updated_at FROM app_state WHERE key = ?').get(key)
    );
  }

  put(key, value) {
    const updatedAt = nowIso();
    this.db.prepare(`
      INSERT INTO app_state (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value, updatedAt);
    return { key, value, updatedAt };
  }

  putMany(items) {
    return withTransaction(this.db, () => items.map((item) => this.put(item.key, item.value)));
  }

  remove(key) {
    const result = this.db.prepare('DELETE FROM app_state WHERE key = ?').run(key);
    return result.changes > 0;
  }
}
