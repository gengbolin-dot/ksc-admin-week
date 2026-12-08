import { withTransaction } from '../../db/index.js';
import { newId } from '../../lib/id.js';
import { nowIso } from '../../lib/clock.js';

function mapActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    date: row.activity_date,
    city: row.city,
    theme: row.theme,
    people: Number(row.people) || 0,
    satisfaction: row.satisfaction === null || row.satisfaction === undefined ? null : Number(row.satisfaction),
    surveys: Number(row.surveys) || 0,
    note: row.note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapTeaRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    date: row.record_date,
    city: row.city,
    type: row.record_type,
    description: row.description || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapTeaImage(row) {
  if (!row) return null;
  return {
    id: row.id,
    teaId: row.tea_id,
    url: row.url,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes === null || row.size_bytes === undefined ? null : Number(row.size_bytes),
    sortOrder: Number(row.sort_order) || 0,
    createdAt: row.created_at
  };
}

function weightedSatisfaction(rows) {
  let weightedSum = 0;
  let weightedCount = 0;
  const values = [];

  for (const row of rows) {
    const satisfaction = Number(row.satisfaction);
    const surveys = Number(row.surveys) || 0;
    if (!Number.isFinite(satisfaction) || satisfaction <= 0) continue;
    values.push(satisfaction);
    if (surveys > 0) {
      weightedSum += satisfaction * surveys;
      weightedCount += surveys;
    }
  }

  if (weightedCount > 0) {
    return {
      value: Math.round((weightedSum / weightedCount) * 10) / 10,
      weighted: true,
      surveys: weightedCount,
      samples: values.length
    };
  }
  if (values.length > 0) {
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
      value: Math.round(average * 10) / 10,
      weighted: false,
      surveys: 0,
      samples: values.length
    };
  }
  return { value: null, weighted: false, surveys: 0, samples: 0 };
}

function buildDateFilter(column, year) {
  if (!year) return { sql: '', params: [] };
  return {
    sql: `(${column} = '' OR substr(${column}, 1, 4) = ?)`,
    params: [String(year)]
  };
}

export class EmployeeRepository {
  /** @param {import('node:sqlite').DatabaseSync} db */
  constructor(db) {
    this.db = db;
  }

  /* ---------------- 活动台账 ---------------- */

  listActivities({ year = null, city = null, q = null } = {}) {
    const where = [];
    const params = [];

    const dateFilter = buildDateFilter('activity_date', year);
    if (dateFilter.sql) {
      where.push(dateFilter.sql);
      params.push(...dateFilter.params);
    }
    if (city) {
      where.push('city = ?');
      params.push(city);
    }
    if (q) {
      where.push('(name LIKE ? OR theme LIKE ? OR note LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const sql = `
      SELECT * FROM activities
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY activity_date DESC, created_at DESC
    `;
    return this.db.prepare(sql).all(...params).map(mapActivity);
  }

  getActivity(id) {
    return mapActivity(this.db.prepare('SELECT * FROM activities WHERE id = ?').get(id));
  }

  createActivity(input, operator = 'system') {
    const id = newId('act');
    const stamp = nowIso();

    return withTransaction(this.db, () => {
      this.db.prepare(`
        INSERT INTO activities
          (id, name, activity_date, city, theme, people, satisfaction, surveys, note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, input.name, input.activityDate, input.city, input.theme,
        input.people, input.satisfaction, input.surveys, input.note, stamp, stamp
      );

      this.insertHistory({
        activityId: id,
        activityName: input.name,
        action: 'create',
        operator,
        before: null,
        after: input
      });
      return this.getActivity(id);
    });
  }

  updateActivity(id, patch, operator = 'system') {
    const before = this.getActivity(id);
    if (!before) return null;

    const merged = {
      name: patch.name !== undefined ? patch.name : before.name,
      date: patch.activityDate !== undefined ? patch.activityDate : before.date,
      city: patch.city !== undefined ? patch.city : before.city,
      theme: patch.theme !== undefined ? patch.theme : before.theme,
      people: patch.people !== undefined ? patch.people : before.people,
      satisfaction: patch.satisfaction !== undefined ? patch.satisfaction : before.satisfaction,
      surveys: patch.surveys !== undefined ? patch.surveys : before.surveys,
      note: patch.note !== undefined ? patch.note : before.note
    };
    const stamp = nowIso();

    return withTransaction(this.db, () => {
      this.db.prepare(`
        UPDATE activities
           SET name = ?, activity_date = ?, city = ?, theme = ?, people = ?,
               satisfaction = ?, surveys = ?, note = ?, updated_at = ?
         WHERE id = ?
      `).run(
        merged.name, merged.date, merged.city, merged.theme, merged.people,
        merged.satisfaction, merged.surveys, merged.note, stamp, id
      );

      this.insertHistory({
        activityId: id,
        activityName: merged.name,
        action: 'update',
        operator,
        before,
        after: merged
      });
      return this.getActivity(id);
    });
  }

  deleteActivity(id, operator = 'system') {
    const before = this.getActivity(id);
    if (!before) return null;

    withTransaction(this.db, () => {
      this.db.prepare('DELETE FROM activities WHERE id = ?').run(id);
      this.insertHistory({
        activityId: id,
        activityName: before.name,
        action: 'delete',
        operator,
        before,
        after: null
      });
    });
    return before;
  }

  listHistory(activityId) {
    return this.db.prepare(`
      SELECT * FROM activity_history
       WHERE activity_id = ?
       ORDER BY created_at DESC, rowid DESC
    `).all(activityId).map((row) => ({
      id: row.id,
      activityId: row.activity_id,
      activityName: row.activity_name,
      action: row.action,
      operator: row.operator,
      before: row.before_json ? JSON.parse(row.before_json) : null,
      after: row.after_json ? JSON.parse(row.after_json) : null,
      createdAt: row.created_at
    }));
  }

  insertHistory({ activityId, activityName, action, operator, before, after }) {
    this.db.prepare(`
      INSERT INTO activity_history
        (id, activity_id, activity_name, action, operator, before_json, after_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newId('hist'),
      activityId,
      activityName || '',
      action,
      operator || 'system',
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      nowIso()
    );
  }

  /* ---------------- 统计 ---------------- */

  summary({ year = null } = {}) {
    const dateFilter = buildDateFilter('activity_date', year);
    const whereSql = dateFilter.sql ? `WHERE ${dateFilter.sql}` : '';
    const params = dateFilter.params;

    const aggregate = this.db.prepare(`
      SELECT COUNT(*) AS total, COALESCE(SUM(people), 0) AS people, COALESCE(SUM(surveys), 0) AS surveys
        FROM activities
        ${whereSql}
    `).get(...params);

    const satisfactionRows = this.db.prepare(`
      SELECT satisfaction, surveys
        FROM activities
        ${whereSql ? `${whereSql} AND` : 'WHERE'} satisfaction IS NOT NULL
    `).all(...params);

    const satisfaction = weightedSatisfaction(satisfactionRows);

    return {
      year: year || null,
      totalActivities: Number(aggregate.total) || 0,
      totalPeople: Number(aggregate.people) || 0,
      averageSatisfaction: satisfaction.value,
      weighted: satisfaction.weighted,
      surveys: Number(aggregate.surveys) || 0,
      weightedSurveys: satisfaction.surveys,
      samples: satisfaction.samples,
      cities: this.cityStats({ year })
    };
  }

  cityStats({ year = null } = {}) {
    const dateFilter = buildDateFilter('activity_date', year);
    const whereSql = dateFilter.sql ? `WHERE ${dateFilter.sql}` : '';
    const rows = this.db.prepare(`
      SELECT city, COUNT(*) AS events, COALESCE(SUM(people), 0) AS people
        FROM activities
        ${whereSql}
       GROUP BY city
    `).all(...dateFilter.params);

    const base = {
      '北京': { name: '北京', events: 0, people: 0 },
      '武汉': { name: '武汉', events: 0, people: 0 }
    };

    for (const row of rows) {
      const events = Number(row.events) || 0;
      const people = Number(row.people) || 0;
      if (row.city === '北京' || row.city === '双城') {
        base['北京'].events += events;
        base['北京'].people += people;
      }
      if (row.city === '武汉' || row.city === '双城') {
        base['武汉'].events += events;
        base['武汉'].people += people;
      }
    }

    const totalEvents = base['北京'].events + base['武汉'].events || 1;
    return ['北京', '武汉']
      .map((name) => ({ ...base[name], pct: Math.round((base[name].events / totalEvents) * 100) }))
      .filter((item) => item.events > 0);
  }

  /* ---------------- 特色下午茶 ---------------- */

  listTeaRecords({ year = null, month = null, city = null, type = null } = {}) {
    const where = [];
    const params = [];

    const dateFilter = buildDateFilter('record_date', year);
    if (dateFilter.sql) {
      where.push(dateFilter.sql);
      params.push(...dateFilter.params);
    }
    if (month) {
      where.push('substr(record_date, 6, 2) = ?');
      params.push(String(month).padStart(2, '0'));
    }
    if (city) {
      where.push('city = ?');
      params.push(city);
    }
    if (type) {
      where.push('record_type = ?');
      params.push(type);
    }

    const sql = `
      SELECT * FROM tea_records
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY record_date DESC, created_at DESC
    `;
    const records = this.db.prepare(sql).all(...params).map(mapTeaRecord);
    const imageStmt = this.db.prepare(`
      SELECT * FROM tea_images WHERE tea_id = ? ORDER BY sort_order ASC, created_at ASC
    `);
    return records.map((record) => ({
      ...record,
      images: imageStmt.all(record.id).map(mapTeaImage)
    }));
  }

  getTeaRecord(id) {
    const record = mapTeaRecord(this.db.prepare('SELECT * FROM tea_records WHERE id = ?').get(id));
    if (!record) return null;
    return {
      ...record,
      images: this.db.prepare(`
        SELECT * FROM tea_images WHERE tea_id = ? ORDER BY sort_order ASC, created_at ASC
      `).all(id).map(mapTeaImage)
    };
  }

  createTeaRecord(input) {
    const id = newId('tea');
    const stamp = nowIso();
    this.db.prepare(`
      INSERT INTO tea_records
        (id, name, record_date, city, record_type, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.name, input.recordDate, input.city, input.recordType, input.description, stamp, stamp);
    return this.getTeaRecord(id);
  }

  updateTeaRecord(id, patch) {
    const before = this.getTeaRecord(id);
    if (!before) return null;

    const merged = {
      name: patch.name !== undefined ? patch.name : before.name,
      date: patch.recordDate !== undefined ? patch.recordDate : before.date,
      city: patch.city !== undefined ? patch.city : before.city,
      type: patch.recordType !== undefined ? patch.recordType : before.type,
      description: patch.description !== undefined ? patch.description : before.description
    };

    this.db.prepare(`
      UPDATE tea_records
         SET name = ?, record_date = ?, city = ?, record_type = ?, description = ?, updated_at = ?
       WHERE id = ?
    `).run(merged.name, merged.date, merged.city, merged.type, merged.description, nowIso(), id);

    return this.getTeaRecord(id);
  }

  deleteTeaRecord(id) {
    const before = this.getTeaRecord(id);
    if (!before) return null;
    this.db.prepare('DELETE FROM tea_records WHERE id = ?').run(id);
    return before;
  }

  addTeaImages(teaId, files) {
    const aggregate = this.db.prepare(`
      SELECT COUNT(*) AS total, COALESCE(MAX(sort_order), -1) AS max_order
        FROM tea_images
       WHERE tea_id = ?
    `).get(teaId);
    let sortOrder = Number(aggregate.max_order) + 1;
    const stamp = nowIso();

    return withTransaction(this.db, () => {
      const insert = this.db.prepare(`
        INSERT INTO tea_images
          (id, tea_id, url, file_name, mime_type, size_bytes, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const file of files) {
        insert.run(
          newId('img'),
          teaId,
          file.url,
          file.fileName || null,
          file.mimeType || null,
          file.sizeBytes || null,
          sortOrder++,
          stamp
        );
      }
      return this.getTeaRecord(teaId);
    });
  }

  deleteTeaImage(teaId, imageId) {
    const row = this.db.prepare(`
      SELECT * FROM tea_images WHERE id = ? AND tea_id = ?
    `).get(imageId, teaId);
    if (!row) return null;
    this.db.prepare('DELETE FROM tea_images WHERE id = ?').run(imageId);
    return mapTeaImage(row);
  }
}
