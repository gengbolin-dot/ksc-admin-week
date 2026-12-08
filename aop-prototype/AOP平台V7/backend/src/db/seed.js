import { randomUUID } from 'node:crypto';
import { withTransaction } from './index.js';

function now() {
  return new Date().toISOString();
}

/**
 * 首次启动时写入与前端一致的示例数据。
 * 已有活动时不做任何处理，避免覆盖真实数据。
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {boolean} 是否写入了种子数据
 */
export function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS total FROM activities').get();
  if (Number(row.total) > 0) return false;

  const activities = [
    { id: '9100', name: '第十二届家庭日', date: '2026-05-20', city: '双城', theme: '双城同办 · 沉浸式体验', people: 1045, satisfaction: 96, surveys: 439, note: '双城同办，沉浸式体验' },
    { id: '9101', name: '第五届黑马大赛', date: '2026-06-12', city: '武汉', theme: '企业 + 高校双赛道', people: 19, satisfaction: null, surveys: 8, note: '企业+高校双赛道' },
    { id: '9102', name: '端午节礼品发放', date: '2026-06-18', city: '双城', theme: '端午礼盒 · 双城派发', people: 800, satisfaction: 90, surveys: 336, note: '节日礼品发放' },
    { id: '9103', name: '六一儿童节', date: '2026-06-01', city: '双城', theme: '亲子嘉年华', people: 600, satisfaction: 92, surveys: 252, note: '亲子活动' },
    { id: '9104', name: 'Q2生日会', date: '2026-06-28', city: '北京', theme: '季度生日会 · 夏日主题', people: 45, satisfaction: 94, surveys: 19, note: '季度生日会' }
  ];

  const teas = [
    { id: 'tea_1', name: '春日限定 · 樱花乌龙', date: '2026-03-20', city: '北京', type: '四季茶饮', description: '春季限定茶饮搭配樱花酥，午后的第一杯春意。' },
    { id: 'tea_2', name: '端午安康 · 艾草青团', date: '2026-06-18', city: '双城', type: '节日特色', description: '北京、武汉同步派发艾草青团与端午香囊，双城共度传统佳节。' },
    { id: 'tea_3', name: '秋日桂花 · 手作茶点', date: '2026-09-15', city: '武汉', type: '四季茶饮', description: '桂花乌龙配手作糕点，秋日午后的小憩时光。' },
    { id: 'tea_4', name: '周五日常 · 水果茶歇', date: '2026-11-06', city: '北京', type: '日常下午茶', description: '当季水果与气泡水，为周五的收尾加一点轻松。' }
  ];

  withTransaction(db, () => {
    const insertActivity = db.prepare(`
      INSERT INTO activities (id, name, activity_date, city, theme, people, satisfaction, surveys, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const stamp = now();
    for (const item of activities) {
      insertActivity.run(
        item.id, item.name, item.date, item.city, item.theme,
        item.people, item.satisfaction, item.surveys, item.note, stamp, stamp
      );
    }

    const insertTea = db.prepare(`
      INSERT INTO tea_records (id, name, record_date, city, record_type, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of teas) {
      insertTea.run(item.id, item.name, item.date, item.city, item.type, item.description, stamp, stamp);
    }

    db.prepare(`
      INSERT INTO activity_history (id, activity_id, activity_name, action, operator, before_json, after_json, created_at)
      VALUES (?, ?, ?, 'seed', 'system', NULL, NULL, ?)
    `).run(randomUUID(), '9100', '第十二届家庭日', stamp);
  });

  return true;
}
