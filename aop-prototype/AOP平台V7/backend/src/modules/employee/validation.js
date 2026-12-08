import { badRequest } from '../../lib/http-error.js';

export const ACTIVITY_CITIES = ['北京', '武汉', '双城'];
export const TEA_TYPES = ['日常下午茶', '节日特色', '四季茶饮'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fail(field, reason) {
  throw badRequest(`${field} ${reason}`, { field, reason });
}

function normalizeCity(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '双城';
  if (/北京/.test(text) && /武汉/.test(text)) return '双城';
  if (text === '北京' || text === '武汉' || text === '双城') return text;
  if (text === '全员') return '双城';
  fail('city', '必须是 北京 / 武汉 / 双城');
}

function parseDate(value, field) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  if (!DATE_RE.test(text)) fail(field, '必须是 YYYY-MM-DD 格式');
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    fail(field, '不是有效日期');
  }
  return text;
}

function parseInteger(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER, fallback } = {}) {
  if (value === undefined || value === null || value === '') {
    return fallback === undefined ? min : fallback;
  }
  const raw = typeof value === 'string' ? value.replace(/[^\d.-]/g, '') : value;
  const num = Number(raw);
  if (!Number.isInteger(num)) fail(field, '必须是整数');
  if (num < min) fail(field, `不能小于 ${min}`);
  if (num > max) fail(field, `不能大于 ${max}`);
  return num;
}

function parseSatisfaction(value) {
  if (value === undefined || value === null || value === '' || value === '—' || value === '-') return null;
  const raw = typeof value === 'string' ? value.replace('%', '').trim() : value;
  const num = Number(raw);
  if (!Number.isFinite(num)) fail('satisfaction', '必须是 0-100 的数字');
  if (num < 0 || num > 100) fail('satisfaction', '必须在 0-100 之间');
  return Math.round(num * 10) / 10;
}

function requiredName(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) fail('name', '不能为空');
  if (text.length > 120) fail('name', '不能超过 120 个字符');
  return text;
}

function optionalText(value, field, max) {
  const text = String(value == null ? '' : value).trim();
  if (text.length > max) fail(field, `不能超过 ${max} 个字符`);
  return text;
}

/**
 * 校验并归一化活动数据。
 * @param {Record<string, unknown>} input
 * @param {{ partial?: boolean }} [options]
 */
export function validateActivity(input, { partial = false } = {}) {
  const body = input && typeof input === 'object' ? input : {};
  const output = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!partial || has('name')) output.name = requiredName(body.name);
  if (!partial || has('date') || has('activityDate')) {
    output.activityDate = parseDate(has('activityDate') ? body.activityDate : body.date, 'date');
  }
  if (!partial || has('city')) output.city = normalizeCity(body.city);
  if (!partial || has('theme')) output.theme = optionalText(body.theme, 'theme', 200);
  if (!partial || has('people')) output.people = parseInteger(body.people, 'people', { fallback: 0 });
  if (!partial || has('satisfaction')) output.satisfaction = parseSatisfaction(body.satisfaction);
  if (!partial || has('surveys')) output.surveys = parseInteger(body.surveys, 'surveys', { fallback: 0 });
  if (!partial || has('note')) {
    const note = optionalText(has('note') ? body.note : body.desc, 'note', 2000);
    output.note = note;
  }
  return output;
}

/**
 * 校验并归一化下午茶记录。
 * @param {Record<string, unknown>} input
 * @param {{ partial?: boolean }} [options]
 */
export function validateTeaRecord(input, { partial = false } = {}) {
  const body = input && typeof input === 'object' ? input : {};
  const output = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!partial || has('name')) output.name = requiredName(body.name);
  if (!partial || has('date') || has('recordDate')) {
    output.recordDate = parseDate(has('recordDate') ? body.recordDate : body.date, 'date');
  }
  if (!partial || has('city')) output.city = normalizeCity(body.city);
  if (!partial || has('type') || has('recordType')) {
    const type = String((has('recordType') ? body.recordType : body.type) || '日常下午茶').trim();
    if (!TEA_TYPES.includes(type)) fail('type', `必须是 ${TEA_TYPES.join(' / ')}`);
    output.recordType = type;
  }
  if (!partial || has('description') || has('desc')) {
    output.description = optionalText(has('description') ? body.description : body.desc, 'description', 2000);
  }
  return output;
}

/**
 * 校验查询参数中的年份。
 * @param {unknown} value
 */
export function parseYear(value) {
  if (value === undefined || value === null || value === '') return null;
  const year = Number.parseInt(String(value), 10);
  if (!Number.isInteger(year) || year < 1970 || year > 9999) {
    fail('year', '必须是有效年份');
  }
  return year;
}

/**
 * 校验查询参数中的月份。
 * @param {unknown} value
 */
export function parseMonth(value) {
  if (value === undefined || value === null || value === '') return null;
  const month = Number.parseInt(String(value), 10);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    fail('month', '必须在 1-12 之间');
  }
  return month;
}
