import { config } from '../config.js';
import { createDatabase } from './index.js';
import { migrate } from './migrate.js';
import { seedIfEmpty } from './seed.js';

const db = createDatabase(config.dbPath);
try {
  migrate(db);
  const seeded = seedIfEmpty(db);
  console.log(seeded ? '[seed] 已写入示例数据' : '[seed] 已有数据，跳过');
} finally {
  db.close();
}
