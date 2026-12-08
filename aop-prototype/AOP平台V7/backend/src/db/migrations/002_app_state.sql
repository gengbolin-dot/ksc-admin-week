-- 通用应用状态：按 localStorage key 保存整站数据快照。
-- 原型中所有 aop_* 键都会镜像到这里，部署时前端从该表恢复。
CREATE TABLE IF NOT EXISTS app_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_app_state_updated ON app_state (updated_at DESC);
