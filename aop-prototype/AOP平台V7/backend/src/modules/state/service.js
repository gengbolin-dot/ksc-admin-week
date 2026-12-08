import { config } from '../../config.js';
import { badRequest } from '../../lib/http-error.js';
import { syncEmployeeState } from './sync.js';

const EXCLUDED_RE = /(session|auth|token|password)/i;
const INVALID_KEY_RE = /[\u0000-\u001F\u007F\s/?#]/;

function validateKey(key) {
  const text = String(key == null ? '' : key).trim();
  if (!text || text.length > 200) {
    throw badRequest('key 长度必须在 1-200 字符之间', { field: 'key' });
  }
  if (INVALID_KEY_RE.test(text)) {
    throw badRequest('key 不能包含空白、控制字符或 / ? #', { field: 'key' });
  }
  if (EXCLUDED_RE.test(text)) {
    throw badRequest('该 key 包含敏感字段，不允许持久化', { field: 'key' });
  }
  return text;
}

function validateValue(value) {
  if (typeof value !== 'string') {
    throw badRequest('value 必须是字符串', { field: 'value' });
  }
  if (Buffer.byteLength(value, 'utf8') > config.maxStateBytes) {
    throw badRequest(`value 不能超过 ${Math.round(config.maxStateBytes / 1024 / 1024)}MB`, {
      field: 'value'
    });
  }
}

export class StateService {
  constructor(repository, db) {
    this.repository = repository;
    this.db = db;
  }

  list() {
    return this.repository.list();
  }

  get(key) {
    return this.repository.get(validateKey(key));
  }

  put(key, value) {
    const normalizedKey = validateKey(key);
    validateValue(value);
    const saved = this.repository.put(normalizedKey, value);
    this.sync(normalizedKey, value);
    return saved;
  }

  putMany(items) {
    if (!Array.isArray(items)) {
      throw badRequest('items 必须是数组', { field: 'items' });
    }
    if (items.length > 500) {
      throw badRequest('单次最多提交 500 个 key', { field: 'items' });
    }

    const normalized = items.map((item, index) => {
      try {
        const key = validateKey(item?.key);
        validateValue(item?.value);
        return { key, value: item.value };
      } catch (error) {
        if (error instanceof Error && 'status' in error) {
          error.message = `items[${index}]: ${error.message}`;
        }
        throw error;
      }
    });

    const saved = this.repository.putMany(normalized);
    for (const item of normalized) {
      this.sync(item.key, item.value);
    }
    return saved;
  }

  remove(key) {
    return this.repository.remove(validateKey(key));
  }

  sync(key, value) {
    try {
      syncEmployeeState(this.db, key, value);
    } catch (error) {
      console.warn('[state-sync]', key, error);
    }
  }
}
