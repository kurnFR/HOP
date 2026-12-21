/**
 * Shipping Business System - role policies (v0.2.0)
 * Shared by the demo adapter and the Google Apps Script server.
 * Python mirror: apps/professional/backend/app/rbac.py (keep identical).
 * The browser only uses these for UX; every backend re-enforces them.
 */
var SBSRbac = (function () {
  'use strict';
  var ALL_PAGES = ['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial', 'transactions', 'targets', 'import', 'quality', 'admin'];
  var OPERATIONAL_FIELDS = ['vessel_name', 'vessel_size', 'deadweight_df', 'route', 'pol', 'pod', 'project_status', 'prorate', 'demurrage',
    'demurrage_note', 'stay_pol', 'stay_pod', 'total_stay', 'performance_shipment', 'issue', 'notes', 'ownership_name', 'customer_name'];

  var POLICIES = {
    ADMIN: { label: 'Admin', pages: ALL_PAGES, scope: 'ALL', create: true, edit: 'ALL', remove: true, importData: true,
      editTargets: true, targetTypes: ['SALES', 'OWNERSHIP', 'CUSTOMER'], manageUsers: true, exportData: true, seeFee: true },
    MANAGEMENT: { label: 'Management', pages: ['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial', 'transactions', 'targets', 'quality'],
      scope: 'ALL', create: false, edit: 'NONE', remove: false, importData: false, editTargets: false,
      targetTypes: ['SALES', 'OWNERSHIP', 'CUSTOMER'], manageUsers: false, exportData: true, seeFee: true },
    SALES: { label: 'Sales', pages: ['sales', 'time', 'operations', 'transactions', 'targets'], scope: 'OWN', create: true, edit: 'OWN_NO_PIC',
      remove: false, importData: false, editTargets: false, targetTypes: ['SALES'], manageUsers: false, exportData: true, seeFee: true },
    OPERATIONS: { label: 'Operations', pages: ['time', 'ownership', 'customer', 'operations', 'transactions', 'targets', 'import', 'quality'],
      scope: 'ALL', create: true, edit: 'OPERATIONAL', remove: false, importData: true, editTargets: false,
      targetTypes: ['OWNERSHIP', 'CUSTOMER'], manageUsers: false, exportData: true, seeFee: false }
  };

  function policy(role) { return POLICIES[role] || null; }

  /** Rows visible to a user (server-side scoping + field masking). */
  function scopeRows(user, rows) {
    var p = policy(user.role);
    if (!p) return [];
    return rows.filter(function (r) {
      return !r.deleted && (p.scope === 'ALL' || String(r.sales_pic || '').toUpperCase() === String(user.sales_pic || '').toUpperCase());
    }).map(function (r) {
      if (p.seeFee) return r;
      var c = {}; for (var k in r) c[k] = r[k];
      c.fee = null; c.payment_fee_status = null;
      return c;
    });
  }

  function scopeTargets(user, targets) {
    var p = policy(user.role);
    if (!p) return [];
    return targets.filter(function (t) {
      if (p.targetTypes.indexOf(t.target_type) < 0) return false;
      if (p.scope === 'OWN' && t.target_type === 'SALES') return String(t.entity).toUpperCase() === String(user.sales_pic || '').toUpperCase();
      return true;
    });
  }

  /** Throws if user may not write this change. existing = stored row or null (create). Returns sanitized patch. */
  function authorizeWrite(user, existing, incoming) {
    var p = policy(user.role);
    if (!p) throw new Error('FORBIDDEN: unknown role');
    if (!existing && !p.create) throw new Error('FORBIDDEN: cannot create transactions');
    if (existing && p.edit === 'NONE') throw new Error('FORBIDDEN: read-only role');
    var own = String(user.sales_pic || '').toUpperCase();
    if (p.scope === 'OWN') {
      if (existing && String(existing.sales_pic).toUpperCase() !== own) throw new Error('FORBIDDEN: not your transaction');
      incoming.sales_pic = own; // sales users cannot reassign PIC
    }
    if (existing && p.edit === 'OPERATIONAL') {
      var patched = {}; for (var k in existing) patched[k] = existing[k];
      OPERATIONAL_FIELDS.forEach(function (f) { if (f in incoming) patched[f] = incoming[f]; });
      patched.version = incoming.version;
      return patched;
    }
    if (!p.seeFee && existing) { incoming.fee = existing.fee; incoming.payment_fee_status = existing.payment_fee_status; }
    if (!p.seeFee && !existing) { incoming.fee = null; incoming.payment_fee_status = ''; }
    return incoming;
  }

  function publicPolicy(role) {
    var p = policy(role); if (!p) return null;
    var o = {}; for (var k in p) o[k] = p[k];
    o.operationalFields = OPERATIONAL_FIELDS;
    return o;
  }

  return { POLICIES: POLICIES, ALL_PAGES: ALL_PAGES, OPERATIONAL_FIELDS: OPERATIONAL_FIELDS, policy: policy,
    publicPolicy: publicPolicy, scopeRows: scopeRows, scopeTargets: scopeTargets, authorizeWrite: authorizeWrite };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SBSRbac;
