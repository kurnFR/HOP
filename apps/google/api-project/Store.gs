/**
 * Google Sheets storage for the shared server core (SBSCore store contract).
 * Runs ONLY in the API project, which executes as the deploying owner.
 * The company spreadsheet stays private: never share it with app users.
 */
var SHEETS_ = {
  Transactions: ['id', 'version', 'deleted'].concat(SBSCore.TX_FIELDS).concat(['created_at', 'created_by', 'updated_at', 'updated_by']),
  Targets: ['id', 'target_type', 'entity', 'year', 'month', 'target_amount', 'updated_at', 'updated_by'],
  Users: ['email', 'name', 'role', 'sales_pic', 'active', 'updated_at', 'updated_by'],
  AuditLog: ['id', 'at', 'actor', 'role', 'action', 'entity', 'entity_id', 'summary']
};
var NUMERIC_COLS_ = ['version', 'number_of_shipment', 'year', 'month', 'vessel_size', 'deadweight_df', 'freight_rate', 'fee', 'total_business',
  'demurrage', 'stay_pol', 'stay_pod', 'total_stay', 'target_amount'];
var BOOL_COLS_ = ['deleted', 'active'];

function db_() {
  var id = PropertiesService.getScriptProperties().getProperty('DB_SPREADSHEET_ID');
  if (!id) throw new Error('SETUP: Run setup() in the API project first.');
  return SpreadsheetApp.openById(id);
}

/** Guard against spreadsheet formula injection: text beginning with = + - @ is stored as literal text. */
function cellValue_(col, v) {
  if (v === null || v === undefined) return '';
  if (BOOL_COLS_.indexOf(col) >= 0) return v === true || v === 'true' || v === 'TRUE';
  if (NUMERIC_COLS_.indexOf(col) >= 0) return typeof v === 'number' && isFinite(v) ? v : '';
  var s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function readValue_(col, v) {
  if (v === '' || v === null || v === undefined) return BOOL_COLS_.indexOf(col) >= 0 ? false : null;
  if (BOOL_COLS_.indexOf(col) >= 0) return v === true || String(v).toUpperCase() === 'TRUE';
  if (NUMERIC_COLS_.indexOf(col) >= 0) { var n = Number(v); return isFinite(n) ? n : null; }
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function createSheetsStore_() {
  var ss = db_(), memo = {};

  function sheet(name) {
    var sh = ss.getSheetByName(name);
    if (!sh) throw new Error('SETUP: Missing sheet ' + name + '. Run setup() again.');
    return sh;
  }
  function load(name) {
    if (memo[name]) return memo[name];
    var cols = SHEETS_[name], sh = sheet(name), last = sh.getLastRow();
    var values = last > 1 ? sh.getRange(2, 1, last - 1, cols.length).getValues() : [];
    var list = [], index = {};
    values.forEach(function (row, i) {
      var o = {};
      cols.forEach(function (c, j) { o[c] = readValue_(c, row[j]); });
      o._row = i + 2;
      list.push(o);
      index[name === 'Users' ? String(o.email).toLowerCase() : o.id] = o;
    });
    memo[name] = { list: list, index: index };
    return memo[name];
  }
  function toRow(name, o) { return SHEETS_[name].map(function (c) { return cellValue_(c, o[c]); }); }
  function clean(o) { var c = {}; for (var k in o) if (k !== '_row') c[k] = o[k]; return c; }
  function append(name, o) {
    var sh = sheet(name), m = load(name), row = sh.getLastRow() + 1;
    if (row > sh.getMaxRows()) {
      sh.insertRowsAfter(row - 1, 500);
      SHEETS_[name].forEach(function (c, i) {
        if (NUMERIC_COLS_.indexOf(c) < 0 && BOOL_COLS_.indexOf(c) < 0) sh.getRange(row, i + 1, 500, 1).setNumberFormat('@');
      });
    }
    sh.getRange(row, 1, 1, SHEETS_[name].length).setValues([toRow(name, o)]);
    var copy = clean(o); copy._row = row; m.list.push(copy);
    m.index[name === 'Users' ? String(o.email).toLowerCase() : o.id] = copy;
  }
  function overwrite(name, key, o) {
    var m = load(name), cur = m.index[key];
    if (!cur) return append(name, o);
    sheet(name).getRange(cur._row, 1, 1, SHEETS_[name].length).setValues([toRow(name, o)]);
    var copy = clean(o); copy._row = cur._row;
    m.list[m.list.indexOf(cur)] = copy; m.index[key] = copy;
  }

  return {
    getRows: function () { return load('Transactions').list.map(clean); },
    insertRow: function (r) { append('Transactions', r); },
    updateRow: function (r) { overwrite('Transactions', r.id, r); },
    getTargets: function () { return load('Targets').list.map(clean); },
    putTarget: function (t) { overwrite('Targets', t.id, t); },
    deleteTarget: function (id) {
      var m = load('Targets'), cur = m.index[id];
      if (!cur) return;
      sheet('Targets').deleteRow(cur._row);
      delete memo.Targets; // row numbers shifted; reload lazily
    },
    getUsers: function () { return load('Users').list.map(clean); },
    putUser: function (u) { overwrite('Users', String(u.email).toLowerCase(), u); },
    appendAudit: function (a) { append('AuditLog', a); },
    getAudit: function () { return load('AuditLog').list.map(clean); },
    withLock: function (fn) {
      var lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) throw new Error('BUSY: Another user is saving. Please try again in a few seconds.');
      try { memo = {}; var out = fn(); SpreadsheetApp.flush(); return out; } finally { lock.releaseLock(); }
    },
    now: function () { return new Date().toISOString(); },
    uuid: function () { return Utilities.getUuid(); }
  };
}
