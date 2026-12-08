import fs from 'node:fs';
import { withTransaction } from './index.js';

const migrationFile = new URL('./migrations/001_init.sql', import.meta.url);

/**
 * 执行建表语句。SQL 使用 IF NOT EXISTS，可重复执行。
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function migrate(db) {
  const sql = fs.readFileSync(migrationFile, 'utf8');
  withTransaction(db, () => {
    db.exec(sql);
  });
}
