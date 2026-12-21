/**
 * Data adapter. Same UI, three backends:
 *  - google : Google Apps Script (google.script.run -> apiCall)
 *  - rest   : Professional FastAPI backend (/api/v1)
 *  - demo   : in-browser synthetic data, using the shared server core (no persistence)
 */
var SBSApi = (function () {
  'use strict';
  var mode = 'demo';
  var demo = null;

  function detect() {
    if (window.SBS_FORCE_MODE) return window.SBS_FORCE_MODE;
    if (typeof google !== 'undefined' && google.script && google.script.run) return 'google';
    if (/^https?:$/.test(location.protocol) && !window.SBS_DEMO) return 'rest-probe';
    return 'demo';
  }

  /* ---------------- demo ---------------- */
  function memoryStore(seedData) {
    var rows = seedData.rows.slice(), targets = seedData.targets.slice(), users = seedData.users.slice(), auditLog = [];
    var n = 0;
    return {
      getRows: function () { return rows; },
      insertRow: function (r) { rows.push(r); },
      updateRow: function (r) { for (var i = 0; i < rows.length; i++) if (rows[i].id === r.id) { rows[i] = r; return; } },
      getTargets: function () { return targets; },
      putTarget: function (t) { var i = targets.findIndex(function (x) { return x.id === t.id; }); if (i >= 0) targets[i] = t; else targets.push(t); },
      deleteTarget: function (id) { targets = targets.filter(function (x) { return x.id !== id; }); },
      getUsers: function () { return users; },
      putUser: function (u) { var i = users.findIndex(function (x) { return x.email === u.email; }); if (i >= 0) users[i] = u; else users.push(u); },
      appendAudit: function (a) { auditLog.push(a); },
      getAudit: function () { return auditLog; },
      withLock: function (fn) { return fn(); },
      now: function () { return new Date().toISOString(); },
      uuid: function () { n++; return 'local-' + Date.now().toString(36) + '-' + n; }
    };
  }

  function demoInit() {
    var data = SBSDemo.build(2026, 12);
    var store = memoryStore(data);
    demo = { store: store, core: SBSCore.create(store), email: localStorageGet('sbs-demo-user') || 'admin@demo.local' };
  }
  function localStorageGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function localStorageSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* sandboxed */ } }

  function demoCall(action, payload) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var user = demo.store.getUsers().filter(function (u) { return u.email === demo.email; })[0];
          resolve(JSON.parse(JSON.stringify(demo.core.dispatch(user, action, payload))));
        } catch (e) { reject(e); }
      }, 120);
    });
  }

  /* ---------------- google ---------------- */
  function googleCall(action, payload) {
    return new Promise(function (resolve, reject) {
      google.script.run
        .withSuccessHandler(function (res) {
          var r = typeof res === 'string' ? JSON.parse(res) : res;
          if (r && r.ok) resolve(r.data); else reject(new Error((r && r.error) || 'Request failed'));
        })
        .withFailureHandler(function (err) { reject(err instanceof Error ? err : new Error(String(err && err.message || err))); })
        .apiCall(action, JSON.stringify(payload || {}));
    });
  }

  /* ---------------- rest ---------------- */
  function rest(method, path, body, isForm) {
    var opts = { method: method, credentials: 'same-origin', headers: { 'X-SBS-CSRF': '1' } };
    if (body !== undefined) {
      if (isForm) opts.body = body;
      else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    }
    return fetch('/api/v1' + path, opts).then(function (res) {
      return res.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) { data = { detail: t }; }
        if (!res.ok) {
          var e = new Error((data && (data.detail && (data.detail.message || data.detail))) || res.statusText);
          e.status = res.status; throw e;
        }
        return data;
      });
    });
  }

  function restCall(action, p) {
    p = p || {};
    switch (action) {
      case 'bootstrap': return rest('GET', '/bootstrap');
      case 'saveTransaction': return p.transaction.id ? rest('PATCH', '/transactions/' + encodeURIComponent(p.transaction.id), p.transaction) : rest('POST', '/transactions', p.transaction);
      case 'deleteTransaction': return rest('DELETE', '/transactions/' + encodeURIComponent(p.id) + '?version=' + encodeURIComponent(p.version));
      case 'saveTargets': return rest('PUT', '/targets', { targets: p.targets });
      case 'listUsers': return rest('GET', '/admin/users');
      case 'saveUser': return rest('PUT', '/admin/users', p.user);
      case 'listAudit': return rest('GET', '/admin/audit');
      default: return Promise.reject(new Error('Unsupported action ' + action));
    }
  }

  /* ---------------- public ---------------- */
  function call(action, payload) {
    if (mode === 'google') return googleCall(action, payload);
    if (mode === 'rest') return restCall(action, payload);
    return demoCall(action, payload);
  }

  function readFileText(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(new Error('Could not read file')); };
      fr.readAsText(file);
    });
  }

  /** Import: rest uploads the file (CSV or XLSX parsed server-side); others parse CSV in the browser, server re-validates. */
  function importFile(file, year, mode_, commit) {
    if (mode === 'rest') {
      var fd = new FormData();
      fd.append('file', file); fd.append('year', String(year)); fd.append('mode', mode_); fd.append('commit', commit ? 'true' : 'false');
      return rest('POST', '/import/transactions', fd, true);
    }
    if (/\.xlsx?$/i.test(file.name)) {
      return Promise.reject(new Error('In this edition, save the Excel sheet as CSV (File > Save As > CSV) and import the CSV file.'));
    }
    return readFileText(file).then(function (text) {
      return call('importTable', { table: SBSCalc.parseCSV(text), year: year, mode: mode_, commit: commit });
    });
  }

  function init() {
    var m = detect();
    if (m === 'rest-probe') {
      return fetch('/api/v1/auth/config', { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error('no api');
        return r.json();
      }).then(function (cfg) { mode = 'rest'; return { mode: mode, auth: cfg }; })
        .catch(function () { mode = 'demo'; demoInit(); return { mode: mode }; });
    }
    mode = m;
    if (mode === 'demo') demoInit();
    return Promise.resolve({ mode: mode });
  }

  return {
    init: init,
    mode: function () { return mode; },
    call: call,
    importFile: importFile,
    bootstrap: function () { return call('bootstrap'); },
    saveTransaction: function (t) { return call('saveTransaction', { transaction: t }); },
    deleteTransaction: function (id, version) { return call('deleteTransaction', { id: id, version: version }); },
    saveTargets: function (list) { return call('saveTargets', { targets: list }); },
    listUsers: function () { return call('listUsers'); },
    saveUser: function (u) { return call('saveUser', { user: u }); },
    listAudit: function () { return call('listAudit'); },
    loginGoogle: function (credential) { return rest('POST', '/auth/google', { credential: credential }); },
    loginDev: function (email) { return rest('POST', '/auth/dev', { email: email }); },
    logout: function () { return mode === 'rest' ? rest('POST', '/auth/logout', {}) : Promise.resolve(); },
    demoUsers: function () { return demo ? demo.store.getUsers() : []; },
    demoSwitch: function (email) { if (demo) { demo.email = email; localStorageSet('sbs-demo-user', email); } }
  };
})();
