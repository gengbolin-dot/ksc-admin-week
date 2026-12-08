import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { config } from '../../config.js';
import { HttpError, badRequest } from '../../lib/http-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { ok } from '../../lib/response.js';
import { EmployeeRepository } from './repository.js';
import { EmployeeService } from './service.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

function safeUnlink(filePath) {
  fs.promises.unlink(filePath).catch(() => {});
}

function cleanupFiles(files) {
  for (const file of files || []) {
    if (file?.path) safeUnlink(file.path);
  }
}

function operatorOf(req) {
  const raw = req.get('X-Operator') || req.body?.operator || 'system';
  return String(raw).trim().slice(0, 80) || 'system';
}

/**
 * 创建员工体验模块路由。
 * @param {{ db: import('node:sqlite').DatabaseSync, uploadDir?: string }} options
 */
export function createEmployeeRouter({ db, uploadDir = config.uploadDir }) {
  const repository = new EmployeeRepository(db);
  const service = new EmployeeService(repository);
  const router = express.Router();

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, callback) => {
        fs.mkdirSync(uploadDir, { recursive: true });
        callback(null, uploadDir);
      },
      filename: (_req, file, callback) => {
        const ext = EXTENSIONS[file.mimetype] || '.bin';
        callback(null, `${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 12)}${ext}`);
      }
    }),
    limits: {
      fileSize: config.maxUploadBytes,
      files: config.maxImagesPerRecord
    },
    fileFilter: (_req, file, callback) => {
      if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
        callback(new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '仅支持 JPG / PNG / WebP / GIF 图片'));
        return;
      }
      callback(null, true);
    }
  });

  /* ---------------- 汇总 ---------------- */

  router.get('/summary', asyncHandler(async (req, res) => {
    return ok(res, service.summary(req.query));
  }));

  /* ---------------- 活动台账 ---------------- */

  router.get('/activities', asyncHandler(async (req, res) => {
    return ok(res, service.listActivities(req.query));
  }));

  router.post('/activities', asyncHandler(async (req, res) => {
    return ok(res, service.createActivity(req.body, operatorOf(req)), 201);
  }));

  router.get('/activities/:id', asyncHandler(async (req, res) => {
    return ok(res, service.getActivity(req.params.id));
  }));

  router.put('/activities/:id', asyncHandler(async (req, res) => {
    return ok(res, service.updateActivity(req.params.id, req.body, operatorOf(req)));
  }));

  router.patch('/activities/:id', asyncHandler(async (req, res) => {
    return ok(res, service.updateActivity(req.params.id, req.body, operatorOf(req)));
  }));

  router.delete('/activities/:id', asyncHandler(async (req, res) => {
    return ok(res, service.deleteActivity(req.params.id, operatorOf(req)));
  }));

  router.get('/activities/:id/history', asyncHandler(async (req, res) => {
    return ok(res, service.listActivityHistory(req.params.id));
  }));

  /* ---------------- 特色下午茶 ---------------- */

  router.get('/tea-records', asyncHandler(async (req, res) => {
    return ok(res, service.listTeaRecords(req.query));
  }));

  router.post('/tea-records', asyncHandler(async (req, res) => {
    return ok(res, service.createTeaRecord(req.body), 201);
  }));

  router.get('/tea-records/:id', asyncHandler(async (req, res) => {
    return ok(res, service.getTeaRecord(req.params.id));
  }));

  router.put('/tea-records/:id', asyncHandler(async (req, res) => {
    return ok(res, service.updateTeaRecord(req.params.id, req.body));
  }));

  router.patch('/tea-records/:id', asyncHandler(async (req, res) => {
    return ok(res, service.updateTeaRecord(req.params.id, req.body));
  }));

  router.delete('/tea-records/:id', asyncHandler(async (req, res) => {
    const record = service.getTeaRecord(req.params.id);
    const deleted = service.deleteTeaRecord(req.params.id);
    for (const image of record.images) {
      if (!image.fileName) continue;
      const target = path.resolve(uploadDir, image.fileName);
      if (target.startsWith(`${path.resolve(uploadDir)}${path.sep}`)) safeUnlink(target);
    }
    return ok(res, deleted);
  }));

  router.post(
    '/tea-records/:id/images',
    upload.array('images', config.maxImagesPerRecord),
    asyncHandler(async (req, res) => {
      const files = req.files || [];
      if (!files.length) throw badRequest('请选择要上传的图片', { field: 'images' });
      try {
        const record = service.addTeaImages(
          req.params.id,
          files.map((file) => ({
            url: `/uploads/${file.filename}`,
            fileName: file.filename,
            mimeType: file.mimetype,
            sizeBytes: file.size
          }))
        );
        return ok(res, record, 201);
      } catch (error) {
        cleanupFiles(files);
        throw error;
      }
    })
  );

  router.delete('/tea-records/:id/images/:imageId', asyncHandler(async (req, res) => {
    const image = service.deleteTeaImage(req.params.id, req.params.imageId);
    if (image.fileName) {
      const target = path.resolve(uploadDir, image.fileName);
      if (target.startsWith(`${path.resolve(uploadDir)}${path.sep}`)) safeUnlink(target);
    }
    return ok(res, { id: image.id, deleted: true });
  }));

  return router;
}
