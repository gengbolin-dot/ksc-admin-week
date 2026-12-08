import { badRequest, notFound } from '../../lib/http-error.js';
import {
  ACTIVITY_CITIES,
  TEA_TYPES,
  parseMonth,
  parseYear,
  validateActivity,
  validateTeaRecord
} from './validation.js';

const MAX_IMAGES_PER_RECORD = 8;

function normalizeCityFilter(value) {
  if (value === undefined || value === null || value === '') return null;
  const city = String(value).trim();
  if (!ACTIVITY_CITIES.includes(city)) {
    throw badRequest('city 必须是 北京 / 武汉 / 双城', { field: 'city' });
  }
  return city;
}

function normalizeTypeFilter(value) {
  if (value === undefined || value === null || value === '') return null;
  const type = String(value).trim();
  if (!TEA_TYPES.includes(type)) {
    throw badRequest(`type 必须是 ${TEA_TYPES.join(' / ')}`, { field: 'type' });
  }
  return type;
}

function normalizeKeyword(value) {
  if (value === undefined || value === null) return null;
  const keyword = String(value).trim();
  return keyword ? keyword.slice(0, 120) : null;
}

export class EmployeeService {
  /** @param {import('./repository.js').EmployeeRepository} repository */
  constructor(repository) {
    this.repository = repository;
  }

  summary(query = {}) {
    return this.repository.summary({ year: parseYear(query.year) });
  }

  listActivities(query = {}) {
    return this.repository.listActivities({
      year: parseYear(query.year),
      city: normalizeCityFilter(query.city),
      q: normalizeKeyword(query.q)
    });
  }

  getActivity(id) {
    const activity = this.repository.getActivity(id);
    if (!activity) throw notFound('活动不存在');
    return activity;
  }

  createActivity(body = {}, operator = 'system') {
    return this.repository.createActivity(validateActivity(body), operator);
  }

  updateActivity(id, body = {}, operator = 'system') {
    this.getActivity(id);
    return this.repository.updateActivity(id, validateActivity(body, { partial: true }), operator);
  }

  deleteActivity(id, operator = 'system') {
    const deleted = this.repository.deleteActivity(id, operator);
    if (!deleted) throw notFound('活动不存在');
    return deleted;
  }

  listActivityHistory(id) {
    const history = this.repository.listHistory(id);
    if (history.length === 0 && !this.repository.getActivity(id)) {
      throw notFound('活动不存在');
    }
    return history;
  }

  listTeaRecords(query = {}) {
    return this.repository.listTeaRecords({
      year: parseYear(query.year),
      month: parseMonth(query.month),
      city: normalizeCityFilter(query.city),
      type: normalizeTypeFilter(query.type)
    });
  }

  getTeaRecord(id) {
    const record = this.repository.getTeaRecord(id);
    if (!record) throw notFound('下午茶记录不存在');
    return record;
  }

  createTeaRecord(body = {}) {
    return this.repository.createTeaRecord(validateTeaRecord(body));
  }

  updateTeaRecord(id, body = {}) {
    this.getTeaRecord(id);
    return this.repository.updateTeaRecord(id, validateTeaRecord(body, { partial: true }));
  }

  deleteTeaRecord(id) {
    const deleted = this.repository.deleteTeaRecord(id);
    if (!deleted) throw notFound('下午茶记录不存在');
    return deleted;
  }

  addTeaImages(id, files = []) {
    const record = this.getTeaRecord(id);
    if (record.images.length + files.length > MAX_IMAGES_PER_RECORD) {
      throw badRequest(`每条记录最多 ${MAX_IMAGES_PER_RECORD} 张图片`, {
        field: 'images',
        existing: record.images.length,
        incoming: files.length
      });
    }
    return this.repository.addTeaImages(id, files);
  }

  deleteTeaImage(id, imageId) {
    this.getTeaRecord(id);
    const image = this.repository.deleteTeaImage(id, imageId);
    if (!image) throw notFound('图片不存在');
    return image;
  }
}
