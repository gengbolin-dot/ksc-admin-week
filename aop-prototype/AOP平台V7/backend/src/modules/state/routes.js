import express from 'express';
import { notFound } from '../../lib/http-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { ok } from '../../lib/response.js';
import { StateRepository } from './repository.js';
import { StateService } from './service.js';

/**
 * 通用应用状态路由。用于把原型 localStorage 全量持久化到 SQLite。
 * @param {{ db: import('node:sqlite').DatabaseSync }} options
 */
export function createStateRouter({ db }) {
  const repository = new StateRepository(db);
  const service = new StateService(repository, db);
  const router = express.Router();

  router.get('/', asyncHandler(async (_req, res) => {
    return ok(res, service.list());
  }));

  router.post('/batch', asyncHandler(async (req, res) => {
    return ok(res, service.putMany(req.body?.items || []));
  }));

  router.get('/:key', asyncHandler(async (req, res) => {
    const item = service.get(req.params.key);
    if (!item) throw notFound('状态不存在');
    return ok(res, item);
  }));

  router.put('/:key', asyncHandler(async (req, res) => {
    return ok(res, service.put(req.params.key, req.body?.value));
  }));

  router.delete('/:key', asyncHandler(async (req, res) => {
    const deleted = service.remove(req.params.key);
    if (!deleted) throw notFound('状态不存在');
    return ok(res, { key: req.params.key, deleted: true });
  }));

  return router;
}
