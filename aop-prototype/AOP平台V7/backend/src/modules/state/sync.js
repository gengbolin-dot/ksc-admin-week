import { withTransaction } from '../../db/index.js';
import { nowIso } from '../../lib/clock.js';
import { newId } from '../../lib/id.js';

function parseArray(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeCity(value) {
  const text = String(value == null ? '' : value).trim();
  if (/北京/.test(text) && /武汉/.test(text)) return '双城';
  if (text === '北京' || text === '武汉' || text === '双城') return text;
  if (text === '全员') return '双城';
  return '双城';
}

function parseSatisfaction(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text || text === '—' || text === '-') return null;
    const num = Number(text.replace('%', ''));
    return Number.isFinite(num) ? num : null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function syncActivities(db, raw) {
  const list = parseArray(raw);
  if (!list) return;
  const stamp = nowIso();

  withTransaction(db, () => {
    const upsert = db.prepare(`
      INSERT INTO activities
        (id, name, activity_date, city, theme, people, satisfaction, surveys, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        activity_date = excluded.activity_date,
        city = excluded.city,
        theme = excluded.theme,
        people = excluded.people,
        satisfaction = excluded.satisfaction,
        surveys = excluded.surveys,
        note = excluded.note,
        updated_at = excluded.updated_at
    `);

    const ids = new Set();
    for (const item of list) {
      const id = String(item?.id ?? '').trim();
      if (!id) continue;
      ids.add(id);
      upsert.run(
        id,
        String(item.name || '').trim() || '未命名活动',
        String(item.date || '').trim(),
        normalizeCity(item.city),
        String(item.theme || '').trim(),
        Number(item.people) || 0,
        parseSatisfaction(item.satisfaction),
        Number(item.surveys) || 0,
        String(item.note || item.desc || '').trim(),
        stamp,
        stamp
      );
    }

    const existing = db.prepare('SELECT id FROM activities').all();
    const remove = db.prepare('DELETE FROM activities WHERE id = ?');
    for (const row of existing) {
      if (!ids.has(row.id)) remove.run(row.id);
    }
  });
}

function syncTeaRecords(db, raw) {
  const list = parseArray(raw);
  if (!list) return;
  const stamp = nowIso();

  withTransaction(db, () => {
    const upsert = db.prepare(`
      INSERT INTO tea_records
        (id, name, record_date, city, record_type, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        record_date = excluded.record_date,
        city = excluded.city,
        record_type = excluded.record_type,
        description = excluded.description,
        updated_at = excluded.updated_at
    `);
    const clearImages = db.prepare('DELETE FROM tea_images WHERE tea_id = ?');
    const insertImage = db.prepare(`
      INSERT INTO tea_images
        (id, tea_id, url, file_name, mime_type, size_bytes, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const ids = new Set();
    for (const item of list) {
      const id = String(item?.id ?? '').trim();
      if (!id) continue;
      ids.add(id);
      upsert.run(
        id,
        String(item.name || '').trim() || '未命名记录',
        String(item.date || '').trim(),
        normalizeCity(item.city),
        String(item.type || '日常下午茶').trim(),
        String(item.desc || item.description || '').trim(),
        stamp,
        stamp
      );
      clearImages.run(id);
      const images = Array.isArray(item.images) ? item.images.slice(0, 8) : [];
      images.forEach((url, index) => {
        insertImage.run(newId('img'), id, String(url), null, null, null, index, stamp);
      });
    }

    const existing = db.prepare('SELECT id FROM tea_records').all();
    const remove = db.prepare('DELETE FROM tea_records WHERE id = ?');
    for (const row of existing) {
      if (!ids.has(row.id)) remove.run(row.id);
    }
  });
}

/**
 * 原型 localStorage 与结构化表的同步。
 * 只处理员工体验的两个 key，其余 key 仅保存在 app_state。
 */
export function syncEmployeeState(db, key, raw) {
  if (key === 'aop_dc2_activities') {
    syncActivities(db, raw);
    return;
  }
  if (key === 'aop_dc2_emp_tea') {
    syncTeaRecords(db, raw);
  }
}
