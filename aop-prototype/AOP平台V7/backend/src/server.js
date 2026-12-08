import { createServer } from 'node:http';
import { config } from './config.js';
import { createDatabase } from './db/index.js';
import { migrate } from './db/migrate.js';
import { seedIfEmpty } from './db/seed.js';
import { createApp } from './app.js';

const db = createDatabase(config.dbPath);
migrate(db);

if (config.seedOnStart) {
  const seeded = seedIfEmpty(db);
  console.log(seeded ? '[seed] 已写入示例数据' : '[seed] 已有数据，跳过');
}

const app = createApp({ db });
const server = createServer(app);

server.listen(config.port, () => {
  console.log(`[server] AOP backend 已启动: http://localhost:${config.port}`);
  console.log(`[server] 数据库: ${config.dbPath}`);
  console.log(`[server] 上传目录: ${config.uploadDir}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] 收到 ${signal}，正在关闭...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
