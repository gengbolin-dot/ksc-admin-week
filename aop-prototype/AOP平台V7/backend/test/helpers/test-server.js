import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createDatabase } from '../../src/db/index.js';
import { migrate } from '../../src/db/migrate.js';
import { seedIfEmpty } from '../../src/db/seed.js';
import { createApp } from '../../src/app.js';

export async function startTestServer() {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aop-uploads-'));
  const db = createDatabase(':memory:');
  migrate(db);
  seedIfEmpty(db);

  const app = createApp({ db, uploadDir });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const { port } = server.address();

  return {
    db,
    uploadDir,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
      fs.rmSync(uploadDir, { recursive: true, force: true });
    }
  };
}

export async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null
  };
}
