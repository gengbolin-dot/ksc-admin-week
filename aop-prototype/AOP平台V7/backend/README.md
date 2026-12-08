# AOP 行政运营管理平台 · 后端服务

基于前端原型 `aop-full.html` 的员工体验数据模型，提供 **重点活动台账**、**年度城市统计**、**特色下午茶** 的持久化能力。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 运行时 | Node.js 24+（`node:sqlite` 已稳定） |
| HTTP | Express 4 |
| 数据库 | SQLite（Node 内置 `node:sqlite`，无原生依赖） |
| 上传 | Multer（本地 `uploads/` 目录） |
| 测试 | Node 内置 `node:test` |

> 本机未安装 Go，因此后端使用 Node.js 实现；接口契约与前端数据结构保持一致，后续可平滑迁移到其他语言。

## 目录结构

```
backend/
├── api/openapi.yaml              # OpenAPI 3.0 契约
├── data/                         # SQLite 数据文件（gitignore）
├── uploads/                      # 下午茶图片（gitignore）
├── src/
│   ├── app.js                    # Express 应用装配
│   ├── server.js                 # 启动入口
│   ├── config.js                 # 环境变量
│   ├── db/
│   │   ├── index.js              # SQLite 连接 / 事务
│   │   ├── migrate.js            # 建表
│   │   ├── seed.js               # 首次启动示例数据
│   │   └── migrations/001_init.sql
│   ├── lib/                      # 统一响应、错误、ID
│   └── modules/employee/
│       ├── routes.js             # REST 路由
│       ├── service.js            # 业务逻辑
│       ├── repository.js         # SQLite 仓储
│       └── validation.js         # 入参校验
└── test/                         # 接口测试
```

## 快速开始

```bash
cd "AOP平台V7/backend"
npm install
npm start
```

默认地址：`http://localhost:4137`

首次启动会自动建表并写入与前端一致的示例数据：

- 5 条重点活动
- 4 条特色下午茶

```bash
# 运行测试
npm test

# 只执行迁移 / 种子
npm run migrate
npm run seed
```

## 环境变量

复制 `.env.example` 为 `.env` 后按需修改：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `4137` | 服务端口 |
| `DB_PATH` | `./data/aop.sqlite` | SQLite 文件路径，`:memory:` 可用于测试 |
| `UPLOAD_DIR` | `./uploads` | 图片上传目录 |
| `CORS_ORIGIN` | `*` | 允许的前端来源，多个用逗号分隔 |
| `MAX_UPLOAD_BYTES` | `10485760` | 单张图片大小上限 |
| `MAX_IMAGES_PER_RECORD` | `8` | 每条下午茶记录最多图片数 |
| `SEED_ON_START` | `true` | 空库时是否写入示例数据 |

## 数据库表

### `activities` 重点活动台账

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | TEXT PK | 活动 ID |
| `name` | TEXT | 活动名称 |
| `activity_date` | TEXT | 活动日期 `YYYY-MM-DD`，允许为空 |
| `city` | TEXT | `北京` / `武汉` / `双城` |
| `theme` | TEXT | 活动主题 |
| `people` | INTEGER | 参与人数 |
| `satisfaction` | REAL | 满意度 0-100，`NULL` 表示无有效调研 |
| `surveys` | INTEGER | 有效问卷数量 |
| `note` | TEXT | 备注 |
| `created_at` / `updated_at` | TEXT | ISO 时间 |

### `activity_history` 活动审计

记录 `create` / `update` / `delete`，保存修改前后 JSON、操作人、时间。删除活动后审计记录仍保留。

### `tea_records` 特色下午茶

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | TEXT PK | 记录 ID |
| `name` | TEXT | 记录名称 |
| `record_date` | TEXT | 举办时间 |
| `city` | TEXT | `北京` / `武汉` / `双城` |
| `record_type` | TEXT | `日常下午茶` / `节日特色` / `四季茶饮` |
| `description` | TEXT | 内容介绍 |

### `tea_images` 下午茶图片

保存文件 URL、原始文件名、MIME、大小和排序，删除记录时级联删除。

### `app_state` 全站状态

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `key` | TEXT PK | 对应 localStorage 的 key |
| `value` | TEXT | 该 key 的原始 JSON 字符串 |
| `updated_at` | TEXT | 最后更新时间 |

原型页面中所有 `aop_*`、`weekly_report_*`、`submitted_*`、`meeting_submitted_*` 等数据都会镜像到这里。登录会话、Token 等敏感 key 不会持久化。

## API

统一响应壳：

```json
{ "ok": true, "data": {} }
```

```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "name 不能为空", "details": { "field": "name" } } }
```

### 汇总

`GET /v1/employee/summary?year=2026`

```json
{
  "ok": true,
  "data": {
    "year": 2026,
    "totalActivities": 5,
    "totalPeople": 2509,
    "averageSatisfaction": 93.1,
    "weighted": true,
    "surveys": 1054,
    "weightedSurveys": 1046,
    "samples": 4,
    "cities": [
      { "name": "北京", "events": 4, "people": 2490, "pct": 50 },
      { "name": "武汉", "events": 4, "people": 2464, "pct": 50 }
    ]
  }
}
```

统计口径：

- 仅统计满意度大于 0 的活动参与加权；`weightedSurveys` 为实际参与加权的问卷数。
- 双城活动分别计入北京与武汉，因此城市人次合计会大于总参与人次。
- 未填写日期的历史数据在年度筛选时会被保留。

### 活动台账

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/employee/activities?year=&city=&q=` | 列表 |
| POST | `/v1/employee/activities` | 新增 |
| GET | `/v1/employee/activities/:id` | 详情 |
| PUT / PATCH | `/v1/employee/activities/:id` | 更新 |
| DELETE | `/v1/employee/activities/:id` | 删除 |
| GET | `/v1/employee/activities/:id/history` | 审计记录 |

新增示例：

```bash
curl -X POST http://localhost:4137/v1/employee/activities \
  -H "Content-Type: application/json" \
  -H "X-Operator: 张三" \
  -d '{
    "name": "第十二届家庭日",
    "date": "2026-05-20",
    "city": "双城",
    "theme": "双城同办 · 沉浸式体验",
    "people": 1045,
    "satisfaction": 96,
    "surveys": 439,
    "note": "双城同办"
  }'
```

### 特色下午茶

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/employee/tea-records?year=&month=&city=&type=` | 列表 |
| POST | `/v1/employee/tea-records` | 新增 |
| GET | `/v1/employee/tea-records/:id` | 详情 |
| PUT / PATCH | `/v1/employee/tea-records/:id` | 更新 |
| DELETE | `/v1/employee/tea-records/:id` | 删除 |
| POST | `/v1/employee/tea-records/:id/images` | 上传图片（multipart，字段 `images`） |
| DELETE | `/v1/employee/tea-records/:id/images/:imageId` | 删除图片 |

上传示例：

```bash
curl -X POST http://localhost:4137/v1/employee/tea-records/tea_1/images \
  -F "images=@./demo1.png" \
  -F "images=@./demo2.png"
```

图片通过 `GET /uploads/:fileName` 访问，单张上限 10MB，每条记录最多 8 张。

### 全站状态

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/state` | 读取全部 key-value |
| POST | `/v1/state/batch` | 批量写入，body `{ items: [{ key, value }] }` |
| GET | `/v1/state/:key` | 读取单个 key |
| PUT | `/v1/state/:key` | 写入，body `{ value: string }` |
| DELETE | `/v1/state/:key` | 删除 |

写入 `aop_dc2_activities` / `aop_dc2_emp_tea` 时，后端会自动把数据同步到结构化的 `activities`、`tea_records`、`tea_images` 表，保证两种读取方式一致。

## 前端接入

仓库提供了 `AOP平台V7/aop-api-client.js`，用于把接口数据转换成原型现有结构：

```html
<script src="aop-api-client.js"></script>
<script>
  AopApi.configure({ baseUrl: 'http://localhost:4137' });

  // 拉取数据并写入原型使用的全局变量
  await AopApi.bootstrap({ year: 2026 });
  renderP32();

  // 新增活动
  await AopApi.createActivity({
    name: '新的重点活动',
    date: '2026-12-01',
    city: '北京',
    people: 50,
    satisfaction: 90,
    surveys: 20
  });
</script>
```

`bootstrap` 会把接口数据映射为：

- `window._dc2Activities`：`{ id, name, date, city, theme, people, satisfaction, surveys, desc }`
- `window._dc2Tea`：`{ id, name, date, city, type, desc, images }`

## 全站数据持久化

`AOP平台V7/aop-persistence.js` 已接入 `aop-full.html` 的主脚本之前，工作方式：

1. 页面加载时先从 `GET /v1/state` 把数据库数据恢复到 localStorage；
2. 之后拦截 `localStorage.setItem / removeItem`，防抖同步到后端；
3. 后端不可用时自动降级为 localStorage，并在网络恢复后重试；
4. 未同步成功的 key 会记录到 `__aop_dirty_keys`，下次加载优先保留本地修改；
5. 员工体验的两个 key 会由后端同步到结构化活动/下午茶表。

默认 API 地址：

- `file://` 打开：`http://localhost:4137`
- 通过后端同源访问：当前页面 origin

如需自定义，在引入 `aop-persistence.js` 之前设置：

```html
<script>window.AOP_API_BASE = 'http://192.168.1.10:4137';</script>
```

可以用浏览器控制台检查连接状态：

```js
AopPersistence.status();
// { connected: true, baseUrl: 'http://localhost:4137', pending: 0, keys: 40 }
```

> 正式部署时建议通过 HTTP/HTTPS 同源访问前后端；如果继续使用 `file://`，请确保后端已启动并允许 CORS。

## 后续扩展

当前只实现员工体验模块。新增其他板块时，按 `modules/<module>/{routes,service,repository,validation}.js` 复制结构，并在 `app.js` 挂载即可；数据库迁移按 `002_xxx.sql` 递增。
