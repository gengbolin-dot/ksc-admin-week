import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function intEnv(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveFromRoot(value, fallback) {
  const raw = value || fallback;
  return path.isAbsolute(raw) ? raw : path.resolve(root, raw);
}

export const config = {
  root,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: intEnv(process.env.PORT, 4137),
  dbPath: resolveFromRoot(process.env.DB_PATH, 'data/aop.sqlite'),
  uploadDir: resolveFromRoot(process.env.UPLOAD_DIR, 'uploads'),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  maxUploadBytes: intEnv(process.env.MAX_UPLOAD_BYTES, 10 * 1024 * 1024),
  maxImagesPerRecord: intEnv(process.env.MAX_IMAGES_PER_RECORD, 8),
  maxStateBytes: intEnv(process.env.MAX_STATE_BYTES, 50 * 1024 * 1024),
  seedOnStart: process.env.SEED_ON_START !== 'false'
};
