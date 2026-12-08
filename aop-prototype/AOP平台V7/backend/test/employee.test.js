import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { requestJson, startTestServer } from './helpers/test-server.js';

let ctx;

before(async () => {
  ctx = await startTestServer();
});

after(async () => {
  await ctx.close();
});

test('health 返回服务状态', async () => {
  const { status, body } = await requestJson(ctx.baseUrl, '/health');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.service, 'aop-backend');
});

test('活动列表返回种子数据', async () => {
  const { status, body } = await requestJson(ctx.baseUrl, '/v1/employee/activities?year=2026');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data.length, 5);
  assert.equal(body.data[0].name, 'Q2生日会');
});

test('汇总统计按有效问卷加权，双城拆分计入北京与武汉', async () => {
  const { status, body } = await requestJson(ctx.baseUrl, '/v1/employee/summary?year=2026');
  assert.equal(status, 200);
  assert.equal(body.ok, true);

  const summary = body.data;
  assert.equal(summary.year, 2026);
  assert.equal(summary.totalActivities, 5);
  assert.equal(summary.totalPeople, 2509);
  assert.equal(summary.averageSatisfaction, 93.1);
  assert.equal(summary.weighted, true);
  assert.equal(summary.surveys, 1054);
  assert.equal(summary.weightedSurveys, 1046);

  const beijing = summary.cities.find((item) => item.name === '北京');
  const wuhan = summary.cities.find((item) => item.name === '武汉');
  assert.deepEqual(beijing, { name: '北京', events: 4, people: 2490, pct: 50 });
  assert.deepEqual(wuhan, { name: '武汉', events: 4, people: 2464, pct: 50 });
  assert.equal(summary.cities.some((item) => item.name === '双城'), false);
});

test('新增、更新、删除活动并保留审计记录', async () => {
  const created = await requestJson(ctx.baseUrl, '/v1/employee/activities', {
    method: 'POST',
    headers: { 'X-Operator': 'tester' },
    body: JSON.stringify({
      name: '接口测试活动',
      date: '2026-12-01',
      city: '北京',
      theme: '自动化测试',
      people: 30,
      satisfaction: 88,
      surveys: 20,
      note: '由测试用例创建'
    })
  });

  assert.equal(created.status, 201);
  assert.equal(created.body.ok, true);
  assert.match(created.body.data.id, /^act_/);
  assert.equal(created.body.data.satisfaction, 88);
  const activityId = created.body.data.id;

  const updated = await requestJson(ctx.baseUrl, `/v1/employee/activities/${activityId}`, {
    method: 'PUT',
    headers: { 'X-Operator': 'tester' },
    body: JSON.stringify({ name: '接口测试活动（已更新）', people: 42 })
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, '接口测试活动（已更新）');
  assert.equal(updated.body.data.people, 42);

  const historyBeforeDelete = await requestJson(ctx.baseUrl, `/v1/employee/activities/${activityId}/history`);
  assert.equal(historyBeforeDelete.status, 200);
  assert.equal(historyBeforeDelete.body.data.length, 2);
  assert.deepEqual(historyBeforeDelete.body.data.map((item) => item.action), ['update', 'create']);

  const removed = await requestJson(ctx.baseUrl, `/v1/employee/activities/${activityId}`, {
    method: 'DELETE',
    headers: { 'X-Operator': 'tester' }
  });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.id, activityId);

  const missing = await requestJson(ctx.baseUrl, `/v1/employee/activities/${activityId}`);
  assert.equal(missing.status, 404);

  const historyAfterDelete = await requestJson(ctx.baseUrl, `/v1/employee/activities/${activityId}/history`);
  assert.equal(historyAfterDelete.status, 200);
  assert.equal(historyAfterDelete.body.data.length, 3);
  assert.equal(historyAfterDelete.body.data[0].action, 'delete');
});

test('活动参数校验失败返回 400', async () => {
  const noName = await requestJson(ctx.baseUrl, '/v1/employee/activities', {
    method: 'POST',
    body: JSON.stringify({ city: '北京' })
  });
  assert.equal(noName.status, 400);
  assert.equal(noName.body.ok, false);
  assert.equal(noName.body.error.code, 'VALIDATION_ERROR');

  const badCity = await requestJson(ctx.baseUrl, '/v1/employee/activities', {
    method: 'POST',
    body: JSON.stringify({ name: '城市非法', city: '上海' })
  });
  assert.equal(badCity.status, 400);

  const badSatisfaction = await requestJson(ctx.baseUrl, '/v1/employee/activities', {
    method: 'POST',
    body: JSON.stringify({ name: '满意度非法', satisfaction: 120 })
  });
  assert.equal(badSatisfaction.status, 400);
});

test('下午茶记录支持年度、月份、城市、类型筛选', async () => {
  const all = await requestJson(ctx.baseUrl, '/v1/employee/tea-records?year=2026');
  assert.equal(all.status, 200);
  assert.equal(all.body.data.length, 4);

  const byType = await requestJson(ctx.baseUrl, '/v1/employee/tea-records?year=2026&type=四季茶饮');
  assert.equal(byType.body.data.length, 2);

  const byMonth = await requestJson(ctx.baseUrl, '/v1/employee/tea-records?year=2026&month=11');
  assert.equal(byMonth.body.data.length, 1);
  assert.equal(byMonth.body.data[0].name, '周五日常 · 水果茶歇');

  const byCity = await requestJson(ctx.baseUrl, '/v1/employee/tea-records?year=2026&city=武汉');
  assert.equal(byCity.body.data.length, 1);
});

test('下午茶记录新增、更新、删除', async () => {
  const created = await requestJson(ctx.baseUrl, '/v1/employee/tea-records', {
    method: 'POST',
    body: JSON.stringify({
      name: '测试下午茶',
      date: '2026-12-20',
      city: '北京',
      type: '日常下午茶',
      description: '测试记录'
    })
  });
  assert.equal(created.status, 201);
  assert.match(created.body.data.id, /^tea_/);
  const teaId = created.body.data.id;

  const updated = await requestJson(ctx.baseUrl, `/v1/employee/tea-records/${teaId}`, {
    method: 'PUT',
    body: JSON.stringify({ description: '更新后的说明' })
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.description, '更新后的说明');

  const removed = await requestJson(ctx.baseUrl, `/v1/employee/tea-records/${teaId}`, {
    method: 'DELETE'
  });
  assert.equal(removed.status, 200);

  const missing = await requestJson(ctx.baseUrl, `/v1/employee/tea-records/${teaId}`);
  assert.equal(missing.status, 404);
});

test('下午茶图片上传、访问与删除', async () => {
  const created = await requestJson(ctx.baseUrl, '/v1/employee/tea-records', {
    method: 'POST',
    body: JSON.stringify({
      name: '带图片的下午茶',
      date: '2026-12-21',
      city: '武汉',
      type: '节日特色',
      description: '图片上传测试'
    })
  });
  const teaId = created.body.data.id;

  const form = new FormData();
  form.append('images', new Blob([Buffer.from('fake-png')], { type: 'image/png' }), 'test.png');

  const uploadedResponse = await fetch(`${ctx.baseUrl}/v1/employee/tea-records/${teaId}/images`, {
    method: 'POST',
    body: form
  });
  const uploaded = await uploadedResponse.json();
  assert.equal(uploadedResponse.status, 201);
  assert.equal(uploaded.ok, true);
  assert.equal(uploaded.data.images.length, 1);
  assert.match(uploaded.data.images[0].url, /^\/uploads\//);

  const imageUrl = `${ctx.baseUrl}${uploaded.data.images[0].url}`;
  const fileResponse = await fetch(imageUrl);
  assert.equal(fileResponse.status, 200);
  assert.match(fileResponse.headers.get('content-type') || '', /^image\/png/);

  const deleted = await requestJson(
    ctx.baseUrl,
    `/v1/employee/tea-records/${teaId}/images/${uploaded.data.images[0].id}`,
    { method: 'DELETE' }
  );
  assert.equal(deleted.status, 200);

  const afterDelete = await requestJson(ctx.baseUrl, `/v1/employee/tea-records/${teaId}`);
  assert.equal(afterDelete.body.data.images.length, 0);
});

test('未知接口返回 404 统一响应', async () => {
  const { status, body } = await requestJson(ctx.baseUrl, '/v1/unknown');
  assert.equal(status, 404);
  assert.equal(body.ok, false);
  assert.equal(body.error.code, 'NOT_FOUND');
});
