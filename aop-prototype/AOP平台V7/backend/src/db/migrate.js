import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTransaction } from './index.js';

const migrationsDir = path.dirname(fileURLToPath(new URL('./migrations/001_init.sql', import.meta.url)));

/**
 * 执行建表语句。SQL 使用 IF NOT EXISTS，可重复执行。
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function migrate(db) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  withTransaction(db, () => {
    for (const file of files) {
      db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
    }
  });
}
