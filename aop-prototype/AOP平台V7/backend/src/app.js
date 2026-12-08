import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { createEmployeeRouter } from './modules/employee/routes.js';
import { createStateRouter } from './modules/state/routes.js';
import { HttpError } from './lib/http-error.js';
import { fail } from './lib/response.js';

function requestLogger(req, res, next) {
  if (config.nodeEnv === 'test') return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)}ms`);
  });
  next();
}

function corsOrigin() {
  if (!config.corsOrigin || config.corsOrigin === '*') return '*';
  return config.corsOrigin.split(',').map((item) => item.trim()).filter(Boolean);
}

export function createApp({ db, uploadDir = config.uploadDir } = {}) {
  if (!db) throw new Error('createApp 需要传入数据库实例');

  const app = express();
  app.disable('x-powered-by');

  app.use(cors({ origin: corsOrigin() }));
  app.use(express.json({ limit: '50mb' }));
  app.use(requestLogger);

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      data: {
        status: 'ok',
        service: 'aop-backend',
        version: '1.0.0',
        time: new Date().toISOString()
      }
    });
  });

  app.use('/v1/employee', createEmployeeRouter({ db, uploadDir }));
  app.use('/v1/state', createStateRouter({ db }));

  app.use('/uploads', express.static(uploadDir, {
    maxAge: '7d',
    fallthrough: true,
    index: false
  }));

  app.use((req, res) => fail(res, 404, 'NOT_FOUND', `接口不存在: ${req.method} ${req.path}`));

  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) {
      return fail(res, error.status, error.code, error.message, error.details);
    }

    if (error?.type === 'entity.parse.failed') {
      return fail(res, 400, 'INVALID_JSON', '请求体不是合法 JSON');
    }
    if (error?.code === 'LIMIT_FILE_SIZE') {
      return fail(res, 413, 'PAYLOAD_TOO_LARGE', `单张图片不能超过 ${Math.round(config.maxUploadBytes / 1024 / 1024)}MB`);
    }
    if (error?.code === 'LIMIT_FILE_COUNT') {
      return fail(res, 400, 'TOO_MANY_FILES', `最多上传 ${config.maxImagesPerRecord} 张图片`);
    }
    if (error?.code === 'LIMIT_UNEXPECTED_FILE') {
      return fail(res, 400, 'UNEXPECTED_FILE', '上传字段不正确，请使用 images 字段');
    }

    console.error('[unhandled]', error);
    return fail(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  });

  return app;
}
