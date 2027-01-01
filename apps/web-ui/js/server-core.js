/**
 * Shipping Business System - server core (v0.2.0)
 * Storage-agnostic request handlers used by:
 *   - the in-browser demo adapter (memory store)
 *   - Google Apps Script (Google Sheets store)
 * Python mirror: apps/professional/backend/app/service.py
 *
 * Every handler receives an authenticated `user` resolved by the host from a VERIFIED identity.
 * Store contract: getRows, insertRow, updateRow, getTargets, putTarget, deleteTarget, getUsers, putUser,
 *                 appendAudit, getAudit, withLock(fn), now(), uuid()
 */
var SBSCore = (function () {
  'use strict';
  var C = (typeof SBSCalc !== 'undefined') ? SBSCalc : require('./calculations.js');
  var R = (typeof SBSRbac !== 'undefined') ? SBSRbac : require('./rbac.js');

  var TX_FIELDS = ['transaction_number', 'invoice_group_id', 'number_of_shipment', 'year', 'month', 'sales_pic', 'vessel_name', 'vessel_size',
    'deadweight_df', 'ownership_company', 'ownership_name', 'route', 'pol', 'pod', 'freight_description', 'freight_rate', 'customer_company',
    'customer_name', 'fee', 'payment_fee_status', 'project_status', 'total_business', 'prorate', 'demurrage', 'demurrage_note', 'stay_pol',
    'stay_pod', 'total_stay', 'performance_shipment', 'issue', 'notes'];
  var NUMERIC = ['number_of_shipment', 'year', 'month', 'vessel_size', 'deadweight_df', 'freight_rate', 'fee', 'total_business', 'demurrage',
    'stay_pol', 'stay_pod', 'total_stay'];
  var UPPER = ['sales_pic', 'ownership_company', 'customer_company', 'payment_fee_status'];

  function fail(code, msg, details) { var e = new Error(code + ': ' + msg); e.code = code; e.details = details; throw e; }

  function clean(input) {
    var r = {};
    TX_FIELDS.forEach(function (f) {
      var v = input[f];
      if (NUMERIC.indexOf(f) >= 0) r[f] = (v === '' || v === undefined || v === null) ? null : (C.isNum(v) ? v : (['number_of_shipment', 'stay_pol', 'stay_pod', 'total_stay'].indexOf(f) >= 0 ? C.parseDecimal(v) : C.parseNumber(v)));
      else r[f] = C.normalizeText(v);
      if (UPPER.indexOf(f) >= 0 && r[f]) r[f] = C.normalizeKey(r[f]);
    });
    if (input.month && !C.isNum(r.month)) r.month = C.parseMonth(input.month);
    r.project_status = C.normalizeStatus(r.project_status);
    return r;
  }

  function stripInternal(r) {
    var o = {}; for (var k in r) if (k.charAt(0) !== '_') o[k] = r[k];
    return o;
  }

  function create(store) {
    function audit(user, action, entity, entityId, summary) {
      store.appendAudit({ id: store.uuid(), at: store.now(), actor: user.email, role: user.role, action: action, entity: entity,
        entity_id: entityId || '', summary: String(summary || '').slice(0, 1000) });
    }

    function requireUser(user) {
      if (!user || !user.active || !R.policy(user.role)) fail('FORBIDDEN', 'Your account is not registered or is inactive. Ask an administrator for access.');
    }

    function bootstrap(user) {
      requireUser(user);
      var p = R.publicPolicy(user.role);
      var out = {
        me: { email: user.email, name: user.name, role: user.role, sales_pic: user.sales_pic || '', policy: p },
        rows: R.scopeRows(user, store.getRows()),
        targets: R.scopeTargets(user, store.getTargets()),
        serverTime: store.now(), version: C.VERSION
      };
      if (p.manageUsers) out.users = store.getUsers();
      return out;
    }

    function saveTransaction(user, input) {
      requireUser(user);
      return store.withLock(function () {
        var rows = store.getRows();
        var existing = input.id ? rows.filter(function (r) { return r.id === input.id && !r.deleted; })[0] : null;
        if (input.id && !existing) fail('NOT_FOUND', 'Transaction not found');
        var visible = existing ? R.scopeRows(user, [existing]).length > 0 : true;
        if (!visible) fail('NOT_FOUND', 'Transaction not found');
        var version = input.version;
        // Fields left out of an update keep their stored values.
        var full = existing ? C.mergeRecord(existing, input, Object.keys(input).filter(function (k) { return TX_FIELDS.indexOf(k) >= 0; })) : input;
        var incoming = clean(full);
        incoming.version = version;
        incoming = R.authorizeWrite(user, existing, incoming);
        if (existing && Number(input.version) !== Number(existing.version)) {
          fail('CONFLICT', 'This transaction was changed by ' + existing.updated_by + ' at ' + existing.updated_at + '. Reload and try again.');
        }
        var derived = C.derive(incoming);
        var errors = C.validate(derived).filter(function (e) { return e.severity === 'error'; });
        if (errors.length) fail('VALIDATION', errors.map(function (e) { return e.field + ': ' + e.message; }).join('; '), errors);
        var dup = rows.filter(function (r) {
          return !r.deleted && r.id !== (existing && existing.id) && C.normalizeKey(r.transaction_number) === C.normalizeKey(derived.transaction_number) && r.year === derived.year;
        });
        if (dup.length) fail('VALIDATION', 'Transaction number ' + derived.transaction_number + ' already exists in ' + derived.year);
        var rec = stripInternal(derived);
        rec.updated_at = store.now(); rec.updated_by = user.email;
        if (existing) {
          rec.id = existing.id; rec.version = Number(existing.version) + 1; rec.created_at = existing.created_at; rec.created_by = existing.created_by;
          store.updateRow(rec);
          audit(user, 'UPDATE', 'transaction', rec.id, diffSummary(existing, rec));
        } else {
          rec.id = store.uuid(); rec.version = 1; rec.created_at = rec.updated_at; rec.created_by = user.email;
          store.insertRow(rec);
          audit(user, 'CREATE', 'transaction', rec.id, 'Created ' + rec.transaction_number);
        }
        return R.scopeRows(user, [rec])[0];
      });
    }

    function diffSummary(a, b) {
      var ch = [];
      TX_FIELDS.forEach(function (f) { if (String(a[f] === null || a[f] === undefined ? '' : a[f]) !== String(b[f] === null || b[f] === undefined ? '' : b[f])) ch.push(f + ': ' + a[f] + ' -> ' + b[f]); });
      return ch.join('; ') || 'No field changes';
    }

    function deleteTransaction(user, id, version) {
      requireUser(user);
      if (!R.policy(user.role).remove) fail('FORBIDDEN', 'You cannot delete transactions');
      return store.withLock(function () {
        var ex = store.getRows().filter(function (r) { return r.id === id && !r.deleted; })[0];
        if (!ex) fail('NOT_FOUND', 'Transaction not found');
        if (Number(version) !== Number(ex.version)) fail('CONFLICT', 'Transaction changed since you loaded it. Reload and try again.');
        var rec = {}; for (var k in ex) rec[k] = ex[k];
        rec.deleted = true; rec.version = Number(ex.version) + 1; rec.updated_at = store.now(); rec.updated_by = user.email;
        store.updateRow(rec);
        audit(user, 'DELETE', 'transaction', id, 'Soft-deleted ' + ex.transaction_number);
        return { ok: true };
      });
    }

    function saveTargets(user, list) {
      requireUser(user);
      if (!R.policy(user.role).editTargets) fail('FORBIDDEN', 'Only administrators can change targets');
      if (!list || !list.length) return { saved: 0 };
      if (list.length > 2000) fail('VALIDATION', 'Too many targets in one request (max 2000)');
      // Sheets has no transaction rollback. Validate the entire batch before any edits.
      var seen = Object.create(null);
      var changes = list.map(function (t) {
        var type = C.normalizeKey(t.target_type), entity = C.normalizeKey(t.entity), year = Number(t.year), month = Number(t.month);
        if (C.TARGET_TYPES.indexOf(type) < 0 || !entity) fail('VALIDATION', 'Invalid target type or entity');
        if (!Number.isInteger(year) || !Number.isInteger(month) || year < 2000 || year > 2100 || month < 1 || month > 12)
          fail('VALIDATION', 'Invalid target period for ' + entity);
        var key = JSON.stringify([type, entity, year, month]);
        if (seen[key]) fail('VALIDATION', 'Duplicate target for ' + entity + ' ' + year + '-' + month);
        seen[key] = true;
        var clear = t.target_amount === null || t.target_amount === '';
        var amount = clear ? null : C.parseNumber(t.target_amount);
        if (!clear && !(amount > 0)) fail('VALIDATION', 'Target for ' + entity + ' ' + year + '-' + month + ' must be greater than zero');
        return {type: type, entity: entity, year: year, month: month, amount: amount};
      });
      return store.withLock(function () {
        var existing = store.getTargets(), saved = 0, removed = 0;
        changes.forEach(function (t) {
          var type = t.type, entity = t.entity, year = t.year, month = t.month, amount = t.amount;
          var cur = existing.filter(function (x) { return x.target_type === type && C.normalizeKey(x.entity) === entity && x.year === year && x.month === month; })[0];
          if (amount === null) { if (cur) { store.deleteTarget(cur.id); removed++; } return; }
          var rec = { id: cur ? cur.id : store.uuid(), target_type: type, entity: entity, year: year, month: month, target_amount: amount,
            updated_at: store.now(), updated_by: user.email };
          store.putTarget(rec); saved++;
        });
        audit(user, 'TARGETS', 'target', '', 'Saved ' + saved + ', removed ' + removed + ' target cells');
        return { saved: saved, removed: removed, targets: R.scopeTargets(user, store.getTargets()) };
      });
    }

    /**
     * Import a 2D table (header row first). mode: 'skip' (keep existing) | 'update' (overwrite matching number+year).
     * commit=false returns a preview only. Server always re-maps and re-validates; client mapping is never trusted.
     */
    function importTable(user, table, defaultYear, mode, commit) {
      requireUser(user);
      if (!R.policy(user.role).importData) fail('FORBIDDEN', 'You cannot import data');
      if (!table || table.length < 2) fail('VALIDATION', 'The file has no data rows');
      if (table.length > 5001) fail('VALIDATION', 'Import limited to 5000 rows per file');
      var mapped = C.mapImportRows(table, defaultYear);
      if (mapped.mapping.indexOf('transaction_number') < 0) fail('VALIDATION', 'Missing transaction number column. Check the header row.');
      var unmapped = mapped.mapping.filter(function (m) { return !m; }).length;
      // Re-read the matching rows inside the write lock, including their versions.
      return commit ? store.withLock(applyImport) : applyImport();

      function applyImport() {
        var existing = store.getRows().filter(function (r) { return !r.deleted; });
        var seen = {}, plan = [];
        mapped.rows.forEach(function (r) {
          var key = C.normalizeKey(r.transaction_number) + '|' + r.year;
          // An update is judged on the merged record below, not on the file's partial row.
          var isUpdate = mode === 'update' && existing.some(function (x) { return C.normalizeKey(x.transaction_number) + '|' + x.year === key; });
          var errors = isUpdate ? [] : (r._errors || []).filter(function (e) { return e.severity === 'error'; });
          var warnings = (r._errors || []).filter(function (e) { return e.severity !== 'error'; });
          var action;
          if (seen[key]) { action = 'reject'; errors.push({ field: 'transaction_number', message: 'Duplicate within file' }); }
          seen[key] = true;
          var match = existing.filter(function (x) { return C.normalizeKey(x.transaction_number) + '|' + x.year === key; })[0];
          if (!action) action = errors.length ? 'reject' : match ? (mode === 'update' ? 'update' : 'skip') : 'insert';
          var record = stripInternal(r), changes = [];
          if (action === 'insert' || action === 'update') {
            // Validate what will be stored: merged with the existing row and limited by the user's role.
            if (action === 'update') record = C.mergeRecord(match, r, mapped.mapping);
            record = C.derive(R.authorizeWrite(user, action === 'update' ? match : null, record));
            if (action === 'update') {
              changes = TX_FIELDS.filter(function (f) {
                var a = match[f], b = record[f];
                return String(a === null || a === undefined ? '' : a) !== String(b === null || b === undefined ? '' : b);
              });
              // An identical row is left alone, so its version and audit trail stay as they are.
              if (!changes.length && !(r._malformed || []).length) action = 'skip';
            }
            var found = C.validateImport(record, r._malformed);
            warnings = found.filter(function (e) { return e.severity !== 'error'; });
            errors = action === 'skip' ? [] : found.filter(function (e) { return e.severity === 'error'; });
            if (errors.length) action = 'reject';
          }
          plan.push({ row: r, record: record, changes: changes, match: match, action: action, errors: errors, warnings: warnings });
        });
        var summary = { insert: 0, update: 0, skip: 0, reject: 0, skippedNonData: mapped.rejected.length, unmappedColumns: unmapped };
        plan.forEach(function (p) { summary[p.action]++; });
        var preview = plan.map(function (p) {
          var o = stripInternal(R.scopeRows(user, [p.record])[0] || p.record); o.source_row = p.row.source_row; o._changes = p.changes; o._action = p.action; o._errors = p.errors; o._warnings = p.warnings; o._flags = p.row._flags; return o;
        });
        if (!commit) return { summary: summary, preview: preview, nonData: mapped.rejected };
        var now = store.now(), done = { insert: 0, update: 0 };
        plan.forEach(function (p) {
          if (p.action !== 'insert' && p.action !== 'update') return;
          var rec = stripInternal(p.record);
          delete rec.source_no; delete rec.source_row;
          rec.updated_at = now; rec.updated_by = user.email;
          if (p.action === 'update') {
            rec.id = p.match.id; rec.version = Number(p.match.version) + 1; rec.created_at = p.match.created_at; rec.created_by = p.match.created_by;
            store.updateRow(rec); done.update++;
          } else {
            rec.id = store.uuid(); rec.version = 1; rec.created_at = now; rec.created_by = user.email;
            store.insertRow(rec); done.insert++;
          }
        });
        audit(user, 'IMPORT', 'transaction', '', 'Imported: ' + done.insert + ' inserted, ' + done.update + ' updated, ' + summary.reject + ' rejected, ' + summary.skip + ' skipped');
        return { summary: summary, committed: done };
      }
    }

    function listUsers(user) {
      requireUser(user);
      if (!R.policy(user.role).manageUsers) fail('FORBIDDEN', 'Only administrators can manage users');
      return store.getUsers();
    }

    function saveUser(user, u) {
      requireUser(user);
      if (!R.policy(user.role).manageUsers) fail('FORBIDDEN', 'Only administrators can manage users');
      var email = String(u.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('VALIDATION', 'Valid email is required');
      if (!R.policy(u.role)) fail('VALIDATION', 'Invalid role');
      if (u.role === 'SALES' && !C.normalizeText(u.sales_pic)) fail('VALIDATION', 'Sales users must be linked to a Sales PIC');
      if (email === String(user.email).toLowerCase() && (u.role !== 'ADMIN' || u.active === false)) fail('VALIDATION', 'You cannot remove your own admin access');
      return store.withLock(function () {
        var rec = { email: email, name: C.normalizeText(u.name) || email, role: u.role, sales_pic: u.role === 'SALES' ? C.normalizeKey(u.sales_pic) : '',
          active: u.active !== false, updated_at: store.now(), updated_by: user.email };
        store.putUser(rec);
        audit(user, 'USER', 'user', email, 'Role ' + rec.role + (rec.active ? '' : ' (inactive)'));
        return store.getUsers();
      });
    }

    function listAudit(user, limit) {
      requireUser(user);
      if (!R.policy(user.role).manageUsers) fail('FORBIDDEN', 'Only administrators can view the audit log');
      var a = store.getAudit();
      return a.slice(Math.max(0, a.length - (limit || 300))).reverse();
    }

    /** Single entry point used by hosts. */
    function dispatch(user, action, payload) {
      payload = payload || {};
      switch (action) {
        case 'bootstrap': return bootstrap(user);
        case 'saveTransaction': return saveTransaction(user, payload.transaction || {});
        case 'deleteTransaction': return deleteTransaction(user, payload.id, payload.version);
        case 'saveTargets': return saveTargets(user, payload.targets || []);
        case 'importTable': return importTable(user, payload.table, payload.year, payload.mode, !!payload.commit);
        case 'listUsers': return listUsers(user);
        case 'saveUser': return saveUser(user, payload.user || {});
        case 'listAudit': return listAudit(user, payload.limit);
        default: fail('BAD_REQUEST', 'Unknown action');
      }
    }

    return { dispatch: dispatch, bootstrap: bootstrap, saveTransaction: saveTransaction, deleteTransaction: deleteTransaction,
      saveTargets: saveTargets, importTable: importTable, listUsers: listUsers, saveUser: saveUser, listAudit: listAudit };
  }

  return { create: create, TX_FIELDS: TX_FIELDS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SBSCore;
