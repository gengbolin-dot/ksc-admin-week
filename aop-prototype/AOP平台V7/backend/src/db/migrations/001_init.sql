-- AOP 员工体验模块初始化
-- 说明：
-- 1. 城市维度固定为 北京 / 武汉 / 双城，双城在统计时会分别计入北京与武汉。
-- 2. 满意度为空表示该活动暂无有效调研，统计时回退为算术平均并标记 weighted=false。
-- 3. activity_history 不建外键，删除活动后仍保留审计记录。

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS activities (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  activity_date TEXT NOT NULL DEFAULT '',
  city          TEXT NOT NULL CHECK (city IN ('北京', '武汉', '双城')),
  theme         TEXT NOT NULL DEFAULT '',
  people        INTEGER NOT NULL DEFAULT 0 CHECK (people >= 0),
  satisfaction  REAL CHECK (satisfaction IS NULL OR (satisfaction >= 0 AND satisfaction <= 100)),
  surveys       INTEGER NOT NULL DEFAULT 0 CHECK (surveys >= 0),
  note          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activities_date ON activities (activity_date);
CREATE INDEX IF NOT EXISTS idx_activities_city ON activities (city);

CREATE TABLE IF NOT EXISTS activity_history (
  id            TEXT PRIMARY KEY,
  activity_id   TEXT NOT NULL,
  activity_name TEXT NOT NULL DEFAULT '',
  action        TEXT NOT NULL,
  operator      TEXT NOT NULL DEFAULT 'system',
  before_json   TEXT,
  after_json    TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_history_activity
  ON activity_history (activity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS tea_records (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  record_date TEXT NOT NULL DEFAULT '',
  city        TEXT NOT NULL CHECK (city IN ('北京', '武汉', '双城')),
  record_type TEXT NOT NULL CHECK (record_type IN ('日常下午茶', '节日特色', '四季茶饮')),
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tea_records_date ON tea_records (record_date);
CREATE INDEX IF NOT EXISTS idx_tea_records_city ON tea_records (city);
CREATE INDEX IF NOT EXISTS idx_tea_records_type ON tea_records (record_type);

CREATE TABLE IF NOT EXISTS tea_images (
  id         TEXT PRIMARY KEY,
  tea_id     TEXT NOT NULL,
  url        TEXT NOT NULL,
  file_name  TEXT,
  mime_type  TEXT,
  size_bytes INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (tea_id) REFERENCES tea_records (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tea_images_tea ON tea_images (tea_id, sort_order);
