/*!
 * AOP 本地数据库持久层
 *
 * 设计：
 * 1. 页面加载时先从 SQLite 的 app_state 表恢复所有 aop_* 数据到 localStorage；
 * 2. 之后拦截 localStorage 写入，防抖同步到后端；
 * 3. 后端不可用时自动降级为 localStorage，页面仍可正常使用；
 * 4. 员工体验的两个 key 会由后端同步到结构化活动/下午茶表。
 *
 * 配置：在引入本文件前设置 window.AOP_API_BASE，默认 http://localhost:4137
 */
(function (global) {
  'use strict';

  var DEFAULT_BASE =
    global.location && global.location.protocol === 'file:'
      ? 'http://localhost:4137'
      : (global.location && global.location.origin) || 'http://localhost:4137';
  var baseUrl = String(global.AOP_API_BASE || DEFAULT_BASE).replace(/\/+$/, '');
  var MIRROR_RE = /^(aop_|okr_|week_|weekly_report_|submitted_|submitTime_|meeting_submitted_|dc_)/;
  var SENSITIVE_RE = /(session|auth|token|password|secret)/i;
  var DEBOUNCE_MS = 300;
  var MAX_RETRY_MS = 30000;
  var DIRTY_KEY = '__aop_dirty_keys';

  var pending = Object.create(null);
  var timers = Object.create(null);
  var versions = Object.create(null);
  var chains = Object.create(null);
  var lastSynced = Object.create(null);
  var retryCount = Object.create(null);
  var remoteKeys = Object.create(null);
  var dirtyKeys = Object.create(null);
  var connected = false;

  var rawSet = Storage.prototype.setItem;
  var rawRemove = Storage.prototype.removeItem;

  function shouldMirror(key) {
    return typeof key === 'string' && MIRROR_RE.test(key) && !SENSITIVE_RE.test(key);
  }

  function loadDirty() {
    try {
      var raw = global.localStorage.getItem(DIRTY_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        list.forEach(function (key) {
          if (typeof key === 'string') dirtyKeys[key] = true;
        });
      }
    } catch (error) {
      dirtyKeys = Object.create(null);
    }
  }

  function persistDirty() {
    try {
      rawSet.call(global.localStorage, DIRTY_KEY, JSON.stringify(Object.keys(dirtyKeys)));
    } catch (error) {
      /* ignore */
    }
  }

  function markDirty(key) {
    dirtyKeys[key] = true;
    persistDirty();
  }

  function clearDirty(key) {
    if (!dirtyKeys[key]) return;
    delete dirtyKeys[key];
    persistDirty();
  }

  function hydrateSync() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', baseUrl + '/v1/state', false);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.send(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        var payload = JSON.parse(xhr.responseText || '{}');
        var items = (payload && payload.data) || [];
        items.forEach(function (item) {
          if (!shouldMirror(item.key)) return;
          if (dirtyKeys[item.key]) return;
          remoteKeys[item.key] = true;
          lastSynced[item.key] = item.value;
          try {
            rawSet.call(global.localStorage, item.key, item.value);
          } catch (error) {
            /* 单个 key 写入失败不影响其余数据 */
          }
        });
        connected = true;
        return true;
      }
    } catch (error) {
      connected = false;
    }
    return false;
  }

  function request(path, options) {
    return fetch(baseUrl + path, options).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json().catch(function () {
        return null;
      });
    });
  }

  function enqueue(key, task) {
    var previous = chains[key] || Promise.resolve();
    chains[key] = previous.then(task, task);
    return chains[key];
  }

  function scheduleRetry(key, value) {
    pending[key] = value;
    retryCount[key] = (retryCount[key] || 0) + 1;
    var delay = Math.min(MAX_RETRY_MS, 1000 * Math.pow(2, retryCount[key]));
    clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      flushKey(key);
    }, delay);
  }

  function flushKey(key) {
    var value = pending[key];
    if (value === undefined) return;
    delete pending[key];
    var version = versions[key];

    enqueue(key, function () {
      return request('/v1/state/' + encodeURIComponent(key), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: value }),
        keepalive: true
      })
        .then(function () {
          connected = true;
          retryCount[key] = 0;
          clearDirty(key);
          if (versions[key] === version) lastSynced[key] = value;
        })
        .catch(function () {
          connected = false;
          scheduleRetry(key, value);
        });
    });
  }

  function schedule(key, value) {
    if (lastSynced[key] === value) return;
    versions[key] = (versions[key] || 0) + 1;
    pending[key] = value;
    markDirty(key);
    clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      flushKey(key);
    }, DEBOUNCE_MS);
  }

  function scheduleDelete(key) {
    delete pending[key];
    versions[key] = (versions[key] || 0) + 1;
    clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      enqueue(key, function () {
        return fetch(baseUrl + '/v1/state/' + encodeURIComponent(key), {
          method: 'DELETE',
          keepalive: true
        })
          .then(function (response) {
            if (response.ok) {
              connected = true;
              clearDirty(key);
              delete lastSynced[key];
              delete remoteKeys[key];
            }
          })
          .catch(function () {
            connected = false;
          });
      });
    }, DEBOUNCE_MS);
  }

  function bootstrapMissing() {
    if (!connected) return;
    var items = [];
    for (var i = 0; i < global.localStorage.length; i++) {
      var key = global.localStorage.key(i);
      if (!shouldMirror(key)) continue;
      if (remoteKeys[key] && !dirtyKeys[key]) continue;
      items.push({ key: key, value: global.localStorage.getItem(key) });
    }
    if (!items.length) return;

    request('/v1/state/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: items })
    })
      .then(function () {
        items.forEach(function (item) {
          remoteKeys[item.key] = true;
          lastSynced[item.key] = item.value;
          clearDirty(item.key);
        });
      })
      .catch(function () {
        /* 下次变更时再补写 */
      });
  }

  function wrapStorage() {
    Storage.prototype.setItem = function (key, value) {
      rawSet.call(this, key, value);
      if (shouldMirror(key)) schedule(key, String(value));
    };
    Storage.prototype.removeItem = function (key) {
      rawRemove.call(this, key);
      if (shouldMirror(key)) scheduleDelete(key);
    };
  }

  function flushSync() {
    Object.keys(pending).forEach(function (key) {
      var value = pending[key];
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('PUT', baseUrl + '/v1/state/' + encodeURIComponent(key), false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ value: value }));
        if (xhr.status >= 200 && xhr.status < 300) {
          lastSynced[key] = value;
          clearDirty(key);
        }
      } catch (error) {
        /* 关闭页面时同步失败，保留 localStorage */
      }
      delete pending[key];
    });
  }

  loadDirty();
  hydrateSync();
  wrapStorage();
  bootstrapMissing();

  global.addEventListener('pagehide', flushSync);
  global.addEventListener('beforeunload', flushSync);

  global.AopPersistence = {
    isConnected: function () {
      return connected;
    },
    status: function () {
      return {
        connected: connected,
        baseUrl: baseUrl,
        pending: Object.keys(pending).length,
        keys: Object.keys(lastSynced).length
      };
    },
    flush: flushSync,
    hydrate: hydrateSync
  };

  console.info(
    '[AopPersistence] ' +
      (connected ? '已连接本地数据库 ' : '未连接数据库，使用 localStorage 兜底 ') +
      baseUrl
  );
})(window);
