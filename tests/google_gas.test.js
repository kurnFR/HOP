/*
 * Runs the real Google Edition API project (.gs files) inside a simulated Apps Script runtime.
 * Mocks: SpreadsheetApp, PropertiesService, LockService, CacheService, UrlFetchApp, Utilities, Session, ContentService.
 * This verifies storage mapping, token verification, RBAC wiring and error handling without a Google account.
 * It does NOT replace the live G0 deployment test in docs/deploy/GOOGLE_DEPLOY.md.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const API = path.join(__dirname, '..', 'apps', 'google', 'api-project');
const FX = path.join(__dirname, '..', 'shared', 'fixtures');

function makeRuntime(opts) {
  const props = Object.assign({}, opts.props || {});
  const books = {};
  let n = 0;
  function Sheet(name) {
    this.name = name; this.data = []; this.width = 26; this.height = 1000;
  }
  Sheet.prototype.getLastRow = function () { return this.data.length; };
  Sheet.prototype.getMaxRows = function () { return this.height; };
  Sheet.prototype.getMaxColumns = function () { return this.width; };
  Sheet.prototype.insertColumnsAfter = function (at, count) { assert.equal(at, this.width); this.width += count; };
  Sheet.prototype.insertRowsAfter = function (at, count) { assert.equal(at, this.height); this.height += count; };
  Sheet.prototype.setFrozenRows = function () {};
  Sheet.prototype.deleteRow = function (r) { this.data.splice(r - 1, 1); };
  Sheet.prototype.getRange = function (r, c, nr, nc) {
    const sh = this; nr = nr || 1; nc = nc || 1;
    assert.ok(c + nc - 1 <= sh.width && r + nr - 1 <= sh.height, 'outside sheet grid');
    const rng = {
      getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = sh.data[r - 1 + i] || []; const o = []; for (let j = 0; j < nc; j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); out.push(o); } return out; },
      setValues(v) {
        for (let i = 0; i < nr; i++) {
          while (sh.data.length < r + i) sh.data.push([]);
          for (let j = 0; j < nc; j++) {
            let val = v[i][j];
            if (typeof val === 'string' && val.startsWith("'")) val = val.slice(1);          // apostrophe => literal text
            else if (typeof val === 'string' && /^[=+\-@]/.test(val)) val = '#FORMULA!' + val; // would have become a formula
            sh.data[r - 1 + i][c - 1 + j] = val;
          }
        }
        return rng;
      },
      setNumberFormat() { return rng; }, setFontWeight() { return rng; }, setBackground() { return rng; }, setFontColor() { return rng; }
    };
    return rng;
  };
  function Book(id, name) { this.id = id; this.name = name; this.sheets = [new Sheet('Sheet1')]; }
  Book.prototype.getSheetByName = function (nm) { return this.sheets.find(s => s.name === nm) || null; };
  Book.prototype.insertSheet = function (nm) { const s = new Sheet(nm); this.sheets.push(s); return s; };
  Book.prototype.getSheets = function () { return this.sheets; };
  Book.prototype.deleteSheet = function (s) { this.sheets = this.sheets.filter(x => x !== s); };
  Book.prototype.getId = function () { return this.id; };
  Book.prototype.getUrl = function () { return 'https://docs.google.com/spreadsheets/d/' + this.id; };
  Book.prototype.getName = function () { return this.name; };
  Book.prototype.copy = function (nm) { return new Book('copy', nm); };

  const session = { active: opts.owner, effective: opts.owner };
  const tokens = opts.tokens || {};
  const fetchLog = [];
  const cache = {};
  const ctx = {
    console: { log() {}, error() {} },
    ScriptApp: { getProjectTriggers: () => [], EventType: { CLOCK: "CLOCK" } },
    SpreadsheetApp: {
      create(nm) { const id = 'book' + (++n); books[id] = new Book(id, nm); return books[id]; },
      openById(id) { if (!books[id]) throw new Error('not found'); return books[id]; },
      flush() {}
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
    UrlFetchApp: {
      fetch(url) {
        fetchLog.push(url);
        const tok = decodeURIComponent(url.split('id_token=')[1]);
        const claims = tokens[tok];
        return { getResponseCode: () => (claims ? 200 : 400), getContentText: () => JSON.stringify(claims || { error: 'invalid_token' }) };
      }
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s).digest()),
      base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
      base64DecodeWebSafe: s => Array.from(Buffer.from(s, 'base64url')),
      newBlob: bytes => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      getUuid: () => crypto.randomUUID(),
      formatDate: () => '2026-12-11 02:00'
    },
    Session: { getActiveUser: () => ({ getEmail: () => session.active }), getEffectiveUser: () => ({ getEmail: () => session.effective }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => ({ body: s }) }) },
    HtmlService: { createTemplateFromFile: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, html: 'UI' }) }) },
    Date, JSON, Math, Number, String, Object, Array, Error, isFinite, encodeURIComponent, decodeURIComponent
  };
  vm.createContext(ctx);
  if (!opts.empty) for (const f of ['Shared.gs', 'Store.gs', 'Auth.gs', 'Main.gs', 'Setup.gs']) vm.runInContext(fs.readFileSync(path.join(API, f), 'utf8'), ctx, { filename: f });
  return { ctx, props, books, session, fetchLog };
}

const now = Math.floor(Date.now() / 1000);
const AUD = 'ui-client-123.apps.googleusercontent.com';
const claims = (email, extra) => Object.assign({ iss: 'https://accounts.google.com', aud: AUD, email, email_verified: 'true', exp: String(now + 3000), sub: 'sub-' + email }, extra || {});
const T = {
  'a.owner.sig': claims('owner@gmail.com'), 'a.sales.sig': claims('andi.sales@gmail.com'), 'a.ops.sig': claims('ops.team@gmail.com'),
  'a.stranger.sig': claims('stranger@gmail.com'), 'a.wrongaud.sig': claims('owner@gmail.com', { aud: 'other-app' }),
  'a.expired.sig': claims('owner@gmail.com', { exp: String(now - 10) }), 'a.unverified.sig': claims('owner@gmail.com', { email_verified: 'false' })
};

function boot() {
  const rt = makeRuntime({ owner: 'owner@gmail.com', tokens: T });
  rt.ctx.setup();
  rt.props.ALLOWED_AUDIENCES = AUD;
  const call = (token, action, payload) => JSON.parse(rt.ctx.doPost({ postData: { contents: JSON.stringify({ idToken: token, action, payload }) } }).body);
  return { rt, call };
}

test('setup creates private database tabs and registers owner as ADMIN', () => {
  const { rt, call } = boot();
  const book = Object.values(rt.books)[0];
  assert.deepEqual(book.getSheets().map(s => s.name), ['Transactions', 'Targets', 'Users', 'AuditLog']);
  const r = call('a.owner.sig', 'bootstrap');
  assert.equal(r.ok, true);
  assert.equal(r.data.me.role, 'ADMIN');
  assert.equal(rt.props.AUTH_MODE, 'PROXY');
});

test('identity token checks: audience, expiry, verification, unknown user', () => {
  const { call } = boot();
  assert.match(call('a.wrongaud.sig', 'bootstrap').error, /UNAUTHENTICATED: Token was not issued/);
  assert.match(call('a.expired.sig', 'bootstrap').error, /expired/);
  assert.match(call('a.unverified.sig', 'bootstrap').error, /not verified/);
  assert.match(call('forged.token.sig', 'bootstrap').error, /rejected by Google/);
  assert.match(call('', 'bootstrap').error, /Missing identity token/);
  assert.match(call('a.stranger.sig', 'bootstrap').error, /FORBIDDEN: stranger@gmail.com is not registered/);
});

test('verified tokens are cached (one tokeninfo call per token)', () => {
  const { rt, call } = boot();
  call('a.owner.sig', 'bootstrap'); call('a.owner.sig', 'bootstrap'); call('a.owner.sig', 'bootstrap');
  assert.equal(rt.fetchLog.filter(u => u.includes('a.owner.sig')).length, 1);
});

test('full flow through Google Sheets storage: users, import, targets, RBAC scoping', () => {
  const { rt, call } = boot();
  assert.equal(call('a.owner.sig', 'saveUser', { user: { email: 'andi.sales@gmail.com', name: 'Andi', role: 'SALES', sales_pic: 'ANDI' } }).ok, true);
  assert.equal(call('a.owner.sig', 'saveUser', { user: { email: 'ops.team@gmail.com', name: 'Ops', role: 'OPERATIONS' } }).ok, true);
  const csv = fs.readFileSync(path.join(FX, 'golden_transactions.csv'), 'utf8');
  const table = rt.ctx.SBSCalc.parseCSV(csv);
  const prev = call('a.owner.sig', 'importTable', { table, year: 2026, mode: 'skip', commit: false });
  assert.equal(prev.data.summary.insert, 6);
  const com = call('a.owner.sig', 'importTable', { table, year: 2026, mode: 'skip', commit: true });
  assert.deepEqual(com.data.committed, { insert: 6, update: 0 });
  const tg = call('a.owner.sig', 'saveTargets', { targets: [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 3, target_amount: 20000000 }, { target_type: 'SALES', entity: 'BELLA', year: 2026, month: 3, target_amount: 10000000 }] });
  assert.equal(tg.data.saved, 2);

  // Data persisted in the sheet with leading zeros as text
  const txSheet = Object.values(rt.books)[0].getSheetByName('Transactions');
  assert.equal(txSheet.data.length, 7);
  const numCol = rt.ctx.SHEETS_.Transactions.indexOf('transaction_number');
  assert.equal(txSheet.data[1][numCol], '001');

  // Reload from sheet: types restored
  const admin = call('a.owner.sig', 'bootstrap').data;
  assert.equal(admin.rows.length, 6);
  const r6 = admin.rows.find(r => r.transaction_number === '006');
  assert.equal(r6.total_business, 300000000);
  assert.equal(typeof r6.version, 'number');
  assert.equal(r6.deleted, false);

  const sales = call('a.sales.sig', 'bootstrap').data;
  assert.ok(sales.rows.length === 3 && sales.rows.every(r => r.sales_pic === 'ANDI'));
  assert.ok(sales.targets.every(t => t.entity === 'ANDI'));
  assert.equal(sales.users, undefined);

  const ops = call('a.ops.sig', 'bootstrap').data;
  assert.ok(ops.rows.every(r => r.fee === null));
  assert.match(call('a.ops.sig', 'saveTargets', { targets: [{ target_type: 'OWNERSHIP', entity: 'PT A', year: 2026, month: 3, target_amount: 5 }] }).error, /FORBIDDEN/);
  assert.match(call('a.sales.sig', 'listAudit').error, /FORBIDDEN/);
  assert.ok(call('a.owner.sig', 'listAudit').data.length >= 4);
});

test('formula injection is stored as literal text and concurrency is enforced', () => {
  const { rt, call } = boot();
  const created = call('a.owner.sig', 'saveTransaction', { transaction: { transaction_number: '100', year: 2026, month: 5, sales_pic: 'ANDI', project_status: 'ON GOING', number_of_shipment: 1, notes: '=IMPORTRANGE("x","y")', vessel_name: '+cmd' } });
  assert.equal(created.ok, true, created.error);
  const sheet = Object.values(rt.books)[0].getSheetByName('Transactions');
  const flat = sheet.data.flat().map(String);
  assert.ok(!flat.some(v => v.startsWith('#FORMULA!')), 'no cell interpreted as formula');
  const back = call('a.owner.sig', 'bootstrap').data.rows.find(r => r.transaction_number === '100');
  assert.equal(back.notes, '=IMPORTRANGE("x","y")');
  const upd = call('a.owner.sig', 'saveTransaction', { transaction: Object.assign({}, back, { notes: 'v2' }) });
  assert.equal(upd.data.version, 2);
  assert.match(call('a.owner.sig', 'saveTransaction', { transaction: Object.assign({}, back, { notes: 'stale' }) }).error, /CONFLICT/);
  const del = call('a.owner.sig', 'saveTargets', { targets: [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 1, target_amount: 5 }, { target_type: 'SALES', entity: 'ANDI', year: 2026, month: 2, target_amount: 6 }] });
  assert.equal(del.data.saved, 2);
  const cleared = call('a.owner.sig', 'saveTargets', { targets: [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 1, target_amount: null }, { target_type: 'SALES', entity: 'ANDI', year: 2026, month: 2, target_amount: 7 }] });
  assert.equal(cleared.data.removed, 1);
  assert.deepEqual(cleared.data.targets.map(t => [t.month, t.target_amount]), [[2, 7]]);
});

test('setup and direct browser calls are blocked for non-owners / wrong mode', () => {
  const { rt } = boot();
  rt.session.active = 'intruder@gmail.com';
  assert.throws(() => rt.ctx.setup(), /Only the script owner/);
  assert.match(JSON.parse(rt.ctx.apiCall('bootstrap', '{}')).error, /disabled in PROXY mode/);
  rt.props.AUTH_MODE = 'WORKSPACE';
  assert.match(JSON.parse(rt.ctx.apiCall('bootstrap', '{}')).error, /intruder@gmail.com is not registered/);
  rt.session.active = 'owner@gmail.com';
  assert.equal(JSON.parse(rt.ctx.apiCall('bootstrap', '{}')).ok, true);
  assert.match(JSON.parse(rt.ctx.doPost({ postData: { contents: '{}' } }).body).error, /proxy disabled/);
});

test('internal errors are not leaked to clients', () => {
  const { rt, call } = boot();
  rt.props.DB_SPREADSHEET_ID = 'missing-book';
  const r = call('a.owner.sig', 'bootstrap');
  assert.match(r.error, /^INTERNAL:/);
});

test('Sheets expands a narrow grid and grows past the last allocated row', () => {
  const { rt, call } = boot();
  const sheet = Object.values(rt.books)[0].getSheetByName('Transactions');
  assert.ok(sheet.width >= rt.ctx.SHEETS_.Transactions.length);
  sheet.height = 2;
  const table = rt.ctx.SBSCalc.parseCSV(fs.readFileSync(path.join(FX, 'golden_transactions.csv'), 'utf8'));
  assert.equal(call('a.owner.sig', 'importTable', {table, year: 2026, commit: true}).data.committed.insert, 6);
  assert.ok(sheet.height >= 7);
  assert.equal(call('a.owner.sig', 'bootstrap').data.rows.length, 6);
});

test('changing allowed audiences invalidates previous cache hits', () => {
  const { rt, call } = boot();
  assert.equal(call('a.owner.sig', 'bootstrap').ok, true);
  rt.props.ALLOWED_AUDIENCES = 'replacement-client';
  assert.match(call('a.owner.sig', 'bootstrap').error, /not issued/);
});

test('Google UI proxy forwards the signed-in identity to the actual API handler', () => {
  const { rt } = boot();
  let identity = 'a.owner.sig';
  const ui = {
    PropertiesService: {getScriptProperties: () => ({getProperty: () => 'https://script.google.com/macros/s/test-api/exec'})},
    ScriptApp: {getIdentityToken: () => identity},
    UrlFetchApp: {fetch(url, req) {
      const body = rt.ctx.doPost({postData: {contents: req.payload}}).body;
      return {getResponseCode: () => 200, getContentText: () => body};
    }}
  };
  vm.runInNewContext(fs.readFileSync(path.join(API, '../ui-project/Main.gs'), 'utf8'), ui);
  assert.equal(JSON.parse(ui.apiCall('bootstrap', '{}')).data.me.role, 'ADMIN');
  identity = 'a.stranger.sig';
  assert.match(JSON.parse(ui.apiCall('bootstrap', '{}')).error, /not registered/);
});

test('invalid target amounts and duplicate keys leave the entire sheet batch unchanged', () => {
  const { call } = boot();
  const item = {target_type: 'SALES', entity: 'ANDI', year: 2026, month: 1, target_amount: 100};
  const save = targets => call('a.owner.sig', 'saveTargets', {targets});
  assert.equal(save([item]).data.saved, 1);
  for (const bad of [{...item, target_amount: 'oops'}, {...item, target_amount: undefined}, {...item, month: 2}]) {
    assert.match(save([{...item, month: 2}, bad]).error, /VALIDATION/);
    const current = call('a.owner.sig', 'bootstrap').data.targets;
    assert.deepEqual(current.map(x => [x.month, x.target_amount]), [[1, 100]]);
  }
});

test('single-file private Google preview seeds once, renders and stays owner-only', () => {
  const {execFileSync} = require('node:child_process');
  const code = execFileSync('python3', [path.join(__dirname, '../tools/owner_preview.py')], {encoding: 'utf8'});
  const rt = makeRuntime({owner:'owner@example.invalid', tokens:{}, empty:true});
  const ctx = rt.ctx;
  ctx.HtmlService.createHtmlOutput = html => ({html, setTitle(){return this;}, addMetaTag(){return this;}});
  vm.runInContext(code, ctx);
  assert.throws(() => ctx.doGet(), /Run startHop/);
  ctx.startHop();
  const data = () => JSON.parse(ctx.apiCall('bootstrap', '{}'));
  const first = data().data;
  assert.equal(first.me.role, 'ADMIN');
  assert.equal(ctx.healthCheck().ok, true);
  assert.equal(ctx.healthCheck().authMode, 'PRIVATE');
  assert.equal(typeof ctx.backupDatabase, 'undefined');
  assert.match(JSON.parse(ctx.apiCall('bootstrap', '{bad')).error, /^BAD_REQUEST:/);
  assert.ok(first.rows.length > 200 && first.targets.length === 144);
  ctx.startHop();
  assert.equal(data().data.rows.length, first.rows.length);
  assert.equal(Object.keys(rt.books).length, 1);
  assert.match(ctx.doGet().html, /SBS_FORCE_MODE = 'google'/);
  assert.match(ctx.doGet().html, /<base target="_self">/);
  const table = ctx.SBSCalc.parseCSV(fs.readFileSync(path.join(FX, 'trial_transactions.csv'), 'utf8'));
  assert.match(ctx.doGet().html, /CSV with examples/);
  const examples = ctx.SBSCalc.parseCSV(fs.readFileSync(path.join(API, '../team/transactions-examples.csv'), 'utf8'));
  const upload = (table, commit) => JSON.parse(ctx.apiCall('importTable', JSON.stringify({
    table, mode: 'skip', year: 2026, commit
  })));
  assert.match(upload([['ABC'],['123']], true).error, /^VALIDATION:/);
  assert.equal(upload(examples, false).data.summary.insert, 3);
  const importTrial = commit => JSON.parse(ctx.apiCall('importTable', JSON.stringify({
    table, mode: 'skip', year: 2026, commit
  }))).data;
  assert.equal(importTrial(false).summary.insert, 2);
  assert.equal(data().data.rows.length, first.rows.length);
  assert.deepEqual(importTrial(true).committed, {insert: 2, update: 0});
  assert.equal(importTrial(false).summary.skip, 2);
  const trial = data().data.rows.filter(row => row.customer_company === 'PT TRIAL DEMO');
  assert.equal(ctx.SBSCalc.invoiceEquivalents(trial), 1.5);
  assert.equal(trial.find(r => r.project_status === 'DONE').total_business, 100000000);
  rt.session.active = rt.session.effective = 'other@example.invalid';
  assert.throws(() => ctx.startHop(), /Owner only/);
  assert.throws(() => ctx.doGet(), /Owner only/);
  assert.throws(() => ctx.healthCheck(), /Owner only/);
  assert.match(data().error, /Owner only/);
  assert.equal(data().data, undefined);
});

test('pre-flight JWT validation rejects expired/wrong-aud/unverified tokens without calling tokeninfo', () => {
  const { rt, call } = boot();
  const makeJwt = payload => 'hdr.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.sig';
  const expired = makeJwt(claims('owner@gmail.com', { exp: String(now - 60) }));
  const wrongAud = makeJwt(claims('owner@gmail.com', { aud: 'wrong-client' }));
  const wrongIss = makeJwt(claims('owner@gmail.com', { iss: 'https://evil.example' }));
  const unverified = makeJwt(claims('owner@gmail.com', { email_verified: 'false' }));
  const before = rt.fetchLog.length;
  assert.match(call(expired, 'bootstrap').error, /UNAUTHENTICATED:.*expired/);
  assert.match(call(wrongAud, 'bootstrap').error, /UNAUTHENTICATED:.*not issued/);
  assert.match(call(wrongIss, 'bootstrap').error, /UNAUTHENTICATED:.*issuer/);
  assert.match(call(unverified, 'bootstrap').error, /UNAUTHENTICATED:.*not verified/);
  assert.equal(rt.fetchLog.length, before);
});

test('tokeninfo 429/5xx returns UNAVAILABLE and malformed JSON returns BAD_REQUEST', () => {
  const { rt, call } = boot();
  const origFetch = rt.ctx.UrlFetchApp.fetch;
  rt.ctx.UrlFetchApp.fetch = () => ({ getResponseCode: () => 503, getContentText: () => 'unavailable' });
  assert.match(call('a.owner.sig', 'bootstrap').error, /^UNAVAILABLE:/);
  rt.ctx.UrlFetchApp.fetch = () => ({ getResponseCode: () => 429, getContentText: () => 'rate limited' });
  assert.match(call('a.owner.sig', 'bootstrap').error, /^UNAVAILABLE:/);
  rt.ctx.UrlFetchApp.fetch = origFetch;
  const bad = JSON.parse(rt.ctx.doPost({ postData: { contents: '{not-json' } }).body);
  assert.match(bad.error, /^BAD_REQUEST:/);
});

test('UI proxy rejects non-Apps-Script API_URL and invalid JSON payloads', () => {
  const ui = {
    console: { log() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'https://evil.example/exec' }) },
    ScriptApp: { getIdentityToken: () => 'a.owner.sig' },
    UrlFetchApp: { fetch() { throw new Error('must not call'); } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(API, '../ui-project/Main.gs'), 'utf8'), ui);
  assert.match(JSON.parse(ui.apiCall('bootstrap', '{}')).error, /^SETUP:/);
  ui.PropertiesService = { getScriptProperties: () => ({ getProperty: () => 'https://script.google.com/macros/s/test-api/exec' }) };
  assert.match(JSON.parse(ui.apiCall('bootstrap', '{bad')).error, /^BAD_REQUEST:/);
});

test('healthCheck reports deployment status and backupDatabase prunes expired backups', () => {
  const { rt } = boot();
  rt.props.ALLOWED_AUDIENCES = '';
  const warn = rt.ctx.healthCheck();
  assert.equal(warn.ok, false);
  assert.ok(warn.issues.some(i => /ALLOWED_AUDIENCES/.test(i)));
  rt.props.ALLOWED_AUDIENCES = AUD;
  const ok = rt.ctx.healthCheck();
  assert.equal(ok.ok, true);
  assert.equal(ok.ownerAdminActive, true);
  assert.equal(ok.tabsFound, ok.tabsExpected);

  assert.equal(ok.retentionDays, 30);
  assert.equal(ok.dailyBackupTrigger, false);
  const db = rt.props.DB_SPREADSHEET_ID;
  const file = (id, days, fields) => ({
    id, ownedByMe: true, mimeType: 'application/vnd.google-apps.spreadsheet',
    createdTime: new Date(Date.now() - days * 86400000).toISOString(),
    appProperties: {hopBackupOf: db}, ...fields
  });
  const trashed = [];
  rt.ctx.Drive = {Files: {
    copy(meta, source) {
      assert.equal(source, db);
      assert.equal(meta.appProperties.hopBackupOf, db);
      assert.equal(meta.parents[0], 'root');
      return {id: 'latest'};
    },
    list(options) {
      assert.match(options.q, /hopBackupOf/);
      if (options.pageToken === 'next') return {files: [file('old', 40), file('fresh', 2)]};
      return {nextPageToken: 'next', files: [
        file('latest', 60), file(db, 60), file('unrelated', 60, {appProperties: {}}),
        file('other', 40, {appProperties: {hopBackupOf: 'other-db'}}),
        file('foreign', 90, {ownedByMe: false}), file('doc', 55, {mimeType:'text/plain'})
      ]};
    },
    update(change, id) {assert.equal(change.trashed, true); trashed.push(id);}
  }};
  assert.equal(rt.ctx.backupDatabase().pruned, 1);
  assert.deepEqual(trashed, ['old']);
  rt.props.BACKUP_RETENTION_DAYS = '0';
  assert.equal(rt.ctx.backupDatabase().pruned, 0);
  rt.props.BACKUP_RETENTION_DAYS = '0.01';
  assert.throws(() => rt.ctx.backupDatabase(), /BACKUP_RETENTION_DAYS/);
  rt.props.BACKUP_RETENTION_DAYS = '7';
  rt.ctx.Drive.Files.copy = () => {throw new Error('quota');};
  assert.throws(() => rt.ctx.backupDatabase(), /quota/);
  assert.deepEqual(trashed, ['old']);
  delete rt.props.DB_SPREADSHEET_ID;
  assert.throws(() => rt.ctx.backupDatabase(), /DB_SPREADSHEET_ID/);
});

test('diagnostics report schema and admin problems without exposing database access', () => {
  const {rt} = boot();
  const db = rt.books[rt.props.DB_SPREADSHEET_ID];
  const users = db.getSheetByName('Users');
  const trigger = {getHandlerFunction: () => 'backupDatabase', getEventType: () => 'CLOCK', getUniqueId: () => '7'};
  rt.ctx.ScriptApp.getProjectTriggers = () => [trigger];
  assert.equal(rt.ctx.healthCheck().dailyBackupTrigger, true);
  users.data[1][4] = false;
  assert.equal(rt.ctx.healthCheck().ownerAdminActive, false);
  users.data[0][0] = 'invalid';
  assert.match(rt.ctx.healthCheck().issues.join(), /headers: Users/);
  users.width = 1;
  assert.match(rt.ctx.healthCheck().issues.join(), /narrow: Users/);
  db.deleteSheet(users);
  assert.match(rt.ctx.healthCheck().issues.join(), /Missing sheet tab: Users/);
  rt.props.DB_SPREADSHEET_ID = 'missing';
  assert.equal(rt.ctx.healthCheck().ok, false);
  rt.session.active = '';
  assert.throws(() => rt.ctx.healthCheck(), /FORBIDDEN/);
  assert.throws(() => rt.ctx.backupDatabase(), /FORBIDDEN/);
  assert.throws(() => rt.ctx.backupDatabase({triggerUid: '8'}), /FORBIDDEN/);
  assert.doesNotThrow(() => rt.ctx.assertOwner_({triggerUid: '7'}));
});

test('well-formed local claims still require Google verification and a valid response', () => {
  const {rt, call} = boot();
  const token = 'hdr.' + Buffer.from(JSON.stringify(claims('owner@gmail.com'))).toString('base64url') + '.sig';
  assert.match(call(token, 'bootstrap').error, /^UNAUTHENTICATED/);
  assert.equal(rt.fetchLog.length, 1);
  rt.ctx.UrlFetchApp.fetch = () => {throw new Error('private transport details');};
  assert.match(call(token, 'bootstrap').error, /^UNAVAILABLE:/);
  rt.ctx.UrlFetchApp.fetch = () => ({getResponseCode: () => 200, getContentText: () => '<html>'});
  assert.match(call(token, 'bootstrap').error, /^UNAVAILABLE:/);
  assert.match(JSON.parse(rt.ctx.doPost({postData:{contents:'null'}}).body).error, /^BAD_REQUEST:/);
  rt.props.AUTH_MODE = 'WORKSPACE';
  assert.match(JSON.parse(rt.ctx.apiCall('bootstrap', '[]')).error, /^BAD_REQUEST:/);
});

test('UI only forwards to deployment URLs and hides proxy response failures', () => {
  let url, calls = 0;
  const ui = {
    console: {error() {}},
    PropertiesService: {getScriptProperties: () => ({getProperty: () => url})},
    ScriptApp: {getIdentityToken: () => 'a.owner.sig'},
    UrlFetchApp: {fetch() {calls++; throw new Error('private transport details');}}
  };
  vm.runInNewContext(fs.readFileSync(path.join(API, '../ui-project/Main.gs'), 'utf8'), ui);
  for (const suffix of ['other/exec', 'macros/s/id/dev', 'macros/s/id/exec?next=abc']) {
    url = 'https://script.google.com/' + suffix;
    assert.match(JSON.parse(ui.apiCall('bootstrap', '{}')).error, /^SETUP:/);
  }
  assert.equal(calls, 0);
  url = 'https://script.google.com/macros/s/test-id/exec';
  assert.doesNotMatch(JSON.parse(ui.apiCall('bootstrap', '{}')).error, /private transport/);
  assert.equal(calls, 1);
  ui.UrlFetchApp.fetch = () => ({getResponseCode: () => 200, getContentText: () => '<html>private</html>'});
  assert.match(JSON.parse(ui.apiCall('bootstrap', '{}')).error, /^Request failed/);
});


test('Team package keeps staff access scoped, imports insert-only and backups private', t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hop-team-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  require('node:child_process').execFileSync('python3', [path.join(__dirname, '../tools/google_team.py'), '--out', dir]);
  const owner='owner@example.invalid', api=makeRuntime({owner,tokens:{},empty:true}), ui=makeRuntime({owner,tokens:{},empty:true}), a=api.ctx, u=ui.ctx;
  let triggers=[],files={},deletes=[],clockOpts=[],last,fail=false,logs=[],lock=false;
  const mime='application/vnd.google-apps.spreadsheet';
  function f(id,extra={}){return {id,ownedByMe:true,trashed:false,mimeType:mime,permissions:[{role:'owner'}],...extra};}
  a.console.log=(...s)=>logs.push(s.join(' '));
  a.LockService.getScriptLock=()=>({tryLock(){assert.equal(lock,false);lock=true;return true},releaseLock(){lock=false}});
  a.Drive={Files:{
   create(data,media,params){assert.ok(params.ignoreDefaultVisibility);let b=a.SpreadsheetApp.create(data.name);b.sheets[0].getName=function(){return this.name};return files[b.id]=f(b.id)},
   copy(data,id,opts){assert.ok(opts.ignoreDefaultVisibility);assert.equal(data.appProperties.hopBackupOf,id); if(fail)throw Error('Drive error');
   let copy='copy'+Object.keys(files).length;return files[copy]=f(copy,{appProperties:data.appProperties,createdTime:new Date().toISOString(),snapshot:JSON.stringify(api.books[id].sheets.map(s=>s.data))});},
   get(id){return files[id]},list(opts){return {files:Object.values(files)}},update(data,id){assert.equal(data.trashed,true);files[id].trashed=true;deletes.push(id)}
  }};
  a.ScriptApp.getProjectTriggers=()=>triggers.slice();
  a.ScriptApp.newTrigger=name=>({timeBased(){return this},everyDays(v){clockOpts.push(v);return this},atHour(v){clockOpts.push(v);return this},inTimezone(v){clockOpts.push(v);return this},create(){const t={getUniqueId:()=> 'clock1',getHandlerFunction:()=>name,getEventType:()=> 'CLOCK'};triggers.push(t);return t}});
  a.ScriptApp.deleteTrigger=t=>triggers.splice(triggers.indexOf(t),1);
  u.HtmlService.createHtmlOutput=html=>({html,setTitle(){return this},addMetaTag(){return this}});
  for(let [c,file] of [[a,'01-Owner'],[u,'02-Dashboard']]){
   Object.assign(c.Utilities,{Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(s,k)=>crypto.createHmac('sha256',k).update(s).digest()});
   vm.runInContext(fs.readFileSync(dir+'/'+file+'/Code.gs','utf8'),c);
  }
  assert.equal(JSON.parse(a.doGet().body).service,'HOP Team');
  assert.equal(a.startHop().ok,true);
  assert.deepEqual(clockOpts,[1,2,'Asia/Jakarta']);assert.equal(triggers.length,1);
  assert.equal(api.props.BACKUP_RETENTION_DAYS,'30');assert.equal(a.startHop().ok,true);assert.equal(Object.keys(files).length,2);
  const db=api.books[api.props.DB_SPREADSHEET_ID];assert.deepEqual(db.sheets.map(s=>s.data.length),[1,1,2,1]);
  assert.ok(!logs.join(' ').includes(api.props.HOP_KEY));
  const post=contents=>JSON.parse(a.doPost({postData:{contents}}).body);
  u.UrlFetchApp.fetch=(url,opts)=>{last=opts.payload;const r=post(last);return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(r)}};
  function call(user,action='bootstrap',data={}){ui.session.active=ui.session.effective=user;return JSON.parse(u.apiCall(action,JSON.stringify(data)))}
  function ok(r){assert.equal(r.ok,true,r.error);return r.data}
  function no(r){assert.equal(r.ok,false);assert.equal(r.data,undefined)}
  no(call(owner));ui.props.API_URL='https://script.google.com/macros/s/test/exec';ui.props.HOP_KEY=api.props.HOP_KEY;
  assert.equal(ok(call(owner)).rows.length,0);
  assert.ok(!u.doGet().html.includes(api.props.HOP_KEY));
  no(post(last));no(post('{}'));no(post('bad'));no(call(''));no(call('other@example.invalid','bootstrap',{email:owner}));no(post(last.replace('other@','owner@')));
  ui.session.active='other@example.invalid';ui.session.effective=owner;no(JSON.parse(u.apiCall('bootstrap','{}')));
  const sales='sales@example.invalid',ops='ops@example.invalid',mgr='mgr@example.invalid';
  const add=(email,role,sales_pic='',active=true)=>call(owner,'saveUser',{user:{email,name:role,role,sales_pic,active}});
  no(add(owner,'SALES','A'));no(add(ops,'ADMIN'));no(add(sales,'SALES'));
  ok(add(sales,'SALES','A'));ok(add(ops,'OPERATIONS'));ok(add(mgr,'MANAGEMENT'));
  const tx={transaction_number:'TEST-A',year:2026,month:1,sales_pic:'A',number_of_shipment:1,project_status:'DONE',fee:2000,freight_rate:40,deadweight_df:50};
  const save=(who,t)=>call(who,'saveTransaction',{transaction:t});
  let first=ok(save(owner,tx));let second=ok(save(owner,{...tx,transaction_number:'TEST-B',sales_pic:'B'}));
  assert.equal(ok(call(mgr)).rows.length,2);no(save(mgr,tx));no(call(mgr,'listAudit'));
  assert.equal(ok(call(sales)).rows.length,1);assert.equal(ok(call(sales)).rows[0].fee,2000);
  no(save(sales,second));no(call(ops,'listUsers'));no(call(sales,'saveUser',{user:{email:sales,role:'ADMIN'}}));
  assert.equal(ok(call(ops)).rows[0].fee,null);assert.equal(ok(call(ops)).rows[0].payment_fee_status,null);
  no(call(ops,'importTable'));let revised=ok(save(ops,{...first,route:'ABC',fee:0}));assert.equal(revised.fee,null);
  assert.equal(ok(call(owner)).rows[0].fee,2000);no(save(owner,first));
  let csv=a.SBSCalc.parseCSV(fs.readFileSync(dir+'/transactions-template.csv','utf8'))[0];let line=csv.map(col=>({'NUMBER OF TRANSACTION':'T3','YEAR':'2026','PERIODE':'2','PIC SALES':'A','NUMBER OF SHIPMENT':'1','STATUS PROJECT':'DONE','FEE':'100'}[col]||''));
  const imp=commit=>ok(call(owner,'importTable',{table:[csv,line],mode:'skip',year:2026,commit}));
  assert.equal(imp(false).summary.insert,1);assert.equal(imp(true).committed.insert,1);assert.equal(imp(false).summary.skip,1);
  function sample(number,pic='A',status='ON GOING',fee='',year='2026'){
   const fields={'NUMBER OF TRANSACTION':number,'NUMBER OF SHIPMENT':'1',YEAR:year,PERIODE:1,'PIC SALES':pic,'STATUS PROJECT':status,FEE:fee};
   return csv.map(k=>fields[k]??'');
  }
  const apply=(who,rows,mode='skip',commit=false)=>call(who,'importTable',{table:[csv,...rows],mode,year:2026,commit});
  for(const user of [sales,ops,mgr]){
   no(apply(user,[sample('T3')],'update',true));
   no(apply(user,[sample('T3')],'anything',true));
  }
  no(apply(mgr,[sample('T4')],'skip',true));
  for(const [who,row] of [[sales,sample('T4','B')],[ops,sample('T4','A','DONE',100)],[ops,sample('T4','A','DONE')],[ops,sample('T4','A','PENDING',3000)]]){
   const plan=ok(apply(who,[row]));
   assert.equal(plan.summary.reject,1);
   assert.equal(ok(apply(who,[row],'skip',true)).committed.insert,0);
   if(who===ops)assert.equal(plan.preview[0].fee,null);
  }
  const dup=ok(apply(sales,[sample('TEST-B')]));
  assert.equal(dup.summary.skip,1);assert.equal(dup.preview[0].fee,null);
  assert.equal(ok(apply(sales,[sample('TEST-A','A','ON GOING','','2025')])).summary.insert,1);
  assert.equal(ok(apply(owner,[sample('T3','A','DONE','2500')],'update',true)).committed.update,1);
  assert.equal(ok(call(owner)).rows.find(r=>r.transaction_number==='T3').fee,2500);
  const incoming=[sample('T4'),sample('T4'),sample('T3'),sample('T5','B')];
  let check=ok(apply(sales,incoming));assert.deepEqual([check.summary.insert,check.summary.skip,check.summary.reject],[1,1,2]);
  assert.equal(ok(call(owner)).rows.length,3);

  ok(add(sales,'SALES','A',false));no(apply(sales,[sample('T5')],'skip',true));no(call(sales));no(save(sales,tx));ok(add(mgr,'SALES','B'));assert.equal(ok(call(mgr)).rows.length,1);
  const old={createdTime:'2020-01-01T00:00:00Z',appProperties:{hopBackupOf:db.id}};
  files.expired=f('expired',old);files.manual=f('manual',{...old,appProperties:{}});files.other=f('other',{...old,appProperties:{hopBackupOf:'other'}});
  files[api.props.LAST_BACKUP_ID].createdTime=old.createdTime;
  api.session.active='';assert.throws(()=>a.backupDatabase({triggerUid:'wrong'}));
  assert.throws(()=>a.healthCheck());
  fail=true;assert.throws(()=>a.backupDatabase({triggerUid:'clock1'}));assert.equal(deletes.length,0);fail=false;
  const lastId=api.props.LAST_BACKUP_ID;
  assert.equal(a.backupDatabase({triggerUid:'clock1'}).pruned,1);assert.deepEqual(deletes,['expired']);assert.ok(!files[lastId].trashed);
  assert.ok(files[api.props.LAST_BACKUP_ID].snapshot.includes('TEST-B'));
  api.session.active=owner;api.props.BACKUP_RETENTION_DAYS='0';assert.equal(a.backupDatabase().pruned,0);
  api.props.BACKUP_RETENTION_DAYS='x';assert.throws(()=>a.backupDatabase());api.props.BACKUP_RETENTION_DAYS='30';
  triggers=[];assert.equal(a.healthCheck().ok,false);assert.equal(a.startHop().ok,true);assert.equal(triggers.length,1);
  assert.equal(ok(call(owner)).rows.length,3);
  api.props.PAUSED='yes';no(call(owner));delete api.props.PAUSED;
  files[db.id].permissions.push({role:'reader'});assert.throws(()=>a.backupDatabase());no(call(owner));
});
