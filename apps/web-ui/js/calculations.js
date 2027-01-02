/**
 * Shipping Business System - canonical calculation engine (v0.3.1)
 *
 * Single source of truth for business rules, shared by:
 *   - apps/web-ui (browser dashboards, both editions)
 *   - apps/google (Apps Script server: import validation, summaries)
 *   - tests (Node, against shared/fixtures/expected_results.json)
 * The Python port lives in apps/professional/backend/app/calculations.py and
 * must pass the same golden fixtures.
 *
 * Rules (see docs/shared/BUSINESS_RULES.md):
 *  - Only DONE rows count toward target realization.
 *  - SALES realization = SUM(fee); OWNERSHIP/CUSTOMER realization = SUM(total_business).
 *  - Invoice equivalents = SUM(number_of_shipment); amounts are never re-weighted.
 *  - Missing/non-positive target => achievement null ("Not Set").
 *  - Multi-month achievement = SUM(covered realization) / SUM(targets), never an average of %.
 *  - Covered realization = realization only for entity-months that HAVE a target (no inflation from untargeted cells).
 */
var SBSCalc = (function () {
  'use strict';

  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var MONTH_ALIASES = {
    JANUARI: 1, JANUARY: 1, JAN: 1, FEBRUARI: 2, FEBRUARY: 2, FEB: 2, PEB: 2,
    MARET: 3, MARCH: 3, MAR: 3, APRIL: 4, APR: 4, MEI: 5, MAY: 5,
    JUNI: 6, JUNE: 6, JUN: 6, JULI: 7, JULY: 7, JUL: 7,
    AGUSTUS: 8, AUGUST: 8, AGU: 8, AGS: 8, AUG: 8, SEPTEMBER: 9, SEP: 9, SEPT: 9,
    OKTOBER: 10, OCTOBER: 10, OKT: 10, OCT: 10, NOVEMBER: 11, NOV: 11, NOP: 11,
    DESEMBER: 12, DECEMBER: 12, DES: 12, DEC: 12
  };

  var TARGET_TYPES = ['SALES', 'OWNERSHIP', 'CUSTOMER'];
  var ENTITY_FIELD = { SALES: 'sales_pic', OWNERSHIP: 'ownership_company', CUSTOMER: 'customer_company' };
  var REALIZATION_FIELD = { SALES: 'fee', OWNERSHIP: 'total_business', CUSTOMER: 'total_business' };
  var STATUSES = ['DONE', 'ON GOING', 'PENDING', 'CANCEL', 'POTENSI BAD DEBT'];
  var STATUS_ALIASES = {
    'DONE': 'DONE', 'SELESAI': 'DONE', 'COMPLETED': 'DONE', 'COMPLETE': 'DONE',
    'ON GOING': 'ON GOING', 'ONGOING': 'ON GOING', 'ON-GOING': 'ON GOING', 'PROGRESS': 'ON GOING',
    'PENDING': 'PENDING', 'CANCEL': 'CANCEL', 'CANCELLED': 'CANCEL', 'CANCELED': 'CANCEL', 'BATAL': 'CANCEL',
    'POTENSI BAD DEBT': 'POTENSI BAD DEBT', 'BAD DEBT': 'POTENSI BAD DEBT'
  };

  /** Achievement bands (configurable in Settings): < near => behind. */
  var BANDS = { near: 80, achieved: 100 };

  /** Performance classification from TOTAL STAY, per workbook note. Open decision: data also uses "AVERAGE". */
  var PERFORMANCE_RULES = [
    { max: 8, label: 'VERY GOOD' },
    { max: 9, label: 'GOOD' },
    { max: 10, label: 'AVERAGE HIGHEST' }
  ];
  var PERFORMANCE_ELSE = 'UNDER PERFORMANCE';
  var PERFORMANCE_ORDER = ['VERY GOOD', 'GOOD', 'AVERAGE HIGHEST', 'AVERAGE', 'UNDER PERFORMANCE'];

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v) { return isNum(v) ? v : 0; }

  function round2(v) { return Math.round((v + Number.EPSILON) * 100) / 100; }

  /** Parse numbers from Excel/CSV text: "7,500,000", "7.500.000", "45000", "Rp 1.2". Returns null if not numeric. */
  /** Money and size fields: a single dot before exactly three digits is a thousands separator (750.000 = 750000). */
  function parseNumber(v) {
    if (typeof v === 'string') {
      var t = v.trim().replace(/^rp\.?\s*/i, '').replace(/\s/g, '');
      if (/^-?[1-9]\d{0,2}\.\d{3}$/.test(t)) return Number(t.replace('.', ''));
    }
    return parseDecimal(v);
  }

  /** Shipment counts and stay days: a single dot stays a decimal point. */
  function parseDecimal(v) {
    if (v === null || v === undefined || v === '') return null;
    if (isNum(v)) return v;
    var s = String(v).trim().replace(/^rp\.?\s*/i, '').replace(/\s/g, '');
    if (!s || !/^-?[\d.,]+$/.test(s)) return null;
    var dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
    if (dots > 1 && commas <= 1) s = s.replace(/\./g, '').replace(',', '.');
    else if (commas > 1 && dots <= 1) s = s.replace(/,/g, '');
    else if (dots === 1 && commas === 1) s = s.indexOf('.') < s.indexOf(',') ? s.replace('.', '').replace(',', '.') : s.replace(',', '');
    else if (commas === 1 && dots === 0) s = /^-?[1-9]\d{0,2},\d{3}$/.test(s) ? s.replace(',', '') : s.replace(',', '.');
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function parseMonth(v) {
    if (v === null || v === undefined || v === '') return null;
    if (isNum(v)) return Number.isInteger(v) && v >= 1 && v <= 12 ? v : null;
    var s = String(v).trim().toUpperCase();
    if (/^\d{1,2}$/.test(s)) { var n = Number(s); return n >= 1 && n <= 12 ? n : null; }
    return MONTH_ALIASES[s] || null;
  }

  function normalizeText(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/\s+/g, ' ').trim();
  }
  function normalizeKey(v) { return normalizeText(v).toUpperCase(); }

  function normalizeStatus(v) {
    var s = normalizeKey(v);
    return STATUS_ALIASES[s] || s;
  }

  function isDone(r) { return normalizeStatus(r.project_status) === 'DONE'; }

  function classifyPerformance(totalStay) {
    if (!isNum(totalStay)) return null;
    for (var i = 0; i < PERFORMANCE_RULES.length; i++) {
      if (totalStay <= PERFORMANCE_RULES[i].max) return PERFORMANCE_RULES[i].label;
    }
    return PERFORMANCE_ELSE;
  }

  /** Apply derived fields to a transaction. Imported totals are preserved; gaps are computed and flagged. */
  function derive(r) {
    var out = {};
    for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) out[k] = r[k];
    out.project_status = normalizeStatus(out.project_status);
    var flags = [];
    // Cancelled deals carry no business value, so TOTAL BUSINESS is never auto-computed for them.
    if (!isNum(out.total_business) && out.project_status !== 'CANCEL' && isNum(out.freight_rate) && isNum(out.deadweight_df)) {
      out.total_business = round2(out.freight_rate * out.deadweight_df);
      flags.push('TOTAL_BUSINESS_COMPUTED');
    }
    if (isNum(out.stay_pol) || isNum(out.stay_pod)) {
      var ts = num(out.stay_pol) + num(out.stay_pod);
      if (!isNum(out.total_stay)) { out.total_stay = ts; flags.push('TOTAL_STAY_COMPUTED'); }
      else if (Math.abs(out.total_stay - ts) > 1e-9) flags.push('TOTAL_STAY_MISMATCH');
    }
    var expected = classifyPerformance(out.total_stay);
    if (!out.performance_shipment && expected) { out.performance_shipment = expected; flags.push('PERFORMANCE_COMPUTED'); }
    else if (expected && normalizeKey(out.performance_shipment) !== expected) flags.push('PERFORMANCE_RULE_MISMATCH');
    out._flags = flags;
    return out;
  }

  /**
   * Apply only the fields listed in `present` on top of a stored record. Everything else is kept.
   * Stay totals and performance that were derived from the old stays are cleared so derive() recomputes them.
   */
  function mergeRecord(existing, changes, present) {
    var out = {}, has = {}, k;
    for (k in existing) if (k.charAt(0) !== '_') out[k] = existing[k];
    present.forEach(function (f) { if (f && f !== 'source_no') { has[f] = true; out[f] = changes[f]; } });
    if (has.demurrage && (changes.demurrage_note || !has.demurrage_note)) out.demurrage_note = changes.demurrage_note || '';
    if ((has.stay_pol || has.stay_pod) && !has.total_stay && existing.total_stay === num(existing.stay_pol) + num(existing.stay_pod)) {
      out.total_stay = null;
      if (!has.performance_shipment && existing.performance_shipment === classifyPerformance(existing.total_stay)) out.performance_shipment = '';
    }
    return out;
  }

  /** Validate the record that will actually be stored, keeping the file's unreadable-number errors. */
  function validateImport(record, malformed) {
    var e = validate(record);
    (malformed || []).forEach(function (f) {
      if (!e.some(function (x) { return x.field === f && x.severity === 'error'; })) e.push({ field: f, message: 'Must be numeric', severity: 'error' });
    });
    return e;
  }

  /**
   * Existing values matching what the user typed: exact, then start of text, then start of a word
   * ("AB" finds "PT ABC"), then anywhere. The more often a value is used, the higher it ranks.
   */
  function suggest(values, typed, limit) {
    var q = normalizeKey(typed);
    if (!q) return [];
    var found = Object.create(null);
    (values || []).forEach(function (raw) {
      var text = normalizeText(raw), key = text.toUpperCase();
      if (!text) return;
      if (found[key]) { found[key].count++; return; }
      var at = key.indexOf(q), rank = -1;
      if (key === q) rank = 0;
      else if (at === 0) rank = 1;
      else if (at > 0) rank = (' ' + key.replace(/[^A-Z0-9]+/g, ' ')).indexOf(' ' + q) >= 0 ? 2 : (q.length > 1 ? 3 : -1);
      if (rank >= 0) found[key] = { text: text, rank: rank, count: 1 };
    });
    return Object.keys(found).map(function (k) { return found[k]; })
      .sort(function (a, b) { return a.rank - b.rank || b.count - a.count || a.text.localeCompare(b.text); })
      .slice(0, limit || 8).map(function (x) { return x.text; });
  }

  /** Validation for create/update/import. Returns list of {field, message, severity}. */
  function validate(r) {
    var e = [];
    function err(f, m) { e.push({ field: f, message: m, severity: 'error' }); }
    function warn(f, m) { e.push({ field: f, message: m, severity: 'warning' }); }
    if (!normalizeText(r.transaction_number)) err('transaction_number', 'Transaction number is required');
    if (!Number.isInteger(r.year) || r.year < 2000 || r.year > 2100) err('year', 'Valid year is required');
    if (!Number.isInteger(r.month) || r.month < 1 || r.month > 12) err('month', 'Month must be 1-12');
    if (!normalizeText(r.sales_pic)) err('sales_pic', 'Sales PIC is required');
    if (!normalizeText(r.project_status)) err('project_status', 'Project status is required');
    else if (STATUSES.indexOf(normalizeStatus(r.project_status)) < 0) warn('project_status', 'Unrecognised status: ' + r.project_status);
    if (!isNum(r.number_of_shipment) || r.number_of_shipment <= 0 || r.number_of_shipment > 1) err('number_of_shipment', 'Number of shipment must be > 0 and <= 1');
    ['fee', 'total_business', 'freight_rate', 'deadweight_df', 'demurrage', 'stay_pol', 'stay_pod'].forEach(function (f) {
      if (r[f] !== null && r[f] !== undefined && r[f] !== '' && !isNum(r[f])) err(f, 'Must be numeric');
      if (isNum(r[f]) && r[f] < 0) err(f, 'Cannot be negative');
    });
    if (normalizeStatus(r.project_status) === 'DONE') {
      if (!isNum(r.fee)) err('fee', 'DONE transactions require a FEE');
      if (!isNum(r.total_business)) warn('total_business', 'DONE transaction has no TOTAL BUSINESS');
      if (!normalizeText(r.ownership_company)) warn('ownership_company', 'Ownership company is missing');
      if (!normalizeText(r.customer_company)) warn('customer_company', 'Customer company is missing');
    }
    return e;
  }

  /* ---------- time windows (a window = sorted array of yyyymm integers; may cross years) ---------- */
  function ym(y, m) { return Number(y) * 100 + Number(m); }
  function ymYear(k) { return Math.floor(k / 100); }
  function ymMonth(k) { return k % 100; }
  function addMonths(k, n) { var t = ymYear(k) * 12 + ymMonth(k) - 1 + n; return ym(Math.floor(t / 12), (t % 12 + 12) % 12 + 1); }
  function toSet(win) { var o = {}; for (var i = 0; i < win.length; i++) o[win[i]] = true; return o; }
  function windowOf(opts) {
    if (opts.window) return opts.window;
    var y = Number(opts.year);
    return monthsInRange(opts.monthFrom, opts.monthTo).map(function (m) { return ym(y, m); });
  }

  var PRESETS = ['MONTH', 'QTD', 'YTD', 'R3M', 'R6M', 'R12M', 'YEAR', 'CUSTOM'];
  /** Comparison shift (months) for "previous period" per preset. "Same period last year" always shifts 12. */
  var PREV_SHIFT = { MONTH: 1, QTD: 3, YTD: 12, R3M: 3, R6M: 6, R12M: 12, YEAR: 12 };

  /** Window for a preset anchored at year/month ("as of"). Data is monthly, so MTD = the as-of month. */
  function timeWindow(preset, year, month, monthFrom) {
    year = Number(year); month = Number(month);
    var end = ym(year, month), len;
    switch (preset) {
      case 'MONTH': len = 1; break;
      case 'QTD': len = ((month - 1) % 3) + 1; break;
      case 'YTD': len = month; break;
      case 'R3M': len = 3; break;
      case 'R6M': len = 6; break;
      case 'R12M': len = 12; break;
      case 'YEAR': end = ym(year, 12); len = 12; break;
      default: len = month - Math.min(Number(monthFrom) || 1, month) + 1;
    }
    var out = [];
    for (var i = len - 1; i >= 0; i--) out.push(addMonths(end, -i));
    return out;
  }
  /** mode: 'prev' (previous comparable period) | 'yoy' (same period last year) | 'none' */
  function compareWindow(preset, win, mode) {
    if (!win || !win.length || !mode || mode === 'none') return null;
    var n = mode === 'yoy' ? 12 : (PREV_SHIFT[preset] || win.length);
    return win.map(function (k) { return addMonths(k, -n); });
  }
  function windowLabel(win) {
    if (!win || !win.length) return '';
    var a = win[0], b = win[win.length - 1], ma = MONTHS[ymMonth(a) - 1], mb = MONTHS[ymMonth(b) - 1];
    if (a === b) return ma + ' ' + ymYear(a);
    if (ymYear(a) === ymYear(b)) return ma + '–' + mb + ' ' + ymYear(b);
    return ma + ' ' + ymYear(a) + '–' + mb + ' ' + ymYear(b);
  }
  /** % growth; null when the base is missing or zero (cannot express growth from nothing). */
  function growth(cur, prev) {
    if (!isNum(cur) || !isNum(prev) || prev === 0) return null;
    return round2((cur - prev) / Math.abs(prev) * 100);
  }

  /** Filter rows. f: {window | year, monthFrom, monthTo, sales, ownership, customer, status, route, search} */
  function filterRows(rows, f) {
    f = f || {};
    var q = f.search ? normalizeKey(f.search) : '';
    var wset = f.window ? toSet(f.window) : null;
    return rows.filter(function (r) {
      if (r.deleted) return false;
      if (wset) { if (!wset[ym(r.year, r.month)]) return false; }
      else {
        if (f.year && r.year !== Number(f.year)) return false;
        if (f.monthFrom && r.month < Number(f.monthFrom)) return false;
        if (f.monthTo && r.month > Number(f.monthTo)) return false;
      }
      if (f.sales && normalizeKey(r.sales_pic) !== normalizeKey(f.sales)) return false;
      if (f.ownership && normalizeKey(r.ownership_company) !== normalizeKey(f.ownership)) return false;
      if (f.customer && normalizeKey(r.customer_company) !== normalizeKey(f.customer)) return false;
      if (f.status && normalizeStatus(r.project_status) !== f.status) return false;
      if (f.route && normalizeKey(r.route) !== normalizeKey(f.route)) return false;
      if (q) {
        var hay = [r.transaction_number, r.vessel_name, r.sales_pic, r.ownership_company, r.customer_company, r.route, r.pol, r.pod, r.issue, r.notes].join(' ').toUpperCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  /** Achievement filters ignore the status filter: achievement is always DONE-only. */
  function achievementScope(f) {
    var g = {};
    for (var k in f) if (k !== 'status') g[k] = f[k];
    return g;
  }

  function sum(rows, field) {
    var t = 0;
    for (var i = 0; i < rows.length; i++) if (isNum(rows[i][field])) t += rows[i][field];
    return round2(t);
  }
  function invoiceEquivalents(rows) { return round2(sum(rows, 'number_of_shipment')); }
  function doneRows(rows) { return rows.filter(isDone); }

  function achievement(realization, target) {
    if (!isNum(target) || target <= 0) return null;
    return round2((num(realization) / target) * 100);
  }

  function band(pct) {
    if (pct === null || pct === undefined) return 'notset';
    if (pct >= BANDS.achieved) return 'achieved';
    if (pct >= BANDS.near) return 'near';
    return 'behind';
  }

  function effectiveFeeRate(rows) {
    var b = sum(rows, 'total_business');
    return b > 0 ? round2((sum(rows, 'fee') / b) * 100) : null;
  }

  function monthsInRange(from, to) {
    var a = [], s = from || 1, e = to || 12;
    for (var m = s; m <= e; m++) a.push(m);
    return a;
  }

  /** Sum targets for type/entity (null = all entities) across year+months. Returns null if no target rows exist. */
  function targetSum(targets, type, entity, year, months) {
    var t = 0, found = false, key = entity ? normalizeKey(entity) : null;
    for (var i = 0; i < targets.length; i++) {
      var x = targets[i];
      if (x.target_type !== type || x.year !== Number(year) || months.indexOf(x.month) < 0) continue;
      if (key && normalizeKey(x.entity) !== key) continue;
      if (isNum(x.target_amount) && x.target_amount > 0) { t += x.target_amount; found = true; }
    }
    return found ? round2(t) : null;
  }

  function groupBy(rows, field) {
    var g = {};
    rows.forEach(function (r) {
      var k = normalizeText(r[field]) || '(Not set)';
      (g[k] = g[k] || []).push(r);
    });
    return g;
  }

  /** Lookup of (entity|month) cells that have a positive target for type/year (kept for compatibility). */
  function targetCells(targets, type, year) {
    var cells = {};
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      if (t.target_type === type && t.year === Number(year) && isNum(t.target_amount) && t.target_amount > 0) cells[normalizeKey(t.entity) + '|' + t.month] = true;
    }
    return cells;
  }

  /**
   * Realization vs target over a window. Achievement uses ONLY covered realization
   * (entity-months that have a target) so untargeted cells never inflate %.
   */
  function buildResult(done, targets, type, win, entity) {
    var wset = toSet(win), field = ENTITY_FIELD[type], real = REALIZATION_FIELD[type], key = entity ? normalizeKey(entity) : null;
    var cells = {}, target = 0, found = false;
    targets.forEach(function (t) {
      if (t.target_type !== type || !(isNum(t.target_amount) && t.target_amount > 0)) return;
      var k = ym(t.year, t.month);
      if (!wset[k]) return;
      cells[normalizeKey(t.entity) + '|' + k] = true;
      if (!key || normalizeKey(t.entity) === key) { target += t.target_amount; found = true; }
    });
    var covered = 0, total = 0;
    done.forEach(function (r) {
      var v = num(r[real]); total += v;
      if (cells[normalizeKey(r[field]) + '|' + ym(r.year, r.month)]) covered += v;
    });
    covered = round2(covered); total = round2(total);
    var tgt = found ? round2(target) : null, pct = achievement(covered, tgt);
    return { realization: total, coveredRealization: covered, uncoveredRealization: round2(total - covered), target: tgt, achievement: pct,
      band: band(pct), remaining: tgt === null ? null : round2(Math.max(tgt - covered, 0)) };
  }
  function coveredRealization(doneRowsList, type, cells) {
    var field = ENTITY_FIELD[type], real = REALIZATION_FIELD[type], covered = 0, total = 0;
    doneRowsList.forEach(function (r) { var v = num(r[real]); total += v; if (cells[normalizeKey(r[field]) + '|' + r.month]) covered += v; });
    return { covered: round2(covered), total: round2(total), uncovered: round2(total - covered) };
  }

  /**
   * Performance table for a target type. opts: {window} or {year, monthFrom, monthTo}.
   * Rows should already be filtered by non-period filters.
   */
  function performance(rows, targets, type, opts) {
    var win = windowOf(opts), wset = toSet(win), field = ENTITY_FIELD[type];
    var period = rows.filter(function (r) { return !r.deleted && wset[ym(r.year, r.month)]; });
    var done = doneRows(period), names = {};
    period.forEach(function (r) { var k = normalizeKey(r[field]) || '(NOT SET)'; if (!names[k]) names[k] = normalizeText(r[field]) || '(Not set)'; });
    targets.forEach(function (t) {
      if (t.target_type === type && wset[ym(t.year, t.month)] && !names[normalizeKey(t.entity)]) names[normalizeKey(t.entity)] = t.entity;
    });
    var out = Object.keys(names).map(function (key) {
      var match = function (r) { return (normalizeKey(r[field]) || '(NOT SET)') === key; };
      var dr = done.filter(match), ar = period.filter(match);
      var res = buildResult(dr, targets, type, win, names[key]);
      res.entity = names[key]; res.doneCount = dr.length; res.transactions = ar.length; res.invoiceEq = invoiceEquivalents(dr);
      res.fee = sum(dr, 'fee'); res.business = sum(dr, 'total_business');
      return res;
    });
    out.sort(function (a, b) { return b.realization - a.realization || String(a.entity).localeCompare(String(b.entity)); });
    out.forEach(function (x, i) { x.rank = i + 1; });
    return out;
  }

  /** Totals for a type across all (or one) entity in a window: covered-sum / target-sum achievement. */
  function performanceTotal(rows, targets, type, opts, entity) {
    var win = windowOf(opts), wset = toSet(win), field = ENTITY_FIELD[type];
    var done = doneRows(rows.filter(function (r) {
      return !r.deleted && wset[ym(r.year, r.month)] && (!entity || normalizeKey(r[field]) === normalizeKey(entity));
    }));
    var res = buildResult(done, targets, type, win, entity);
    res.doneCount = done.length;
    return res;
  }

  /** 12-month series for a type (optionally one entity). */
  function monthly(rows, targets, type, year, entity) {
    var field = ENTITY_FIELD[type];
    return MONTHS.map(function (label, i) {
      var m = i + 1;
      var r = rows.filter(function (x) { return !x.deleted && x.year === Number(year) && x.month === m && (!entity || normalizeKey(x[field]) === normalizeKey(entity)); });
      var d = doneRows(r), res = buildResult(d, targets, type, [ym(year, m)], entity);
      res.month = m; res.label = label; res.fee = sum(d, 'fee'); res.business = sum(d, 'total_business');
      res.allBusiness = sum(r, 'total_business'); res.allFee = sum(r, 'fee'); res.transactions = r.length; res.doneCount = d.length;
      res.invoiceEq = invoiceEquivalents(r); res.doneInvoiceEq = invoiceEquivalents(d);
      return res;
    });
  }

  /* ---------- time intelligence ---------- */
  var TIME_METRICS = ['business', 'fee', 'transactions', 'invoiceEq', 'doneCount', 'doneInvoiceEq', 'salesAchievement', 'feeRate', 'avgStay', 'demurrage'];
  var RATIO_METRICS = { salesAchievement: true, feeRate: true };          // change in percentage points
  var INVERSE_METRICS = { avgStay: true, demurrage: true };               // lower is better

  /** Core metrics for rows (already filtered by non-period filters) within a window. */
  function timeMetrics(rows, targets, win) {
    var wset = toSet(win);
    var r = rows.filter(function (x) { return !x.deleted && wset[ym(x.year, x.month)]; }), d = doneRows(r);
    var s = buildResult(d, targets, 'SALES', win, null);
    return { business: sum(d, 'total_business'), fee: sum(d, 'fee'), transactions: r.length, invoiceEq: invoiceEquivalents(r),
      doneCount: d.length, doneInvoiceEq: invoiceEquivalents(d), salesAchievement: s.achievement, salesTarget: s.target,
      feeRate: effectiveFeeRate(d), avgStay: average(r, 'total_stay'), demurrage: sum(r, 'demurrage') };
  }

  /** Change between two metric sets: % growth for amounts/counts, percentage points for ratios. */
  function metricChange(cur, prev) {
    var out = {};
    TIME_METRICS.forEach(function (k) {
      if (!prev) { out[k] = null; return; }
      if (RATIO_METRICS[k]) out[k] = isNum(cur[k]) && isNum(prev[k]) ? round2(cur[k] - prev[k]) : null;
      else out[k] = growth(cur[k], prev[k]);
    });
    return out;
  }

  /** Full comparison for a preset/anchor. mode: prev | yoy | none */
  function timeCompare(rows, targets, preset, year, month, mode, monthFrom) {
    var win = timeWindow(preset, year, month, monthFrom), cmp = compareWindow(preset, win, mode);
    var cur = timeMetrics(rows, targets, win), prev = cmp ? timeMetrics(rows, targets, cmp) : null;
    return { preset: preset, mode: mode, window: win, compareWindow: cmp, label: windowLabel(win), compareLabel: cmp ? windowLabel(cmp) : '',
      current: cur, previous: prev, change: metricChange(cur, prev) };
  }

  /** Monthly series of a metric over `count` months ending at anchor (crosses years). */
  function timeSeries(rows, targets, metric, endYm, count) {
    var out = [];
    for (var i = count - 1; i >= 0; i--) {
      var k = addMonths(endYm, -i);
      out.push({ ym: k, label: MONTHS[ymMonth(k) - 1] + ' ' + String(ymYear(k)).slice(2), value: timeMetrics(rows, targets, [k])[metric] });
    }
    return out;
  }

  /** Ranking by count or sum of a field. metric: 'count' | 'invoiceEq' | field name */
  function topN(rows, field, metric, n) {
    var g = groupBy(rows, field);
    var arr = Object.keys(g).map(function (k) {
      var v = metric === 'count' ? g[k].length : metric === 'invoiceEq' ? invoiceEquivalents(g[k]) : sum(g[k], metric);
      return { label: k, value: v, count: g[k].length };
    });
    arr.sort(function (a, b) { return b.value - a.value || a.label.localeCompare(b.label); });
    return n ? arr.slice(0, n) : arr;
  }

  function average(rows, field) {
    var v = rows.filter(function (r) { return isNum(r[field]); });
    return v.length ? round2(sum(v, field) / v.length) : null;
  }

  /** Share of top-k entities in total (concentration). */
  function concentration(rows, field, metric, k) {
    var all = topN(rows, field, metric), total = 0, top = 0;
    all.forEach(function (x, i) { total += x.value; if (i < k) top += x.value; });
    return total > 0 ? round2((top / total) * 100) : null;
  }

  /** Data quality summary. */
  function dataQuality(rows, targets, year) {
    var issues = [], keyCount = {};
    rows.forEach(function (r) {
      if (r.deleted) return;
      var key = normalizeKey(r.transaction_number) + '|' + r.year;
      keyCount[key] = (keyCount[key] || 0) + 1;
      validate(r).forEach(function (v) { issues.push({ id: r.id, transaction_number: r.transaction_number, field: v.field, message: v.message, severity: v.severity }); });
      (derive(r)._flags || []).forEach(function (fl) {
        if (fl === 'PERFORMANCE_RULE_MISMATCH') issues.push({ id: r.id, transaction_number: r.transaction_number, field: 'performance_shipment', message: 'Stored "' + r.performance_shipment + '" differs from stay rule "' + classifyPerformance(r.total_stay) + '"', severity: 'info' });
        if (fl === 'TOTAL_STAY_MISMATCH') issues.push({ id: r.id, transaction_number: r.transaction_number, field: 'total_stay', message: 'TOTAL STAY differs from STAY POL + STAY POD', severity: 'warning' });
      });
    });
    Object.keys(keyCount).forEach(function (k) {
      if (keyCount[k] > 1) issues.push({ id: null, transaction_number: k.split('|')[0], field: 'transaction_number', message: 'Duplicate transaction number in ' + k.split('|')[1] + ' (' + keyCount[k] + ' rows)', severity: 'warning' });
    });
    var salesNames = {};
    rows.forEach(function (r) { if (!r.deleted && r.year === Number(year) && r.sales_pic) salesNames[normalizeKey(r.sales_pic)] = r.sales_pic; });
    var missingTargets = [];
    Object.keys(salesNames).forEach(function (k) {
      for (var m = 1; m <= 12; m++) {
        if (targetSum(targets, 'SALES', salesNames[k], year, [m]) === null) { missingTargets.push({ entity: salesNames[k], month: m }); }
      }
    });
    return { issues: issues, missingSalesTargets: missingTargets };
  }

  /* ---------- Import mapping (Excel / CSV) ---------- */

  var HEADER_MAP = {
    'NO': 'source_no', 'NUMBER OF TRANSACTION': 'transaction_number', 'NO TRANSACTION': 'transaction_number', 'TRANSACTION NUMBER': 'transaction_number',
    'NUMBER OF SHIPMENT': 'number_of_shipment', 'PERIODE': 'month', 'PERIOD': 'month', 'MONTH': 'month', 'YEAR': 'year', 'TAHUN': 'year',
    'PIC SALES': 'sales_pic', 'SALES PIC': 'sales_pic', 'NAMA KAPAL': 'vessel_name', 'VESSEL NAME': 'vessel_name', 'SIZE': 'vessel_size',
    'DF': 'deadweight_df', 'OWNERSHIP COMPANY': 'ownership_company', 'OWNSHIP': 'ownership_company', 'OWNERSHIP': 'ownership_company',
    'OWNERSHIP NAME': 'ownership_name', 'RUTE': 'route', 'ROUTE': 'route', 'POL': 'pol', 'POD': 'pod',
    'FREIGHT DESCRIPTION': 'freight_description', 'FREIGHT RATE': 'freight_rate',
    'CUSTOMER COMPANY': 'customer_company', 'KONTRAK': 'customer_company', 'CUSTOMER NAME': 'customer_name',
    'FEE': 'fee', 'PAYMENT FEE': 'payment_fee_status', 'STATUS PROJECT': 'project_status', 'PROJECT STATUS': 'project_status',
    'TOTAL BUSSINESS': 'total_business', 'TOTAL BUSINESS': 'total_business', 'PRORATE': 'prorate',
    'DEMMURAGE': 'demurrage', 'DEMURRAGE': 'demurrage', 'STAY POL': 'stay_pol', 'STAY POD': 'stay_pod', 'TOTAL STAY': 'total_stay',
    'PERFORMANCE SHIPMENT': 'performance_shipment', 'ISSUE': 'issue', 'KETERANGAN': 'notes', 'NOTES': 'notes', 'INVOICE GROUP': 'invoice_group_id',
    'INVOICE GROUP ID': 'invoice_group_id', 'DEADWEIGHT DF': 'deadweight_df', 'VESSEL SIZE': 'vessel_size',
    'PAYMENT FEE STATUS': 'payment_fee_status', 'DEMURRAGE NOTE': 'demurrage_note'
  };
  var DECIMAL_FIELDS = ['number_of_shipment', 'stay_pol', 'stay_pod', 'total_stay'];
  var NUMERIC_FIELDS = ['number_of_shipment', 'vessel_size', 'deadweight_df', 'freight_rate', 'fee', 'total_business', 'demurrage', 'stay_pol', 'stay_pod', 'total_stay', 'year'];

  /** Map header row -> field per column index. Handles duplicate FREIGHT and blank J/Q columns of the source layout. */
  function mapHeaders(headers) {
    var freightSeen = 0;
    return headers.map(function (h, i) {
      var k = normalizeKey(h);
      if (k === 'FREIGHT') { freightSeen++; return freightSeen === 1 ? 'freight_description' : 'freight_rate'; }
      if (!k) {
        if (i === 9) return 'ownership_name';
        if (i === 16) return 'customer_name';
        return null;
      }
      return HEADER_MAP[k] || null;
    });
  }

  /**
   * Convert a 2D array (first row headers) to canonical transactions.
   * Skips summary/blank rows (no transaction number). Returns {rows, rejected, mapping}.
   */
  function mapImportRows(table, defaultYear) {
    if (!table || !table.length) return { rows: [], rejected: [], mapping: [] };
    var mapping = mapHeaders(table[0]);
    var rows = [], rejected = [];
    for (var i = 1; i < table.length; i++) {
      var src = table[i], r = { source_row: i + 1 };
      var demNote = null, malformed = [];
      mapping.forEach(function (f, c) {
        if (!f) return;
        var v = src[c];
        // Undo the formula-injection guard that our own CSV export adds.
        if (typeof v === 'string' && /^'[=+\-@]/.test(v)) v = v.slice(1);
        if (f === 'month') r.month = parseMonth(v);
        else if (f === 'transaction_number') r.transaction_number = normalizeText(v);
        else if (f === 'prorate') r.prorate = v === null || v === undefined ? '' : normalizeText(v);
        else if (f === 'demurrage') {
          var dn = parseNumber(v);
          if (dn === null && normalizeText(v)) demNote = normalizeText(v);
          r.demurrage = dn;
        } else if (NUMERIC_FIELDS.indexOf(f) >= 0) {
          r[f] = (DECIMAL_FIELDS.indexOf(f) >= 0 ? parseDecimal : parseNumber)(v);
          if (r[f] === null && normalizeText(v)) malformed.push(f);
        }
        else r[f] = normalizeText(v);
      });
      if (demNote) r.demurrage_note = demNote;
      if (!r.transaction_number) {
        var hasContent = src.some(function (x) { return x !== null && x !== undefined && String(x).trim() !== ''; });
        if (hasContent) rejected.push({ source_row: i + 1, reason: 'Skipped: no transaction number (summary or note row)' });
        continue;
      }
      if (!isNum(r.year) && malformed.indexOf('year') < 0) r.year = defaultYear ? Number(defaultYear) : null;
      ['sales_pic', 'ownership_company', 'customer_company'].forEach(function (k) { if (r[k]) r[k] = normalizeKey(r[k]); });
      r.project_status = normalizeStatus(r.project_status);
      r.payment_fee_status = normalizeKey(r.payment_fee_status);
      var d = derive(r);
      d._malformed = malformed;
      d._errors = validate(d);
      malformed.forEach(function (field) {
        if (!d._errors.some(function (e) { return e.field === field && e.severity === 'error'; }))
          d._errors.push({ field: field, message: 'Must be numeric', severity: 'error' });
      });
      rows.push(d);
    }
    return { rows: rows, rejected: rejected, mapping: mapping };
  }

  /** Minimal RFC4180 CSV parser. */
  function parseCSV(text) {
    var out = [], row = [], cur = '', q = false;
    text = String(text).replace(/^\uFEFF/, '');
    // Excel with Indonesian regional settings separates columns with ";". Decide from the header line.
    var commas = 0, semis = 0;
    for (var h = 0, hq = false; h < text.length; h++) {
      var hc = text[h];
      if (hc === '"') hq = !hq;
      else if (!hq && (hc === '\n' || hc === '\r')) break;
      else if (!hq && hc === ',') commas++;
      else if (!hq && hc === ';') semis++;
    }
    var sep = semis > commas ? ';' : ',';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); out.push(row); row = []; cur = ''; }
      else if (ch === '\r') { /* skip */ }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); out.push(row); }
    return out.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  function toCSV(rows, columns) {
    function esc(v) {
      if (v === null || v === undefined) return '';
      var s = String(v);
      if (typeof v === 'number' && /^-?[1-9]\d{0,2}\.\d{3}$/.test(s)) s += '0'; // 1.125 would otherwise re-import as 1125
      if (/^[=+\-@]/.test(s)) s = "'" + s; // spreadsheet formula-injection guard
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var lines = [columns.map(function (c) { return esc(c.label); }).join(',')];
    rows.forEach(function (r) { lines.push(columns.map(function (c) { return esc(r[c.key]); }).join(',')); });
    return lines.join('\r\n');
  }

  return {
    VERSION: '0.3.1', MONTHS: MONTHS, TARGET_TYPES: TARGET_TYPES, STATUSES: STATUSES, ENTITY_FIELD: ENTITY_FIELD,
    REALIZATION_FIELD: REALIZATION_FIELD, BANDS: BANDS, PERFORMANCE_ORDER: PERFORMANCE_ORDER,
    isNum: isNum, round2: round2, parseNumber: parseNumber, parseDecimal: parseDecimal, mergeRecord: mergeRecord, suggest: suggest, validateImport: validateImport, parseMonth: parseMonth, normalizeText: normalizeText,
    normalizeKey: normalizeKey, normalizeStatus: normalizeStatus, isDone: isDone, classifyPerformance: classifyPerformance,
    derive: derive, validate: validate, filterRows: filterRows, achievementScope: achievementScope, sum: sum,
    invoiceEquivalents: invoiceEquivalents, doneRows: doneRows, achievement: achievement, band: band,
    effectiveFeeRate: effectiveFeeRate, monthsInRange: monthsInRange, targetSum: targetSum, targetCells: targetCells, coveredRealization: coveredRealization, groupBy: groupBy,
    ym: ym, ymYear: ymYear, ymMonth: ymMonth, addMonths: addMonths, PRESETS: PRESETS, timeWindow: timeWindow, compareWindow: compareWindow,
    windowLabel: windowLabel, growth: growth, timeMetrics: timeMetrics, metricChange: metricChange, timeCompare: timeCompare, timeSeries: timeSeries,
    TIME_METRICS: TIME_METRICS, RATIO_METRICS: RATIO_METRICS, INVERSE_METRICS: INVERSE_METRICS,
    performance: performance, performanceTotal: performanceTotal, monthly: monthly, topN: topN, average: average,
    concentration: concentration, dataQuality: dataQuality, mapHeaders: mapHeaders, mapImportRows: mapImportRows,
    parseCSV: parseCSV, toCSV: toCSV
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SBSCalc;
