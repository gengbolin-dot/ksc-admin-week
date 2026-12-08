/*!
 * AOP 员工体验 API 客户端
 * 用法：
 *   AopApi.configure({ baseUrl: 'http://localhost:4137' });
 *   await AopApi.bootstrap({ year: 2026 });
 */
(function (global) {
  'use strict';

  var DEFAULT_BASE = 'http://localhost:4137';
  var baseUrl = DEFAULT_BASE;

  function ApiError(status, code, message, details) {
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.message = message;
    this.details = details;
    if (Error.captureStackTrace) Error.captureStackTrace(this, ApiError);
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  function trimSlash(value) {
    return String(value || '').replace(/\/+$/, '');
  }

  function query(params) {
    var pairs = [];
    Object.keys(params || {}).forEach(function (key) {
      var value = params[key];
      if (value === undefined || value === null || value === '') return;
      pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
    });
    return pairs.length ? '?' + pairs.join('&') : '';
  }

  function absoluteUrl(url) {
    if (!url) return url;
    if (/^https?:\/\//i.test(url) || /^data:/i.test(url)) return url;
    return trimSlash(baseUrl) + (url.charAt(0) === '/' ? url : '/' + url);
  }

  async function request(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    var isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
    if (!isForm && opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    var response = await fetch(trimSlash(baseUrl) + path, Object.assign({}, opts, { headers: headers }));
    var text = await response.text();
    var payload = text ? JSON.parse(text) : null;

    if (!response.ok || (payload && payload.ok === false)) {
      var error = (payload && payload.error) || {};
      throw new ApiError(
        response.status,
        error.code || 'HTTP_ERROR',
        error.message || ('请求失败：' + response.status),
        error.details
      );
    }
    return payload ? payload.data : null;
  }

  function mapActivity(item) {
    var note = item.note || '';
    return {
      id: item.id,
      name: item.name,
      date: item.date || '',
      city: item.city,
      theme: item.theme || '',
      people: Number(item.people) || 0,
      satisfaction: item.satisfaction === null || item.satisfaction === undefined ? '—' : item.satisfaction + '%',
      surveys: Number(item.surveys) || 0,
      desc: note,
      note: note
    };
  }

  function mapTea(item) {
    return {
      id: item.id,
      name: item.name,
      date: item.date || '',
      city: item.city,
      type: item.type,
      desc: item.description || '',
      images: (item.images || []).map(function (image) {
        return absoluteUrl(image.url);
      })
    };
  }

  function toActivityPayload(input) {
    var body = input || {};
    var satisfaction = body.satisfaction;
    if (typeof satisfaction === 'string') {
      satisfaction = satisfaction.replace('%', '').trim();
      satisfaction = satisfaction === '' || satisfaction === '—' ? null : Number(satisfaction);
    }
    return {
      name: body.name,
      date: body.date || '',
      city: body.city || '双城',
      theme: body.theme || '',
      people: Number(body.people) || 0,
      satisfaction: satisfaction === undefined ? null : satisfaction,
      surveys: Number(body.surveys) || 0,
      note: body.note !== undefined ? body.note : (body.desc || '')
    };
  }

  function toTeaPayload(input) {
    var body = input || {};
    return {
      name: body.name,
      date: body.date || '',
      city: body.city || '北京',
      type: body.type || '日常下午茶',
      description: body.description !== undefined ? body.description : (body.desc || '')
    };
  }

  var AopApi = {
    ApiError: ApiError,
    configure: function (options) {
      if (options && options.baseUrl) baseUrl = trimSlash(options.baseUrl);
      return AopApi;
    },
    getBaseUrl: function () {
      return baseUrl;
    },

    health: function () {
      return request('/health');
    },
    summary: function (params) {
      return request('/v1/employee/summary' + query(params));
    },

    listActivities: function (params) {
      return request('/v1/employee/activities' + query(params));
    },
    getActivity: function (id) {
      return request('/v1/employee/activities/' + encodeURIComponent(id));
    },
    createActivity: function (input) {
      return request('/v1/employee/activities', {
        method: 'POST',
        body: JSON.stringify(toActivityPayload(input))
      });
    },
    updateActivity: function (id, input) {
      return request('/v1/employee/activities/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify(toActivityPayload(input))
      });
    },
    deleteActivity: function (id) {
      return request('/v1/employee/activities/' + encodeURIComponent(id), { method: 'DELETE' });
    },
    activityHistory: function (id) {
      return request('/v1/employee/activities/' + encodeURIComponent(id) + '/history');
    },

    listTeaRecords: function (params) {
      return request('/v1/employee/tea-records' + query(params));
    },
    getTeaRecord: function (id) {
      return request('/v1/employee/tea-records/' + encodeURIComponent(id));
    },
    createTeaRecord: function (input) {
      return request('/v1/employee/tea-records', {
        method: 'POST',
        body: JSON.stringify(toTeaPayload(input))
      });
    },
    updateTeaRecord: function (id, input) {
      return request('/v1/employee/tea-records/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify(toTeaPayload(input))
      });
    },
    deleteTeaRecord: function (id) {
      return request('/v1/employee/tea-records/' + encodeURIComponent(id), { method: 'DELETE' });
    },
    uploadTeaImages: function (id, files) {
      var form = new FormData();
      Array.prototype.forEach.call(files || [], function (file) {
        form.append('images', file);
      });
      return request('/v1/employee/tea-records/' + encodeURIComponent(id) + '/images', {
        method: 'POST',
        body: form
      });
    },
    deleteTeaImage: function (id, imageId) {
      return request(
        '/v1/employee/tea-records/' + encodeURIComponent(id) + '/images/' + encodeURIComponent(imageId),
        { method: 'DELETE' }
      );
    },

    /**
     * 拉取员工体验数据并写入原型全局变量与 localStorage。
     */
    bootstrap: async function (params) {
      var filters = params || {};
      var results = await Promise.all([
        AopApi.listActivities(filters),
        AopApi.listTeaRecords(filters)
      ]);
      var activities = results[0].map(mapActivity);
      var teas = results[1].map(mapTea);

      global._dc2Activities = activities;
      global._dc2Tea = teas;

      try {
        localStorage.setItem('aop_dc2_activities', JSON.stringify(activities));
        localStorage.setItem('aop_dc2_emp_tea', JSON.stringify(teas));
        localStorage.setItem('aop_dc2_data_source', 'api');
      } catch (error) {
        /* localStorage 不可用时忽略 */
      }

      if (global.DATA_CENTER && Array.isArray(global.DATA_CENTER.modules)) {
        var employee = global.DATA_CENTER.modules.find(function (module) {
          return module && module.id === 'employee';
        });
        if (employee) employee.activities = activities;
      }

      return { activities: activities, teas: teas };
    }
  };

  global.AopApi = AopApi;
})(typeof window !== 'undefined' ? window : globalThis);
