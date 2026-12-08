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

test('状态列表初始为空', async () => {
  const { status, body } = await requestJson(ctx.baseUrl, '/v1/state');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.deepEqual(body.data, []);
});

test('状态支持写入、读取、删除', async () => {
  const value = JSON.stringify({ hello: 'world', count: 2 });

  const put = await requestJson(ctx.baseUrl, '/v1/state/aop_demo_state', {
    method: 'PUT',
    body: JSON.stringify({ value })
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.data.key, 'aop_demo_state');

  const get = await requestJson(ctx.baseUrl, '/v1/state/aop_demo_state');
  assert.equal(get.status, 200);
  assert.equal(get.body.data.value, value);

  const removed = await requestJson(ctx.baseUrl, '/v1/state/aop_demo_state', { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.deleted, true);

  const missing = await requestJson(ctx.baseUrl, '/v1/state/aop_demo_state');
  assert.equal(missing.status, 404);
});

test('状态支持批量写入', async () => {
  const result = await requestJson(ctx.baseUrl, '/v1/state/batch', {
    method: 'POST',
    body: JSON.stringify({
      items: [
        { key: 'aop_batch_a', value: '{"a":1}' },
        { key: 'aop_batch_b', value: '{"b":2}' }
      ]
    })
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.length, 2);

  const all = await requestJson(ctx.baseUrl, '/v1/state');
  const keys = all.body.data.map((item) => item.key);
  assert.ok(keys.includes('aop_batch_a'));
  assert.ok(keys.includes('aop_batch_b'));
});

test('状态 key 校验', async () => {
  const badKey = await requestJson(ctx.baseUrl, '/v1/state/bad key', {
    method: 'PUT',
    body: JSON.stringify({ value: 'x' })
  });
  assert.equal(badKey.status, 400);

  const sensitive = await requestJson(ctx.baseUrl, '/v1/state/aop_auth_session', {
    method: 'PUT',
    body: JSON.stringify({ value: 'x' })
  });
  assert.equal(sensitive.status, 400);

  const notString = await requestJson(ctx.baseUrl, '/v1/state/aop_bad_value', {
    method: 'PUT',
    body: JSON.stringify({ value: 123 })
  });
  assert.equal(notString.status, 400);
});

test('写入活动状态时同步结构化活动表', async () => {
  const activities = [
    {
      id: '9100',
      name: '同步后的家庭日',
      date: '2026-05-20',
      city: '双城',
      theme: '双城同办',
      people: 100,
      satisfaction: '95%',
      surveys: 50,
      desc: '来自原型 localStorage'
    }
  ];

  const put = await requestJson(ctx.baseUrl, '/v1/state/aop_dc2_activities', {
    method: 'PUT',
    body: JSON.stringify({ value: JSON.stringify(activities) })
  });
  assert.equal(put.status, 200);

  const list = await requestJson(ctx.baseUrl, '/v1/employee/activities');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].name, '同步后的家庭日');
  assert.equal(list.body.data[0].satisfaction, 95);
  assert.equal(list.body.data[0].people, 100);
  assert.equal(list.body.data[0].note, '来自原型 localStorage');
});

test('写入下午茶状态时同步结构化下午茶表', async () => {
  const teas = [
    {
      id: 'tea_sync_1',
      name: '同步下午茶',
      date: '2026-12-01',
      city: '北京',
      type: '节日特色',
      desc: '来自原型',
      images: ['data:image/png;base64,AAAA']
    }
  ];

  const put = await requestJson(ctx.baseUrl, '/v1/state/aop_dc2_emp_tea', {
    method: 'PUT',
    body: JSON.stringify({ value: JSON.stringify(teas) })
  });
  assert.equal(put.status, 200);

  const list = await requestJson(ctx.baseUrl, '/v1/employee/tea-records');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].name, '同步下午茶');
  assert.equal(list.body.data[0].images.length, 1);
});
