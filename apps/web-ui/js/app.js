/**
 * Shipping Business System - application UI (v0.2.0)
 * Pages: Executive, Sales, Ownership, Customer, Operations, Financial, Transactions, Targets, Import, Data Quality, Admin.
 */
(function () {
  'use strict';
  var C = SBSCalc, Ch = SBSCharts, A = SBSApi, h = Ch.esc;
  var NOW = new Date();
  function defaultFilters() {
    return { year: NOW.getFullYear(), monthFrom: 1, monthTo: NOW.getMonth() + 1, preset: 'YTD', compare: 'yoy', sales: '', ownership: '', customer: '', status: '', route: '' };
  }
  var S = {
    mode: 'demo', me: null, rows: [], targets: [], users: [], loadedAt: null, page: 'executive',
    filters: defaultFilters(),
    finBasis: 'done', timeMetric: 'business', timeDim: 'sales_pic',
    play: { on: false, sec: 10, dims: { dash: true, preset: false, month: false, focus: false }, idx: { dash: 0, preset: 0, month: 0, focus: 0 }, timer: null },
    tx: { search: '', sort: 'month', dir: -1, page: 1, size: 25 },
    tg: { type: 'SALES', year: NOW.getFullYear(), dirty: {}, extra: {} },
    imp: null, auditCache: null
  };

  /* ---------------- icons ---------------- */
  var P = {
    executive: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
    time: 'M3 3v18h18M7 15l4-4 3 3 6-7M16 7h4v4', play: 'M6 4l14 8-14 8V4z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
    sales: 'M3 17l6-6 4 4 8-8M14 7h7v7',
    ownership: 'M2 20h20M4 20l2-7h12l2 7M7 13V8h10v5M10 8V4h4v4',
    customer: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    operations: 'M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    financial: 'M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    transactions: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    targets: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-4a6 6 0 1 0 0-12 6 6 0 0 0 0 12zm0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    import: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    quality: 'M9 12l2 2 4-4M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    admin: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    ship: 'M2 20c2 1 4 1 6 0s4-1 6 0 4 1 6 0M4 17l-1-5h18l-1 5M6 12V7h12v5M10 7V3h4v4',
    money: 'M2 7h20v10H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', percent: 'M19 5L5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm11 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2', anchor: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 22V8M5 12H2a10 10 0 0 0 20 0h-3',
    alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01', box: 'M21 16V8l-9-5-9 5v8l9 5 9-5zM3.3 7L12 12l8.7-5M12 22V12',
    plus: 'M12 5v14M5 12h14', download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3', refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z', music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    menu: 'M3 12h18M3 6h18M3 18h18', sidebar: 'M3 4h18v16H3zM9 4v16', x: 'M18 6L6 18M6 6l12 12', filter: 'M22 3H2l8 9.46V19l4 2v-8.54L22 3z', logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3', save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8'
  };
  function ic(name) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (P[name] || P.box) + '"/></svg>'; }

  var PAGES = [
    { id: 'executive', title: 'Executive Overview', group: 'Dashboards', desc: 'Business handled, trader fee and sales achievement at a glance' },
    { id: 'time', title: 'Time Analysis', group: 'Dashboards', desc: 'MTD, QTD, YTD, rolling 12M, month-over-month and year-over-year growth' },
    { id: 'sales', title: 'Sales Performance', group: 'Dashboards', desc: 'Realization = FEE of DONE projects vs monthly sales targets' },
    { id: 'ownership', title: 'Ownership Performance', group: 'Dashboards', desc: 'Realization = TOTAL BUSINESS of DONE projects by ownership company' },
    { id: 'customer', title: 'Customer Performance', group: 'Dashboards', desc: 'Realization = TOTAL BUSINESS of DONE projects by customer company' },
    { id: 'operations', title: 'Shipment Operations', group: 'Dashboards', desc: 'Shipments, invoice equivalents, routes, port stay and performance' },
    { id: 'financial', title: 'Financial Performance', group: 'Dashboards', desc: 'Business handled vs trader fee, effective fee rate and demurrage' },
    { id: 'transactions', title: 'Transactions', group: 'Data', desc: 'Search, add and edit shipment transactions' },
    { id: 'targets', title: 'Target Management', group: 'Data', desc: 'Monthly targets for Sales, Ownership and Customer' },
    { id: 'import', title: 'Import Data', group: 'Data', desc: 'Import transactions from Excel/CSV with validation preview' },
    { id: 'quality', title: 'Data Quality', group: 'Data', desc: 'Missing values, duplicates, rule mismatches and missing targets' },
    { id: 'admin', title: 'Administration', group: 'Admin', desc: 'Users, roles and audit log' }
  ];
  var DASH = ['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial'];

  /* ---------------- formatting ---------------- */
  var nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function money(v) { return v === null || v === undefined ? '—' : 'Rp ' + nf0.format(Math.round(v)); }
  function short(v) {
    if (v === null || v === undefined) return '—';
    var a = Math.abs(v), s = v < 0 ? '-' : '';
    function d(x) { return x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2); }
    if (a >= 1e12) return s + 'Rp ' + d(a / 1e12) + 'T';
    if (a >= 1e9) return s + 'Rp ' + d(a / 1e9) + 'B';
    if (a >= 1e6) return s + 'Rp ' + d(a / 1e6) + 'M';
    if (a >= 1e3) return s + 'Rp ' + (a / 1e3).toFixed(0) + 'K';
    return s + 'Rp ' + nf0.format(a);
  }
  function axisMoney(v) { var a = Math.abs(v); return a >= 1e12 ? (v / 1e12).toFixed(1) + 'T' : a >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(0) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(Math.round(v)); }
  function num(v) { return v === null || v === undefined ? '—' : nf2.format(v); }
  function pct(v) { return v === null || v === undefined ? 'Not Set' : nf2.format(Math.round(v * 10) / 10) + '%'; }
  function pctAxis(v) { return Math.round(v) + '%'; }
  function days(v) { return v === null || v === undefined ? '—' : nf2.format(v) + ' d'; }
  function monthName(m) { return C.MONTHS[m - 1] || '?'; }
  function periodLabel() { return C.windowLabel(curWin()); }
  function compareLabel() { var w = prevWin(); return w ? C.windowLabel(w) : ''; }
  function bandBadge(p) { var b = C.band(p); return '<span class="badge ' + b + '">' + (b === 'notset' ? 'Not Set' : pct(p)) + '</span>'; }
  /** Explains when some realization has no matching target (excluded from achievement). */
  function coverNote(t) {
    return t && t.target !== null && t.uncoveredRealization > 0 ? '<br><span class="faint" title="Realization in entity-months without a target is excluded from achievement">+' + short(t.uncoveredRealization) + ' without target</span>' : '';
  }
  function statusBadge(s) {
    var cls = s === 'DONE' ? 'done' : s === 'ON GOING' || s === 'PENDING' ? 'ongoing' : s === 'CANCEL' ? 'cancel' : 'risk';
    return '<span class="badge ' + cls + '">' + h(s || '—') + '</span>';
  }
  var BAND_COLOR = { achieved: '#34d399', near: '#fbbf24', behind: '#fb7185', notset: '#64748b' };
  var STATUS_COLOR = { 'DONE': '#34d399', 'ON GOING': '#60a5fa', 'PENDING': '#a78bfa', 'CANCEL': '#fb7185', 'POTENSI BAD DEBT': '#fbbf24' };
  var PERF_COLOR = { 'VERY GOOD': '#34d399', 'GOOD': '#22d3ee', 'AVERAGE HIGHEST': '#a78bfa', 'AVERAGE': '#fbbf24', 'UNDER PERFORMANCE': '#fb7185' };

  /* ---------------- utilities ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function toast(msg, kind) {
    var box = $('.toasts'); if (!box) return;
    var t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.setAttribute('role', kind === 'error' ? 'alert' : 'status'); t.textContent = msg;
    box.appendChild(t); setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(function () { t.remove(); }, 400); }, kind === 'error' ? 7000 : 3500);
  }
  function errMsg(e) { return String(e && e.message || e).replace(/^Error:\s*/, ''); }
  function policy() { return (S.me && S.me.policy) || {}; }
  function can(page) { return (policy().pages || []).indexOf(page) >= 0; }
  function distinct(field, rows) {
    var m = {}; (rows || S.rows).forEach(function (r) { var v = C.normalizeText(r[field]); if (v) m[v.toUpperCase()] = v; });
    return Object.keys(m).sort().map(function (k) { return m[k]; });
  }
  function years() {
    var y = {}; S.rows.forEach(function (r) { if (r.year) y[r.year] = 1; }); S.targets.forEach(function (t) { y[t.year] = 1; }); y[NOW.getFullYear()] = 1;
    return Object.keys(y).map(Number).sort();
  }
  function opts(list, cur, allLabel) {
    return (allLabel !== undefined ? '<option value="">' + h(allLabel) + '</option>' : '') + list.map(function (v) {
      var val = typeof v === 'object' ? v.v : v, lab = typeof v === 'object' ? v.l : v;
      return '<option value="' + h(val) + '"' + (String(val) === String(cur) ? ' selected' : '') + '>' + h(lab) + '</option>';
    }).join('');
  }
  function download(name, text, type) {
    var blob = new Blob(['\uFEFF' + text], { type: type || 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function countUp(root) {
    $$('[data-count]', root).forEach(function (el) {
      var target = Number(el.getAttribute('data-count')), f = FMT[el.getAttribute('data-fmt')] || num;
      if (!isFinite(target) || document.body.classList.contains('rhythm-off') || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = f(target); return; }
      var start = performance.now(), dur = 1100;
      (function step(t) {
        var p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = f(target * e);
        if (p < 1) requestAnimationFrame(step); else el.textContent = f(target);
      })(start);
    });
  }
  var FMT = { short: short, money: money, num: num, pct: pct, int: function (v) { return nf0.format(Math.round(v)); }, days: days };

  /* ---------------- data helpers ---------------- */
  /* Period = preset window anchored at the "as of" month (year + monthTo). Comparison = previous period or same period last year. */
  var PRESET_LABEL = { MONTH: 'MTD (month)', QTD: 'QTD', YTD: 'YTD', R3M: 'Rolling 3M', R6M: 'Rolling 6M', R12M: 'Rolling 12M', YEAR: 'Full year', CUSTOM: 'Custom range' };
  var COMPARE_LABEL = { prev: 'vs previous period', yoy: 'vs last year', none: 'No comparison' };
  function curWin() { var f = S.filters; return C.timeWindow(f.preset, f.year, f.monthTo, f.monthFrom); }
  function prevWin() { var f = S.filters; return C.compareWindow(f.preset, curWin(), f.compare); }
  function baseFilter(extra) {
    var f = {}; ['sales', 'ownership', 'customer', 'status', 'route'].forEach(function (k) { if (S.filters[k]) f[k] = S.filters[k]; });
    if (extra) for (var j in extra) f[j] = extra[j];
    return f;
  }
  function rowsIn(win, extra) { var f = baseFilter(extra); f.window = win; return C.filterRows(S.rows, f); }
  function scoped(extra) { return rowsIn(curWin(), extra); }
  /** Rows for achievement: all filters except status and period (performance functions apply the window). */
  function achRows() { var f = baseFilter(); delete f.status; return C.filterRows(S.rows, f); }
  function periodOpts() { return { window: curWin() }; }
  function yearRows() { var f = baseFilter(); delete f.status; f.year = S.filters.year; return C.filterRows(S.rows, f); }
  function monthlySeries(type, entity, year) { return C.monthly(achRows(), S.targets, type, year || S.filters.year, entity); }
  /** Evaluation contexts for KPI functions: X = current window, Y = comparison window (or null). */
  function ctxFor(win) {
    if (!win) return null;
    var rows = rowsIn(win);
    return { win: win, rows: rows, done: C.doneRows(rows), ach: achRows(), opts: { window: win }, label: C.windowLabel(win) };
  }

  /* ---------------- KPI card ---------------- */
  /** Growth chip: % for amounts/counts, pp for ratios; inverse = lower is better. */
  function deltaChip(change, pp, inverse, prevText) {
    if (change === null || change === undefined) return '<span class="delta flat" title="No comparable data in the comparison period">— no base</span>';
    var good = inverse ? change < 0 : change > 0, cls = change === 0 ? 'flat' : good ? 'up' : 'down';
    var arrow = change > 0 ? '▲' : change < 0 ? '▼' : '■';
    return '<span class="delta ' + cls + '"' + (prevText ? ' title="' + h(prevText) + '"' : '') + '>' + arrow + ' ' + nf2.format(Math.abs(Math.round(change * 10) / 10)) + (pp ? ' pp' : '%') + '</span>';
  }
  function kpi(o, i) {
    var cmpHtml = '';
    if (o.hasCmp) cmpHtml = '<div class="cmp">' + deltaChip(o.change, o.pp, o.inverse, 'Previous: ' + (FMT[o.fmt || 'num'] || num)(o.prev)) + '<span class="vs">vs ' + h(o.cmpLabel) + '</span></div>';
    return '<div class="card kpi" style="--c:' + (o.color || '#22d3ee') + ';--d:' + (i * 60) + 'ms;--beat:' + (i * 0.5) + 's">' +
      '<div class="top"><span class="lbl">' + h(o.label) + '</span><span class="ic">' + ic(o.icon || 'box') + '</span></div>' +
      '<div class="val" ' + (o.value === null || o.value === undefined ? '>' + h(o.empty || 'Not Set') : 'data-count="' + o.value + '" data-fmt="' + (o.fmt || 'num') + '">0') + '</div>' +
      cmpHtml + '<div class="foot">' + (o.foot || '') + '</div>' + (o.spark ? '<div class="spark-host" data-spark="' + i + '"></div>' : '') + '</div>';
  }
  /** Items may define f(ctx) instead of value; the comparison value and change are then computed automatically. */
  function kpiRow(list, host) {
    var X = ctxFor(curWin()), Y = ctxFor(prevWin());
    list.forEach(function (o) {
      if (!o.f) return;
      o.value = o.f(X);
      if (Y) {
        o.hasCmp = true; o.prev = o.f(Y); o.cmpLabel = Y.label;
        o.change = o.pp ? (C.isNum(o.value) && C.isNum(o.prev) ? C.round2(o.value - o.prev) : null) : C.growth(o.value, o.prev);
      }
    });
    var html = '<div class="kpis">' + list.map(kpi).join('') + '</div>';
    return { html: html, mount: function () {
      list.forEach(function (o, i) { if (o.spark) Ch.sparkline($('[data-spark="' + i + '"]', host), { values: o.spark, color: o.color }); });
    } };
  }
  function card(id, title, sub, span, extra, delay) {
    return '<section class="card span-' + span + '" style="--d:' + (delay || 0) + 'ms" aria-labelledby="h-' + id + '"><div class="card-h"><div><h3 id="h-' + id + '">' + h(title) + '</h3>' +
      (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (extra || '') + '</div><div class="chart" id="' + id + '"></div></section>';
  }

  /* ================= SHELL ================= */
  function shell() {
    var groups = {};
    PAGES.filter(function (p) { return can(p.id); }).forEach(function (p) { (groups[p.group] = groups[p.group] || []).push(p); });
    var nav = Object.keys(groups).map(function (g) {
      return '<div class="nav-group">' + g + '</div>' + groups[g].map(function (p) {
        return '<a href="#/' + p.id + '" data-page="' + p.id + '" title="' + h(p.title) + '">' + ic(p.id) + '<span>' + h(p.title.replace(' Performance', '').replace(' Overview', '').replace('Shipment ', '')) + '</span></a>';
      }).join('');
    }).join('');
    var me = S.me, initials = (me.name || me.email).split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase();
    var demoSwitch = S.mode === 'demo' ? '<label class="f me-actions">Demo: view as role<select class="inp" id="demoRole">' +
      opts(A.demoUsers().map(function (u) { return { v: u.email, l: u.name + ' · ' + u.role }; }), me.email) + '</select></label>' : '';
    document.getElementById('root').innerHTML =
      '<div class="app' + (isSidebarHidden() ? ' sidebar-hidden' : '') + '"><aside class="sidebar" id="sidebar" aria-label="Main navigation">' +
      '<div class="brand"><span class="logo">' + ic('ship') + '</span><div><b>Shipping Business</b><small>' + (S.mode === 'google' ? 'Google Edition' : S.mode === 'rest' ? 'Professional Edition' : 'Demo · synthetic data') + '</small></div></div>' +
      '<nav class="nav">' + nav + '</nav>' +
      '<div class="me"><div class="who"><span class="avatar">' + h(initials) + '</span><div><b>' + h(me.name || me.email) + '</b><small>' + h(policy().label || me.role) + (me.sales_pic ? ' · ' + h(me.sales_pic) : '') + '</small></div></div>' +
      demoSwitch + (S.mode === 'rest' ? '<button class="btn sm me-actions" id="logout">' + ic('logout') + 'Sign out</button>' : '') + '</div></aside>' +
      '<main class="main" id="main"><div class="play-bar" id="playBar" aria-hidden="true"><i></i></div><header class="topbar"><button class="btn icon menu-btn" id="menuBtn" aria-label="Open menu">' + ic('menu') + '</button><button class="btn icon sidebar-toggle" id="sidebarToggle" aria-controls="sidebar" aria-expanded="' + (!isSidebarHidden()) + '" title="' + (isSidebarHidden() ? 'Show sidebar' : 'Hide sidebar') + '" aria-label="' + (isSidebarHidden() ? 'Show sidebar' : 'Hide sidebar') + '">' + ic('sidebar') + '</button>' +
      '<div class="ttl"><h1 id="pageTitle"></h1><div class="sub" id="pageSub"></div></div>' +
      '<div class="pulse-box" title="Live data rhythm"><span class="live"><i></i>LIVE</span>' +
      '<svg class="ecg" viewBox="0 0 120 28" aria-hidden="true"><defs><linearGradient id="ecgGrad" x1="0" x2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset=".6" stop-color="#a78bfa"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs>' +
      '<path d="M0 16 H28 L33 9 L38 22 L44 3 L50 25 L55 16 H72 L76 12 L80 16 H120"/></svg></div>' +
      '<button class="btn icon filters-toggle" id="filtersToggle" aria-label="Filters" aria-expanded="false">' + ic('filter') + '</button>' +
      '<span class="play-pill" id="playPill" hidden></span>' +
      '<button class="btn icon" id="playBtn" aria-pressed="false" title="Auto-play dashboards (TV mode)" aria-label="Auto-play">' + ic('play') + '</button>' +
      '<button class="btn icon" id="rhythmBtn" aria-pressed="true" title="Toggle live animation">' + ic('music') + '</button>' +
      '<button class="btn icon" id="themeBtn" title="Toggle theme" aria-label="Toggle theme">' + ic(document.documentElement.getAttribute('data-theme') === 'light' ? 'moon' : 'sun') + '</button>' +
      '<button class="btn icon" id="refreshBtn" title="Reload data" aria-label="Reload data">' + ic('refresh') + '</button></header>' +
      '<div id="filtersHost"></div><div id="view" aria-live="polite"></div></main></div>';
    bindShell();
  }

  function bindShell() {
    $('#menuBtn').addEventListener('click', function () { toggleMenu(true); }); var sbBtn = $('#sidebarToggle'); if (sbBtn) sbBtn.addEventListener('click', function () { toggleSidebar(); });
    $('#themeBtn').addEventListener('click', function () {
      var light = document.documentElement.getAttribute('data-theme') !== 'light';
      document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
      try { localStorage.setItem('sbs-theme', light ? 'light' : 'dark'); } catch (e) { /* */ }
      $('#themeBtn').innerHTML = ic(light ? 'moon' : 'sun'); renderPage();
    });
    $('#rhythmBtn').addEventListener('click', function () {
      var off = document.body.classList.toggle('rhythm-off');
      this.setAttribute('aria-pressed', String(!off)); toast(off ? 'Live animation paused' : 'Live animation on');
    });
    $('#refreshBtn').addEventListener('click', function () { load(true); });
    $('#playBtn').addEventListener('click', function () { playPanel(); });
    syncPlayUi(); if (S.play.on) playSchedule();
    $('#filtersToggle').addEventListener('click', function () {
      var f = $('.filters'); if (!f) return; var o = f.classList.toggle('open'); this.setAttribute('aria-expanded', String(o));
    });
    var demo = $('#demoRole');
    if (demo) demo.addEventListener('change', function () { A.demoSwitch(this.value); load(true); });
    var lo = $('#logout');
    if (lo) lo.addEventListener('click', function () { A.logout().then(function () { location.reload(); }); });
  }
  function isSidebarHidden() { try { return localStorage.getItem('sbs-sidebar-hidden') === '1'; } catch (e) { return false; } } function toggleSidebar(forceHidden) { var app = $('.app'); if (!app) return; var hidden = typeof forceHidden === 'boolean' ? forceHidden : !app.classList.contains('sidebar-hidden'); app.classList.toggle('sidebar-hidden', hidden); var btn = $('#sidebarToggle'); if (btn) { var label = hidden ? 'Show sidebar' : 'Hide sidebar'; btn.setAttribute('aria-expanded', String(!hidden)); btn.setAttribute('title', label); btn.setAttribute('aria-label', label); } try { localStorage.setItem('sbs-sidebar-hidden', hidden ? '1' : '0'); } catch (e) { /* */ } } function toggleMenu(open) {
    var sb = $('#sidebar'); sb.classList.toggle('open', open);
    var scrim = $('.scrim');
    if (open && !scrim) { scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.addEventListener('click', function () { toggleMenu(false); }); document.body.appendChild(scrim); }
    if (!open && scrim) scrim.remove();
  }

  /* ---------------- filters ---------------- */
  function renderFilters() {
    var host = $('#filtersHost');
    if (DASH.indexOf(S.page) < 0 && S.page !== 'transactions' && S.page !== 'time') { host.innerHTML = ''; return; }
    var f = S.filters, months = C.MONTHS.map(function (m, i) { return { v: i + 1, l: m }; });
    var showSales = policy().scope !== 'OWN';
    host.innerHTML = '<form class="filters" id="filters" aria-label="Dashboard filters">' +
      '<label class="f">Year<select class="inp" name="year">' + opts(years(), f.year) + '</select></label>' +
      '<label class="f">Period<select class="inp" name="preset">' + opts(C.PRESETS.map(function (p) { return { v: p, l: PRESET_LABEL[p] }; }), f.preset) + '</select></label>' +
      (f.preset === 'CUSTOM' ? '<label class="f">From<select class="inp" name="monthFrom">' + opts(months, f.monthFrom) + '</select></label>' : '') +
      '<label class="f">' + (f.preset === 'CUSTOM' ? 'To' : 'As of month') + '<select class="inp" name="monthTo">' + opts(months, f.monthTo) + '</select></label>' +
      '<label class="f">Compare<select class="inp" name="compare">' + opts(['yoy', 'prev', 'none'].map(function (c) { return { v: c, l: COMPARE_LABEL[c] }; }), f.compare) + '</select></label>' +
      (showSales ? '<label class="f">Sales PIC<select class="inp" name="sales">' + opts(distinct('sales_pic'), f.sales, 'All sales') + '</select></label>' : '') +
      '<label class="f">Ownership<select class="inp" name="ownership">' + opts(distinct('ownership_company'), f.ownership, 'All ownership') + '</select></label>' +
      '<label class="f">Customer<select class="inp" name="customer">' + opts(distinct('customer_company'), f.customer, 'All customers') + '</select></label>' +
      '<label class="f">Status<select class="inp" name="status">' + opts(C.STATUSES, f.status, 'All statuses') + '</select></label>' +
      '<label class="f">Route<select class="inp" name="route">' + opts(distinct('route'), f.route, 'All routes') + '</select></label>' +
      '<div class="actions"><div class="seg-ctl" role="group" aria-label="Quick period">' +
      ['MONTH', 'QTD', 'YTD', 'R12M'].map(function (p) { return '<button type="button" data-q="' + p + '" class="' + (f.preset === p ? 'on' : '') + '">' + { MONTH: 'MTD', QTD: 'QTD', YTD: 'YTD', R12M: 'R12M' }[p] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="btn sm" id="resetF">Reset</button></div></form>' +
      '<div class="window-bar"><span class="wb-cur">' + ic('clock') + ' <b>' + h(periodLabel()) + '</b></span>' +
      (prevWin() ? '<span class="wb-vs">' + h(COMPARE_LABEL[f.compare]) + ' · <b>' + h(compareLabel()) + '</b></span>' : '') +
      '<span class="faint">Data is monthly (PERIODE), so MTD = the as-of month.</span></div>';
    var chips = [];
    ['sales', 'ownership', 'customer', 'status', 'route'].forEach(function (k) { if (f[k]) chips.push('<span class="chip">' + h(k) + ': <b>' + h(f[k]) + '</b><button type="button" data-clear="' + k + '" aria-label="Clear ' + k + '">' + '×' + '</button></span>'); });
    if (chips.length) host.insertAdjacentHTML('beforeend', '<div class="chips">' + chips.join('') + '</div>');
    $('#filters').addEventListener('change', function (e) {
      var t = e.target, v = t.value;
      S.filters[t.name] = ['year', 'monthFrom', 'monthTo'].indexOf(t.name) >= 0 ? Number(v) : v;
      if (S.filters.monthFrom > S.filters.monthTo) { if (t.name === 'monthFrom') S.filters.monthTo = S.filters.monthFrom; else S.filters.monthFrom = S.filters.monthTo; }
      if (t.name === 'preset' && v === 'CUSTOM') S.filters.monthFrom = 1;
      S.tx.page = 1; renderPage();
    });
    $$('[data-q]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.filters.preset = b.getAttribute('data-q'); renderPage();
      });
    });
    $('#resetF').addEventListener('click', function () {
      S.filters = defaultFilters(); renderPage();
    });
    $$('[data-clear]', host).forEach(function (b) { b.addEventListener('click', function () { S.filters[b.getAttribute('data-clear')] = ''; renderPage(); }); });
  }
  function setFilter(k, v, page) { S.filters[k] = v; if (page) go(page); else renderPage(); }

  /* ================= ROUTER ================= */
  function go(page) { if (location.hash !== '#/' + page) location.hash = '#/' + page; else renderPage(); }
  function route() {
    var p = (location.hash || '').replace(/^#\//, '').split('?')[0];
    var allowed = PAGES.filter(function (x) { return can(x.id); });
    if (!allowed.length) return;
    S.page = allowed.some(function (x) { return x.id === p; }) ? p : allowed[0].id;
    renderPage();
    toggleMenu(false);
  }
  function renderPage() {
    var meta = PAGES.filter(function (p) { return p.id === S.page; })[0];
    $('#pageTitle').textContent = meta.title;
    $('#pageSub').innerHTML = h(meta.desc) + (DASH.indexOf(S.page) >= 0 || S.page === 'time' ? ' · <b>' + h(periodLabel()) + '</b>' + (prevWin() ? ' vs ' + h(compareLabel()) : '') : '');
    $$('.nav a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-page') === S.page); a.setAttribute('aria-current', a.getAttribute('data-page') === S.page ? 'page' : 'false'); });
    renderFilters();
    var v = $('#view'); v.className = 'page-enter'; void v.offsetWidth;
    Ch.hideTip();
    VIEWS[S.page](v);
    countUp(v);
    document.title = meta.title + ' · Shipping Business';
    playPill();
  }

  /* ================= DASHBOARDS ================= */
  function pulseCard(id, title, values, labels, statsHtml) {
    return '<section class="card span-4 pulse-card" style="--d:80ms"><div class="card-h"><div><h3>' + h(title) + '</h3><p>Monthly rhythm · bar height = value, beat speed rises with volume</p></div><span class="live"><i></i>LIVE</span></div>' +
      '<div id="' + id + '"></div>' + (statsHtml || '') + '</section>';
  }

  function viewExecutive(v) {
    var rows = scoped(), done = C.doneRows(rows), y = S.filters.year;
    var mSales = monthlySeries('SALES'), salesTot = C.performanceTotal(achRows(), S.targets, 'SALES', periodOpts(), S.filters.sales || null);
    var k = kpiRow([
      { label: 'Business Handled (DONE)', f: function (c) { return C.sum(c.done, 'total_business'); }, fmt: 'short', icon: 'ship', color: '#22d3ee', foot: 'Ownership/customer realization basis', spark: mSales.map(function (m) { return m.business; }) },
      policy().seeFee ? { label: 'Trader Fee (DONE)', f: function (c) { return C.sum(c.done, 'fee'); }, fmt: 'short', icon: 'money', color: '#a78bfa', foot: 'Sales realization basis', spark: mSales.map(function (m) { return m.fee; }) }
        : { label: 'Trader Fee (DONE)', value: null, empty: 'Restricted', icon: 'money', color: '#a78bfa' },
      { label: 'Sales Achievement', f: function (c) { return C.performanceTotal(c.ach, S.targets, 'SALES', c.opts, S.filters.sales || null).achievement; }, pp: true, fmt: 'pct', icon: 'trophy', color: BAND_COLOR[salesTot.band], foot: 'Target ' + short(salesTot.target) + coverNote(salesTot) },
      { label: 'Effective Fee Rate', f: function (c) { return C.effectiveFeeRate(c.done); }, pp: true, fmt: 'pct', icon: 'percent', color: '#f472b6', foot: 'FEE ÷ TOTAL BUSINESS (not profit margin)' },
      { label: 'Transactions', f: function (c) { return c.rows.length; }, fmt: 'int', icon: 'box', color: '#60a5fa', foot: done.length + ' DONE in period' },
      { label: 'Invoice Equivalents', f: function (c) { return C.invoiceEquivalents(c.rows); }, fmt: 'num', icon: 'transactions', color: '#2dd4bf', foot: 'Σ NUMBER OF SHIPMENT' },
      { label: 'Avg Total Stay', f: function (c) { return C.average(c.rows, 'total_stay'); }, inverse: true, fmt: 'days', icon: 'clock', color: '#fbbf24', foot: 'STAY POL + STAY POD · lower is better' },
      { label: 'Demurrage', f: function (c) { return C.sum(c.rows, 'demurrage'); }, inverse: true, fmt: 'short', icon: 'anchor', color: '#fb7185', foot: rows.filter(function (r) { return r.demurrage_note; }).length + ' non-demurrage (CQD) rows' }
    ], v);
    var best = mSales.slice().sort(function (a, b) { return b.fee - a.fee; })[0];
    var stats = '<div class="stat-row" style="margin-top:12px"><div class="stat"><b>' + h(best && best.fee ? best.label : '—') + '</b><span>Peak fee month</span></div>' +
      '<div class="stat"><b>' + num(C.invoiceEquivalents(C.doneRows(yearRows()))) + '</b><span>DONE invoice eq. ' + y + '</span></div></div>';
    v.innerHTML = k.html + '<div class="grid">' +
      card('exMonthly', 'Monthly business handled vs trader fee', 'DONE projects · bars = TOTAL BUSINESS (left), line = FEE (right)', 8, '', 40) +
      pulseCard('exPulse', 'Business pulse ' + y, [], [], stats) +
      card('exSales', 'Sales target vs actual fee', 'Monthly sales targets, DONE fee and achievement %', 8, '', 120) +
      '<section class="card span-4" style="--d:160ms"><div class="card-h"><div><h3>Sales achievement</h3><p>' + h(periodLabel()) + ' · sum ÷ sum</p></div>' + bandBadge(salesTot.achievement) + '</div><div class="chart gauge-host" id="exGauge"></div>' +
      '<div class="stat-row"><div class="stat"><b>' + short(salesTot.coveredRealization) + '</b><span>Fee vs target</span></div><div class="stat"><b>' + short(salesTot.remaining) + '</b><span>Remaining</span></div></div></section>' +
      card('exStatus', 'Project status mix', 'Transactions by status · click to filter', 4, '', 200) +
      card('exCust', 'Top 10 customers', 'DONE TOTAL BUSINESS · click to drill down', 4, '', 240) +
      card('exOwn', 'Top 10 ownership companies', 'DONE TOTAL BUSINESS · click to drill down', 4, '', 280) +
      card('exRoute', 'Top 10 routes', 'By invoice equivalents (all statuses in filter)', 6, '', 300) +
      card('exPerf', 'Shipment performance', 'Based on TOTAL STAY classification', 6, '', 320) +
      '</div>';
    k.mount();
    Ch.combo($('#exMonthly'), { labels: C.MONTHS, bars: [{ name: 'Business handled', values: mSales.map(function (m) { return m.business; }), color: '#22d3ee' }],
      lines: (policy().seeFee ? [{ name: 'Trader fee', values: mSales.map(function (m) { return m.fee; }), color: '#f472b6', axis: 'right', area: true }] : [])
        .concat([{ name: 'Business last year', values: monthlySeries('SALES', null, y - 1).map(function (m) { return m.business; }), color: '#fbbf24', dashed: true, pulse: false }]),
      format: axisMoney, formatRight: axisMoney, height: 290, highlight: S.filters.monthTo - 1, tipTitle: function (i) { return C.MONTHS[i] + ' ' + y; } });
    Ch.equalizer($('#exPulse'), { values: mSales.map(function (m) { return m.fee || m.business; }), labels: C.MONTHS });
    salesCombo($('#exSales'), mSales, monthlySeries('SALES', null, y - 1));
    Ch.gauge($('#exGauge'), { value: salesTot.achievement, label: 'of sales target' });
    var st = C.topN(rows, 'project_status', 'count');
    Ch.donut($('#exStatus'), { items: st.map(function (x) { return { label: x.label, value: x.value, color: STATUS_COLOR[x.label] }; }), format: function (x) { return nf0.format(x); }, centerLabel: 'transactions', size: 180,
      onClick: function (it) { setFilter('status', it.label); } });
    Ch.ranking($('#exCust'), { items: C.topN(done, 'customer_company', 'total_business', 10), format: short, onClick: function (it) { setFilter('customer', it.label, 'customer'); } });
    Ch.ranking($('#exOwn'), { items: C.topN(done, 'ownership_company', 'total_business', 10), format: short, onClick: function (it) { setFilter('ownership', it.label, 'ownership'); } });
    Ch.ranking($('#exRoute'), { items: C.topN(rows, 'route', 'invoiceEq', 10).map(function (x) { x.sub = x.count + ' transactions'; return x; }), format: function (x) { return num(x) + ' inv'; }, onClick: function (it) { setFilter('route', it.label, 'operations'); } });
    perfDonut($('#exPerf'), rows);
  }

  function growthCell(cur, prevObj) {
    var prev = prevObj ? prevObj.realization : null;
    return deltaChip(prev ? C.growth(cur, prev) : null, false, false, 'Previous: ' + short(prev));
  }
  function salesCombo(host, series, ly) {
    var lines = [{ name: 'Achievement %', values: series.map(function (m) { return m.achievement; }), color: '#34d399', axis: 'right' }];
    if (ly && ly.some(function (m) { return m.realization; })) lines.unshift({ name: 'Fee last year', values: ly.map(function (m) { return m.realization; }), color: '#fbbf24', dashed: true, pulse: false });
    Ch.combo(host, { labels: C.MONTHS,
      bars: [{ name: 'Target', values: series.map(function (m) { return m.target || 0; }), color: '#64748b', ghost: true }, { name: 'Actual fee (DONE)', values: series.map(function (m) { return m.realization; }), color: '#a78bfa' }],
      lines: lines,
      format: axisMoney, formatRight: pctAxis, refLineRight: 100, refLabel: '100% target', rightMin100: true, height: 290 });
  }
  function perfDonut(host, rows) {
    var g = C.topN(rows.filter(function (r) { return r.performance_shipment; }), 'performance_shipment', 'count');
    g.sort(function (a, b) { return C.PERFORMANCE_ORDER.indexOf(a.label) - C.PERFORMANCE_ORDER.indexOf(b.label); });
    Ch.donut(host, { items: g.map(function (x) { return { label: x.label, value: x.value, color: PERF_COLOR[x.label] }; }), format: function (x) { return nf0.format(x); }, centerLabel: 'shipments', size: 180 });
  }

  /* ---------- Sales ---------- */
  function viewSales(v) {
    var rows = achRows(), o = periodOpts(); o.year = S.filters.year;
    var perf = C.performance(rows, S.targets, 'SALES', o);
    var tot = C.performanceTotal(rows, S.targets, 'SALES', o, S.filters.sales || null);
    var done = C.doneRows(C.filterRows(rows, { window: o.window }));
    var series = monthlySeries('SALES', S.filters.sales || null);
    var lbl = periodLabel();
    var pw = prevWin(), prevPerf = {};
    if (pw) C.performance(rows, S.targets, 'SALES', { window: pw }).forEach(function (p) { prevPerf[C.normalizeKey(p.entity)] = p; });
    var salesTotF = function (c) { return C.performanceTotal(c.ach, S.targets, 'SALES', c.opts, S.filters.sales || null); };
    var k = kpiRow([
      { label: 'Sales Target', f: function (c) { return salesTotF(c).target; }, fmt: 'short', icon: 'targets', color: '#64748b', foot: lbl },
      { label: 'Actual Fee (DONE)', f: function (c) { return salesTotF(c).realization; }, fmt: 'short', icon: 'money', color: '#a78bfa', foot: 'Sum of FEE · DONE only', spark: series.map(function (m) { return m.realization; }) },
      { label: 'Achievement', f: function (c) { return salesTotF(c).achievement; }, pp: true, fmt: 'pct', icon: 'trophy', color: BAND_COLOR[tot.band], foot: bandBadge(tot.achievement) + coverNote(tot) },
      { label: 'Remaining Target', value: tot.remaining, fmt: 'short', icon: 'clock', color: '#fbbf24', foot: tot.remaining === 0 ? '<span class="ok-text">Target reached 🎉</span>' : 'To reach 100%' },
      { label: 'Completed Transactions', f: function (c) { return salesTotF(c).doneCount; }, fmt: 'int', icon: 'box', color: '#22d3ee', foot: num(C.invoiceEquivalents(done.filter(function (r) { return !S.filters.sales || C.normalizeKey(r.sales_pic) === C.normalizeKey(S.filters.sales); }))) + ' invoice equivalents' },
      { label: 'Avg Fee / Transaction', f: function (c) { var t = salesTotF(c); return t.doneCount ? t.realization / t.doneCount : null; }, fmt: 'short', icon: 'percent', color: '#f472b6', empty: '—' }
    ], v);
    v.innerHTML = '<div class="toolbar"><span class="muted">Achievement = Σ FEE (DONE) ÷ Σ monthly targets for <b>' + h(lbl) + '</b> · status filter is ignored</span></div>' + k.html +
      '<div class="grid">' +
      '<section class="card span-8" style="--d:40ms"><div class="card-h"><div><h3>Sales ranking</h3><p>Click a salesperson to see transactions</p></div></div><div class="table-wrap"><table class="tbl" id="salesTbl"><thead><tr>' +
      '<th>#</th><th>Sales PIC</th><th class="num">Target</th><th class="num">Actual fee</th><th>Achievement</th>' + (pw ? '<th>Fee growth</th>' : '') + '<th class="num">Remaining</th><th class="num">DONE</th><th class="num">Inv. eq.</th></tr></thead><tbody>' +
      perf.map(function (p, i) {
        var w = p.achievement === null ? 0 : Math.min(100, p.achievement);
        return '<tr class="clickable" data-sales="' + h(p.entity) + '" style="animation-delay:' + (i * 40) + 'ms"><td>' + p.rank + '</td><td><b>' + h(p.entity) + '</b></td><td class="num" title="' + h(money(p.target)) + '">' + short(p.target) + '</td><td class="num" title="' + h(money(p.realization)) + '">' + short(p.realization) + '</td>' +
          '<td><span class="progress"><i style="width:' + w + '%;background:' + BAND_COLOR[p.band] + '"></i></span>' + bandBadge(p.achievement) + '</td>' + (pw ? '<td>' + growthCell(p.realization, prevPerf[C.normalizeKey(p.entity)]) + '</td>' : '') +
          '<td class="num" title="' + h(money(p.remaining)) + '">' + short(p.remaining) + '</td><td class="num">' + p.doneCount + '</td><td class="num">' + num(p.invoiceEq) + '</td></tr>';
      }).join('') + (perf.length ? '' : '<tr><td colspan="8" class="empty">No sales data in this period</td></tr>') + '</tbody></table></div></section>' +
      '<section class="card span-4" style="--d:80ms"><div class="card-h"><div><h3>' + h(S.filters.sales || 'Team') + ' achievement</h3><p>' + h(lbl) + '</p></div>' + bandBadge(tot.achievement) + '</div><div class="chart gauge-host" id="slGauge"></div><div id="slPulse"></div></section>' +
      card('slCombo', 'Monthly target vs actual fee', (S.filters.sales ? h(S.filters.sales) : 'All sales') + ' · ' + o.year, 8, '', 120) +
      card('slShare', 'Fee contribution', 'Share of DONE fee in period', 4, '', 160) +
      card('slHeat', 'Achievement heatmap', 'Monthly achievement % by salesperson · ' + o.year, 12, '', 200) +
      card('slTrend', 'Achievement trend by salesperson', 'Monthly achievement % · dashed line = 100%', 12, '', 240) +
      '</div>';
    k.mount();
    $$('#salesTbl tr[data-sales]').forEach(function (tr) { tr.addEventListener('click', function () { S.filters.sales = tr.getAttribute('data-sales'); S.tx.page = 1; go('transactions'); }); });
    Ch.gauge($('#slGauge'), { value: tot.achievement, label: 'of target' });
    Ch.equalizer($('#slPulse'), { values: series.map(function (m) { return m.realization; }), labels: C.MONTHS });
    salesCombo($('#slCombo'), series, monthlySeries('SALES', S.filters.sales || null, o.year - 1));
    Ch.donut($('#slShare'), { items: perf.filter(function (p) { return p.realization > 0; }).map(function (p) { return { label: p.entity, value: p.realization }; }), format: short, centerLabel: 'DONE fee', size: 180,
      onClick: function (it) { setFilter('sales', it.label); } });
    var people = distinct('sales_pic', rows.filter(function (r) { return r.year === o.year; }));
    S.targets.forEach(function (t) { if (t.target_type === 'SALES' && t.year === o.year && people.indexOf(t.entity) < 0) people.push(t.entity); });
    Ch.heat($('#slHeat'), { cols: C.MONTHS, rows: people.map(function (p) { return { label: p, values: C.monthly(rows, S.targets, 'SALES', o.year, p).map(function (m) { return m.achievement; }) }; }), format: pct });
    var lines = people.slice(0, 8).map(function (p, i) { return { name: p, values: C.monthly(rows, S.targets, 'SALES', o.year, p).map(function (m) { return m.achievement; }), color: Ch.PALETTE[i], axis: 'left', pulse: false }; });
    Ch.combo($('#slTrend'), { labels: C.MONTHS, bars: [], lines: lines.concat([{ name: '100% target', values: C.MONTHS.map(function () { return 100; }), color: '#fbbf24', dashed: true }]), format: pctAxis, height: 300 });
  }

  /* ---------- Ownership & Customer (shared template) ---------- */
  function viewParty(v, type) {
    var isOwn = type === 'OWNERSHIP', field = C.ENTITY_FIELD[type], fkey = isOwn ? 'ownership' : 'customer';
    var rows = achRows(), o = periodOpts(), inPeriod = C.filterRows(rows, { window: o.window });
    var ent = S.filters[fkey] || null, pw = prevWin(), prevPerf = {};
    if (pw) C.performance(rows, S.targets, type, { window: pw }).forEach(function (p) { prevPerf[C.normalizeKey(p.entity)] = p; });
    var totF = function (c) { return C.performanceTotal(c.ach, S.targets, type, c.opts, ent); };
    var inF = function (c) { return C.filterRows(c.ach, { window: c.win }); };
    var done = C.doneRows(inPeriod), perf = C.performance(rows, S.targets, type, o);
    var tot = C.performanceTotal(rows, S.targets, type, o, S.filters[fkey] || null);
    var withTarget = perf.filter(function (p) { return p.target !== null; }).length;
    var series = monthlySeries(type, S.filters[fkey] || null);
    var conc = C.concentration(done, field, 'total_business', 5);
    var k = kpiRow([
      { label: (isOwn ? 'Ownership' : 'Customer') + ' Companies', f: function (c) { var g = C.groupBy(inF(c), field); return Object.keys(g).length; }, fmt: 'int', icon: isOwn ? 'ownership' : 'customer', color: '#22d3ee', foot: 'Active in period' },
      { label: 'Business Handled (DONE)', f: function (c) { return totF(c).realization; }, fmt: 'short', icon: 'ship', color: '#a78bfa', foot: 'Realization basis: TOTAL BUSINESS', spark: series.map(function (m) { return m.realization; }) },
      { label: 'Target Achievement', f: function (c) { return totF(c).achievement; }, pp: true, fmt: 'pct', icon: 'trophy', color: BAND_COLOR[tot.band], foot: tot.target === null ? 'Targets not set yet — add in Target Management' : 'vs target ' + short(tot.target) + coverNote(tot) },
      { label: 'Completed Shipments', f: function (c) { return C.invoiceEquivalents(C.doneRows(inF(c)).filter(function (r) { return !ent || C.normalizeKey(r[field]) === C.normalizeKey(ent); })); }, fmt: 'num', icon: 'box', color: '#34d399', foot: 'DONE invoice equivalents' },
      isOwn ? { label: 'Avg Total Stay', f: function (c) { return C.average(inF(c), 'total_stay'); }, inverse: true, fmt: 'days', icon: 'clock', color: '#fbbf24', foot: 'Lower is better' }
        : { label: 'Top-5 Concentration', f: function (c) { return C.concentration(C.doneRows(inF(c)), field, 'total_business', 5); }, pp: true, inverse: true, fmt: 'pct', icon: 'percent', color: '#fbbf24', foot: 'Share of DONE business from top 5 customers' },
      { label: 'Target Coverage', value: withTarget, fmt: 'int', icon: 'targets', color: '#f472b6', foot: 'of ' + perf.length + ' companies have targets' }
    ], v);
    v.innerHTML = k.html + '<div class="grid">' +
      card('pRank', 'Top 10 by business handled', 'DONE TOTAL BUSINESS · marker = target · click to focus', 5, '', 40) +
      card('pMonthly', 'Monthly business handled' + (S.filters[fkey] ? ' · ' + S.filters[fkey] : ''), 'DONE projects · target bars appear when targets exist', 7, '', 80) +
      '<section class="card span-12" style="--d:120ms"><div class="card-h"><div><h3>' + (isOwn ? 'Ownership' : 'Customer') + ' performance table</h3><p>' + h(periodLabel()) + ' · achievement shows <b>Not Set</b> until targets are entered</p></div>' +
      '<button class="btn sm" id="pExport">' + ic('download') + 'Export CSV</button></div><div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Company</th><th class="num">Target</th><th class="num">Business (DONE)</th>' + (pw ? '<th>Growth</th>' : '') + '<th>Achievement</th><th class="num">DONE</th><th class="num">Inv. eq.</th>' +
      (policy().seeFee ? '<th class="num">Fee</th>' : '') + '<th class="num">Avg stay</th><th class="num">Demurrage</th></tr></thead><tbody id="pBody"></tbody></table></div></section>' +
      card('pStay', isOwn ? 'Average total stay by ownership' : 'Customer activity', isOwn ? 'Days (STAY POL + STAY POD) · lower is better' : 'Transactions in period (all statuses)', 6, '', 160) +
      card('pShare', 'Business share', 'Top 5 vs others · DONE TOTAL BUSINESS', 6, '', 200) +
      (isOwn ? '' : card('pRoutes', 'Route mix' + (S.filters.customer ? ' · ' + S.filters.customer : ''), 'Invoice equivalents by route', 12, '', 240)) +
      '</div>';
    k.mount();
    var top = perf.slice(0, 10);
    Ch.ranking($('#pRank'), { items: top.map(function (p) {
      return { label: p.entity, value: p.realization, badge: bandBadge(p.achievement), marker: p.target ? Math.min(100, p.target / Math.max(top[0].realization, p.target) * 100) : null,
        sub: p.doneCount + ' DONE · ' + num(p.invoiceEq) + ' inv. eq.' };
    }), max: Math.max.apply(null, top.map(function (p) { return Math.max(p.realization, p.target || 0); }).concat([1])), format: short, onClick: function (it) { setFilter(fkey, it.label); } });
    var hasT = series.some(function (m) { return m.target; });
    Ch.combo($('#pMonthly'), { labels: C.MONTHS, bars: (hasT ? [{ name: 'Target', values: series.map(function (m) { return m.target || 0; }), color: '#64748b', ghost: true }] : []).concat([{ name: 'Business handled', values: series.map(function (m) { return m.realization; }), color: isOwn ? '#22d3ee' : '#f472b6' }]),
      lines: [{ name: 'Business last year', values: monthlySeries(type, ent, S.filters.year - 1).map(function (m) { return m.realization; }), color: '#fbbf24', dashed: true, pulse: false }]
        .concat(hasT ? [{ name: 'Achievement %', values: series.map(function (m) { return m.achievement; }), color: '#34d399', axis: 'right' }] : [{ name: 'Transactions', values: series.map(function (m) { return m.transactions; }), color: '#60a5fa', axis: 'right' }]),
      format: axisMoney, formatRight: hasT ? pctAxis : function (x) { return Math.round(x); }, refLineRight: hasT ? 100 : undefined, refLabel: '100%', height: 290 });
    var body = $('#pBody');
    body.innerHTML = perf.map(function (p, i) {
      var pr = inPeriod.filter(function (r) { return C.normalizeKey(r[field]) === C.normalizeKey(p.entity); });
      var w = p.achievement === null ? 0 : Math.min(100, p.achievement);
      return '<tr class="clickable" data-e="' + h(p.entity) + '" style="animation-delay:' + (i * 25) + 'ms"><td>' + p.rank + '</td><td><b>' + h(p.entity) + '</b></td><td class="num" title="' + h(money(p.target)) + '">' + short(p.target) + '</td><td class="num" title="' + h(money(p.realization)) + '">' + short(p.realization) + '</td>' +
        (pw ? '<td>' + growthCell(p.realization, prevPerf[C.normalizeKey(p.entity)]) + '</td>' : '') +
        '<td>' + (p.achievement === null ? '' : '<span class="progress"><i style="width:' + w + '%;background:' + BAND_COLOR[p.band] + '"></i></span>') + bandBadge(p.achievement) + '</td><td class="num">' + p.doneCount + '</td><td class="num">' + num(p.invoiceEq) + '</td>' +
        (policy().seeFee ? '<td class="num">' + short(p.fee) + '</td>' : '') + '<td class="num">' + days(C.average(pr, 'total_stay')) + '</td><td class="num">' + short(C.sum(pr, 'demurrage')) + '</td></tr>';
    }).join('') || '<tr><td colspan="11" class="empty">No data</td></tr>';
    $$('tr[data-e]', body).forEach(function (tr) { tr.addEventListener('click', function () { S.filters[fkey] = tr.getAttribute('data-e'); S.tx.page = 1; go('transactions'); }); });
    $('#pExport').addEventListener('click', function () {
      download(type.toLowerCase() + '-performance-' + o.year + '.csv', C.toCSV(perf, [{ key: 'rank', label: 'Rank' }, { key: 'entity', label: 'Company' }, { key: 'target', label: 'Target' },
        { key: 'realization', label: 'Business (DONE)' }, { key: 'achievement', label: 'Achievement %' }, { key: 'doneCount', label: 'DONE' }, { key: 'invoiceEq', label: 'Invoice eq.' }]));
    });
    if (isOwn) {
      var stay = Object.keys(C.groupBy(inPeriod, field)).map(function (k2) {
        var g = inPeriod.filter(function (r) { return (C.normalizeText(r[field]) || '(Not set)') === k2; });
        return { label: k2, value: C.average(g, 'total_stay') || 0, sub: g.length + ' transactions', color: (C.average(g, 'total_stay') || 0) <= 10 ? '#34d399' : '#fb7185' };
      }).filter(function (x) { return x.value > 0; }).sort(function (a, b) { return a.value - b.value; }).slice(0, 10);
      Ch.ranking($('#pStay'), { items: stay, format: days });
    } else {
      Ch.ranking($('#pStay'), { items: C.topN(inPeriod, field, 'count', 10).map(function (x) { x.sub = num(C.invoiceEquivalents(inPeriod.filter(function (r) { return r[field] === x.label; }))) + ' inv. eq.'; return x; }), format: function (x) { return nf0.format(x) + ' tx'; } });
      Ch.ranking($('#pRoutes'), { items: C.topN(S.filters.customer ? inPeriod.filter(function (r) { return C.normalizeKey(r.customer_company) === C.normalizeKey(S.filters.customer); }) : inPeriod, 'route', 'invoiceEq', 10), format: function (x) { return num(x) + ' inv'; } });
    }
    var shares = C.topN(done, field, 'total_business');
    var items = shares.slice(0, 5).map(function (x) { return { label: x.label, value: x.value }; });
    var rest = shares.slice(5).reduce(function (s, x) { return s + x.value; }, 0);
    if (rest > 0) items.push({ label: 'Others (' + (shares.length - 5) + ')', value: rest, color: '#475569' });
    Ch.donut($('#pShare'), { items: items, format: short, centerLabel: 'DONE business', size: 190, onClick: function (it) { if (it.label.indexOf('Others') !== 0) setFilter(fkey, it.label); } });
  }

  /* ---------- Operations ---------- */
  function viewOperations(v) {
    var rows = scoped(), yr = yearRows();
    var cnt = function (c, list) { return c.rows.filter(function (r) { return list.indexOf(r.project_status) >= 0; }).length; };
    var by = function (s) { return rows.filter(function (r) { return r.project_status === s; }); };
    var k = kpiRow([
      { label: 'Transactions', f: function (c) { return c.rows.length; }, fmt: 'int', icon: 'box', color: '#22d3ee', foot: 'Records in filter' },
      { label: 'Invoice Equivalents', f: function (c) { return C.invoiceEquivalents(c.rows); }, fmt: 'num', icon: 'transactions', color: '#a78bfa', foot: 'Σ NUMBER OF SHIPMENT (0.5 + 0.5 = 1)' },
      { label: 'DONE', f: function (c) { return cnt(c, ['DONE']); }, fmt: 'int', icon: 'trophy', color: '#34d399', foot: num(C.invoiceEquivalents(by('DONE'))) + ' invoice eq.' },
      { label: 'On Going / Pending', f: function (c) { return cnt(c, ['ON GOING', 'PENDING']); }, fmt: 'int', icon: 'clock', color: '#60a5fa', foot: 'In progress' },
      { label: 'Cancel / Bad Debt Risk', f: function (c) { return cnt(c, ['CANCEL', 'POTENSI BAD DEBT']); }, inverse: true, fmt: 'int', icon: 'alert', color: '#fb7185', foot: by('POTENSI BAD DEBT').length + ' potential bad debt' },
      { label: 'Total DF', f: function (c) { return C.sum(c.rows, 'deadweight_df'); }, fmt: 'int', icon: 'ship', color: '#fbbf24', foot: 'Deadweight handled' },
      { label: 'Avg Total Stay', f: function (c) { return C.average(c.rows, 'total_stay'); }, inverse: true, fmt: 'days', icon: 'anchor', color: '#f472b6', foot: 'Days at POL + POD' }
    ], v);
    var issues = rows.filter(function (r) { return C.normalizeText(r.issue); });
    v.innerHTML = k.html + '<div class="grid">' +
      card('opMonthly', 'Shipments by month', 'Invoice equivalents stacked by status · ' + S.filters.year, 8, '', 40) +
      card('opPerf', 'Performance distribution', '0–8 Very Good · 9 Good · 10 Average Highest · else Under Performance', 4, '', 80) +
      card('opRoute', 'Top 10 routes', 'Invoice equivalents', 4, '', 120) + card('opPol', 'Top 10 POL', 'Port of loading', 4, '', 160) + card('opPod', 'Top 10 POD', 'Port of discharge', 4, '', 200) +
      card('opStay', 'Average stay by route', 'Days · lower is better', 6, '', 240) +
      '<section class="card span-6" style="--d:280ms"><div class="card-h"><div><h3>Open issues</h3><p>' + issues.length + ' transactions with an ISSUE note</p></div></div><div class="table-wrap" style="max-height:340px"><table class="tbl"><thead><tr><th>No</th><th>Period</th><th>Vessel</th><th>Status</th><th>Issue</th></tr></thead><tbody>' +
      (issues.slice(0, 50).map(function (r) { return '<tr class="clickable" data-id="' + h(r.id) + '"><td>' + h(r.transaction_number) + '</td><td>' + monthName(r.month) + '</td><td>' + h(r.vessel_name) + '</td><td>' + statusBadge(r.project_status) + '</td><td class="wrap">' + h(r.issue) + '</td></tr>'; }).join('') ||
        '<tr><td colspan="5" class="empty">No issues 🎉</td></tr>') + '</tbody></table></div></section></div>';
    k.mount();
    var statuses = C.STATUSES.filter(function (s) { return yr.some(function (r) { return r.project_status === s; }); });
    Ch.combo($('#opMonthly'), { labels: C.MONTHS, stacked: true, bars: statuses.map(function (s) {
      return { name: s, color: STATUS_COLOR[s], values: C.MONTHS.map(function (_, i) { return C.invoiceEquivalents(yr.filter(function (r) { return r.month === i + 1 && r.project_status === s; })); }) };
    }), lines: [], format: function (x) { return num(x); }, height: 290 });
    perfDonut($('#opPerf'), rows);
    var invFmt = function (x) { return num(x) + ' inv'; };
    Ch.ranking($('#opRoute'), { items: C.topN(rows, 'route', 'invoiceEq', 10), format: invFmt, onClick: function (it) { setFilter('route', it.label); } });
    Ch.ranking($('#opPol'), { items: C.topN(rows, 'pol', 'invoiceEq', 10), format: invFmt });
    Ch.ranking($('#opPod'), { items: C.topN(rows, 'pod', 'invoiceEq', 10), format: invFmt });
    var g = C.groupBy(rows.filter(function (r) { return C.isNum(r.total_stay); }), 'route');
    Ch.ranking($('#opStay'), { items: Object.keys(g).map(function (k2) { var a = C.average(g[k2], 'total_stay'); return { label: k2, value: a, sub: g[k2].length + ' shipments', color: a <= 10 ? '#34d399' : '#fb7185' }; })
      .sort(function (a, b) { return a.value - b.value; }).slice(0, 10), format: days });
    $$('#view tr[data-id]').forEach(function (tr) { tr.addEventListener('click', function () { openTx(tr.getAttribute('data-id')); }); });
  }

  /* ---------- Financial ---------- */
  function viewFinancial(v) {
    var all = scoped(), rows = S.finBasis === 'done' ? C.doneRows(all) : all;
    var series = C.MONTHS.map(function (_, i) {
      var r = rowsIn([C.ym(S.filters.year, i + 1)]);
      if (S.finBasis === 'done') r = C.doneRows(r);
      return { business: C.sum(r, 'total_business'), fee: C.sum(r, 'fee'), rate: C.effectiveFeeRate(r), dem: C.sum(r, 'demurrage') };
    });
    var unpaid = C.doneRows(all).filter(function (r) { return r.payment_fee_status !== 'YES'; });
    var base = function (c) { return S.finBasis === 'done' ? c.done : c.rows; };
    var basis = '<div class="seg-ctl" role="group" aria-label="Basis"><button type="button" data-b="done" class="' + (S.finBasis === 'done' ? 'on' : '') + '">DONE only</button><button type="button" data-b="all" class="' + (S.finBasis === 'all' ? 'on' : '') + '">All statuses</button></div>';
    var k = kpiRow([
      { label: 'Business Handled', f: function (c) { return C.sum(base(c), 'total_business'); }, fmt: 'short', icon: 'ship', color: '#22d3ee', foot: S.finBasis === 'done' ? 'DONE only' : 'All statuses in filter', spark: series.map(function (m) { return m.business; }) },
      { label: 'Trader Fee', f: function (c) { return C.sum(base(c), 'fee'); }, fmt: 'short', icon: 'money', color: '#a78bfa', foot: 'Company fee income', spark: series.map(function (m) { return m.fee; }) },
      { label: 'Effective Fee Rate', f: function (c) { return C.effectiveFeeRate(base(c)); }, pp: true, fmt: 'pct', icon: 'percent', color: '#f472b6', foot: 'FEE ÷ TOTAL BUSINESS · not a profit margin' },
      { label: 'Avg Fee / Transaction', f: function (c) { var b = base(c); return b.length ? C.sum(b, 'fee') / b.length : null; }, fmt: 'short', icon: 'box', color: '#34d399', empty: '—' },
      { label: 'Fee Not Yet Paid', f: function (c) { return C.sum(c.done.filter(function (r) { return r.payment_fee_status !== 'YES'; }), 'fee'); }, inverse: true, fmt: 'short', icon: 'alert', color: '#fbbf24', foot: unpaid.length + ' DONE transactions with PAYMENT FEE ≠ YES' },
      { label: 'Demurrage', f: function (c) { return C.sum(base(c), 'demurrage'); }, inverse: true, fmt: 'short', icon: 'anchor', color: '#fb7185', foot: 'Recorded demurrage amounts' }
    ], v);
    v.innerHTML = '<div class="toolbar">' + basis + '<span class="muted">Sales, ownership and customer views share the same transactions — never add their totals together.</span></div>' + k.html + '<div class="grid">' +
      card('fnMain', 'Business handled vs trader fee', 'Bars = TOTAL BUSINESS (left) · line = FEE (right)', 8, '', 40) +
      card('fnPay', 'Fee payment status', 'DONE transactions by PAYMENT FEE', 4, '', 80) +
      card('fnRate', 'Effective fee rate by month', 'FEE ÷ TOTAL BUSINESS × 100', 6, '', 120) +
      card('fnDem', 'Demurrage by route', 'Recorded demurrage', 6, '', 160) +
      card('fnSales', 'Fee by sales PIC', '', 4, '', 200) + card('fnCust', 'Fee by customer', '', 4, '', 240) + card('fnOwn', 'Fee by ownership', '', 4, '', 280) + '</div>';
    k.mount();
    $$('[data-b]', v).forEach(function (b) { b.addEventListener('click', function () { S.finBasis = b.getAttribute('data-b'); renderPage(); }); });
    Ch.combo($('#fnMain'), { labels: C.MONTHS, bars: [{ name: 'Business handled', values: series.map(function (m) { return m.business; }), color: '#22d3ee' }],
      lines: [{ name: 'Trader fee', values: series.map(function (m) { return m.fee; }), color: '#a78bfa', axis: 'right', area: true }], format: axisMoney, formatRight: axisMoney, height: 290 });
    var pay = C.topN(C.doneRows(all), 'payment_fee_status', 'fee');
    Ch.donut($('#fnPay'), { items: pay.map(function (x) { return { label: x.label === 'YES' ? 'Paid (YES)' : x.label, value: x.value, color: x.label === 'YES' ? '#34d399' : '#fbbf24' }; }), format: short, centerLabel: 'DONE fee', size: 180 });
    Ch.combo($('#fnRate'), { labels: C.MONTHS, bars: [], lines: [{ name: 'Effective fee rate', values: series.map(function (m) { return m.rate; }), color: '#f472b6', area: true }], format: function (x) { return x.toFixed(1) + '%'; }, height: 250 });
    Ch.ranking($('#fnDem'), { items: C.topN(rows, 'route', 'demurrage', 8).filter(function (x) { return x.value > 0; }), format: short });
    Ch.ranking($('#fnSales'), { items: C.topN(rows, 'sales_pic', 'fee', 8), format: short, onClick: function (it) { setFilter('sales', it.label, 'sales'); } });
    Ch.ranking($('#fnCust'), { items: C.topN(rows, 'customer_company', 'fee', 8), format: short, onClick: function (it) { setFilter('customer', it.label, 'customer'); } });
    Ch.ranking($('#fnOwn'), { items: C.topN(rows, 'ownership_company', 'fee', 8), format: short, onClick: function (it) { setFilter('ownership', it.label, 'ownership'); } });
  }

  /* ================= TRANSACTIONS ================= */
  var TX_COLS = [
    { key: 'transaction_number', label: 'No' }, { key: 'month', label: 'Period', f: function (r) { return monthName(r.month) + ' ' + r.year; } },
    { key: 'sales_pic', label: 'Sales PIC' }, { key: 'vessel_name', label: 'Vessel' }, { key: 'route', label: 'Route' },
    { key: 'ownership_company', label: 'Ownership' }, { key: 'customer_company', label: 'Customer' },
    { key: 'number_of_shipment', label: 'Inv. eq.', num: true, f: function (r) { return num(r.number_of_shipment); } },
    { key: 'fee', label: 'Fee', num: true, fee: true, f: function (r) { return money(r.fee); } },
    { key: 'total_business', label: 'Total business', num: true, f: function (r) { return money(r.total_business); } },
    { key: 'project_status', label: 'Status', f: function (r) { return statusBadge(r.project_status); }, html: true },
    { key: 'payment_fee_status', label: 'Payment', fee: true }, { key: 'total_stay', label: 'Stay', num: true, f: function (r) { return days(r.total_stay); } },
    { key: 'performance_shipment', label: 'Performance' }
  ];
  function viewTransactions(v) {
    var p = policy(), rows = scoped({ search: S.tx.search });
    var cols = TX_COLS.filter(function (c) { return !c.fee || p.seeFee; });
    rows.sort(function (a, b) {
      var x = a[S.tx.sort], y = b[S.tx.sort];
      if (S.tx.sort === 'month') { x = a.year * 100 + a.month; y = b.year * 100 + b.month; }
      if (x === y) return String(b.transaction_number).localeCompare(String(a.transaction_number)) * S.tx.dir;
      if (x === null || x === undefined) return 1; if (y === null || y === undefined) return -1;
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * S.tx.dir;
    });
    var pages = Math.max(1, Math.ceil(rows.length / S.tx.size)); S.tx.page = Math.min(S.tx.page, pages);
    var slice = rows.slice((S.tx.page - 1) * S.tx.size, S.tx.page * S.tx.size);
    var done = C.doneRows(rows);
    var actions = p.edit !== 'NONE' || p.remove;
    v.innerHTML = '<div class="toolbar"><input class="inp" type="search" id="txSearch" placeholder="Search vessel, company, route, issue…" value="' + h(S.tx.search) + '" aria-label="Search transactions">' +
      (p.create ? '<button class="btn primary" id="txAdd">' + ic('plus') + 'Add transaction</button>' : '') +
      (p.exportData ? '<button class="btn" id="txExport">' + ic('download') + 'Export CSV</button>' : '') +
      '<span class="muted">' + rows.length + ' rows · ' + num(C.invoiceEquivalents(rows)) + ' invoice eq. · DONE business ' + short(C.sum(done, 'total_business')) + (p.seeFee ? ' · DONE fee ' + short(C.sum(done, 'fee')) : '') + '</span></div>' +
      '<div class="card" style="padding:0"><div class="table-wrap"><table class="tbl" id="txTbl"><thead><tr>' + cols.map(function (c) {
        return '<th data-sort="' + c.key + '" class="' + (c.num ? 'num ' : '') + (S.tx.sort === c.key ? 'sorted' + (S.tx.dir > 0 ? ' asc' : '') : '') + '" scope="col" tabindex="0">' + h(c.label) + '</th>';
      }).join('') + (actions ? '<th scope="col">Actions</th>' : '') + '</tr></thead><tbody>' + slice.map(function (r, i) {
        return '<tr class="clickable" data-id="' + h(r.id) + '" tabindex="0" style="animation-delay:' + Math.min(i * 15, 300) + 'ms">' + cols.map(function (c) {
          var val = c.f ? c.f(r) : r[c.key];
          return '<td class="' + (c.num ? 'num' : '') + '">' + (c.html ? val : h(val === null || val === undefined || val === '' ? '—' : val)) + '</td>';
        }).join('') + (actions ? '<td style="white-space:nowrap">' + (p.edit !== 'NONE' ? '<button class="btn sm" data-edit>Edit</button> ' : '') +
          (p.remove ? '<button class="btn sm danger" data-del>Delete</button>' : '') + '</td>' : '') + '</tr>';
      }).join('') + (slice.length ? '' : '<tr><td colspan="' + (cols.length + (actions ? 1 : 0)) + '" class="empty">No transactions match the filters</td></tr>') + '</tbody></table></div></div>' +
      '<div class="pager"><span>Page ' + S.tx.page + ' of ' + pages + '</span><span><select class="inp" id="txSize" style="width:auto;display:inline-block">' + opts([10, 25, 50, 100], S.tx.size) + '</select> ' +
      '<button class="btn sm" id="txPrev"' + (S.tx.page <= 1 ? ' disabled' : '') + '>‹ Prev</button> <button class="btn sm" id="txNext"' + (S.tx.page >= pages ? ' disabled' : '') + '>Next ›</button></span></div>';
    var sTimer;
    $('#txSearch').addEventListener('input', function () { var val = this.value; clearTimeout(sTimer); sTimer = setTimeout(function () { S.tx.search = val; S.tx.page = 1; viewTransactions(v); var i = $('#txSearch'); i.focus(); i.setSelectionRange(val.length, val.length); }, 250); });
    $$('th[data-sort]', v).forEach(function (th) {
      function sort() { var k2 = th.getAttribute('data-sort'); if (S.tx.sort === k2) S.tx.dir *= -1; else { S.tx.sort = k2; S.tx.dir = 1; } viewTransactions(v); }
      th.addEventListener('click', sort); th.addEventListener('keydown', function (e) { if (e.key === 'Enter') sort(); });
    });
    $$('tr[data-id]', v).forEach(function (tr) {
      tr.addEventListener('click', function (e) {
        var id = tr.getAttribute('data-id');
        if (e.target.closest('[data-del]')) return deleteTx(S.rows.filter(function (x) { return x.id === id; })[0]);
        openTx(id);
      });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target === tr) { e.preventDefault(); openTx(tr.getAttribute('data-id')); } });
    });
    $('#txSize').addEventListener('change', function () { S.tx.size = Number(this.value); S.tx.page = 1; viewTransactions(v); });
    $('#txPrev').addEventListener('click', function () { S.tx.page--; viewTransactions(v); });
    $('#txNext').addEventListener('click', function () { S.tx.page++; viewTransactions(v); });
    if ($('#txAdd')) $('#txAdd').addEventListener('click', function () { openTx(null); });
    if ($('#txExport')) $('#txExport').addEventListener('click', function () {
      var exp = SBSCore.TX_FIELDS.filter(function (f) { return p.seeFee || (f !== 'fee' && f !== 'payment_fee_status'); }).map(function (f) { return { key: f, label: f.toUpperCase().replace(/_/g, ' ') }; });
      download('transactions-' + S.filters.year + '.csv', C.toCSV(rows, exp));
    });
  }

  var FORM = [
    ['Identity', [['transaction_number', 'Transaction no.', 'text'], ['year', 'Year', 'number'], ['month', 'Month', 'month'], ['number_of_shipment', 'Number of shipment', 'number', '0.5 = split invoice'], ['invoice_group_id', 'Invoice group (split link)', 'text'], ['sales_pic', 'Sales PIC', 'list:sales_pic']]],
    ['Vessel & route', [['vessel_name', 'Vessel name', 'text'], ['vessel_size', 'Size', 'number'], ['deadweight_df', 'DF', 'number'], ['route', 'Route', 'list:route'], ['pol', 'POL', 'list:pol'], ['pod', 'POD', 'list:pod']]],
    ['Parties', [['ownership_company', 'Ownership company', 'list:ownership_company'], ['ownership_name', 'Ownership name', 'text'], ['customer_company', 'Customer company', 'list:customer_company'], ['customer_name', 'Customer name', 'text']]],
    ['Commercial', [['freight_description', 'Freight description', 'text'], ['freight_rate', 'Freight rate', 'number'], ['total_business', 'Total business', 'number', 'Default = freight rate × DF'], ['fee', 'Fee', 'number', 'Sales realization'], ['payment_fee_status', 'Payment fee', 'select:YES,NO,CANCEL,POTENSI BAD DEBT']]],
    ['Status & operations', [['project_status', 'Project status', 'select:' + C.STATUSES.join(',')], ['prorate', 'Prorate', 'text'], ['demurrage', 'Demurrage', 'number'], ['demurrage_note', 'Demurrage note', 'text'], ['stay_pol', 'Stay POL (days)', 'number'], ['stay_pod', 'Stay POD (days)', 'number'], ['total_stay', 'Total stay', 'number', 'Auto = POL + POD'], ['performance_shipment', 'Performance', 'select:,' + C.PERFORMANCE_ORDER.join(',')]]],
    ['Notes', [['issue', 'Issue', 'textarea'], ['notes', 'Keterangan / notes', 'textarea']]]
  ];
  function fieldEditable(f, existing) {
    var p = policy();
    if (existing && p.edit === 'NONE') return false;
    if (!existing && !p.create) return false;
    if ((f === 'fee' || f === 'payment_fee_status') && !p.seeFee) return false;
    if (f === 'sales_pic' && p.scope === 'OWN') return false;
    if (existing && p.edit === 'OPERATIONAL') return (p.operationalFields || []).indexOf(f) >= 0;
    return true;
  }
  var SUGGEST_FIELDS = ['invoice_group_id', 'sales_pic', 'vessel_name', 'route', 'pol', 'pod', 'ownership_company', 'ownership_name',
    'customer_company', 'customer_name', 'freight_description', 'prorate', 'demurrage_note'];

  /** Enter moves to the next field. On suggest fields it first takes the highlighted existing value. */
  function entryAssist(form) {
    var box = null, input = null, items = [], active = 0;
    function close() {
      if (box) box.remove();
      if (input) { input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
      box = null; items = [];
    }
    function values(name) { return S.rows.map(function (r) { return r[name]; }); }
    function highlight() {
      $$('[role="option"]', box).forEach(function (o, i) { o.setAttribute('aria-selected', String(i === active)); });
      input.setAttribute('aria-activedescendant', 'acOpt' + active);
    }
    function open(el) {
      close(); input = el;
      items = C.suggest(values(el.name), el.value);
      if (!items.length || (items.length === 1 && items[0] === el.value)) { items = []; return; }
      active = 0;
      box = document.createElement('div'); box.className = 'ac'; box.id = 'acList'; box.setAttribute('role', 'listbox');
      box.innerHTML = items.map(function (t, i) { return '<div role="option" id="acOpt' + i + '" data-i="' + i + '">' + h(t) + '</div>'; }).join('') +
        '<small>Enter: use · Tab: keep what you typed</small>';
      box.addEventListener('mousedown', function (e) { e.preventDefault(); });
      box.addEventListener('click', function (e) {
        e.preventDefault();
        var o = e.target.closest('[data-i]'); if (o) { pick(Number(o.getAttribute('data-i'))); next(input); }
      });
      el.parentNode.appendChild(box);
      el.setAttribute('aria-expanded', 'true'); highlight();
    }
    function pick(i) { input.value = items[i]; close(); }
    function next(el) {
      var all = $$('input[name], select[name], textarea[name]', form).filter(function (x) { return !x.disabled; });
      var target = all[all.indexOf(el) + 1] || $('#txSave');
      if (target) target.focus();
    }
    $$('input[name]', form).forEach(function (el) {
      if (SUGGEST_FIELDS.indexOf(el.name) < 0) return;
      el.setAttribute('role', 'combobox'); el.setAttribute('aria-autocomplete', 'list'); el.setAttribute('aria-expanded', 'false');
    });
    form.addEventListener('input', function (e) { if (e.target.getAttribute('role') === 'combobox') open(e.target); });
    form.addEventListener('focusout', function (e) {
      if (e.target !== input) return;
      // Same text in different capitals: keep one spelling.
      var same = C.suggest(values(input.name), input.value, 1)[0];
      if (same && C.normalizeKey(same) === C.normalizeKey(input.value)) input.value = same;
      close();
    });
    form.addEventListener('keydown', function (e) {
      var el = e.target, isOpen = box && el === input;
      if (isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; highlight();
      } else if (isOpen && e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); close();
      } else if (e.key === 'Enter' && el.tagName !== 'TEXTAREA' && !e.isComposing) {
        e.preventDefault(); if (isOpen) pick(active); next(el);
      }
    });
  }

  function deleteTx(r) {
    if (!confirm('Delete transaction ' + r.transaction_number + '? It will be removed from all dashboards (soft delete, kept in audit log).')) return;
    A.deleteTransaction(r.id, r.version).then(function () { S.rows = S.rows.filter(function (x) { return x.id !== r.id; }); closeModal(); toast('Deleted', 'ok'); renderPage(); })
      .catch(function (e) { toast(errMsg(e), 'error'); });
  }

  function openTx(id, preset) {
    var r = id ? S.rows.filter(function (x) { return x.id === id; })[0] : null;
    if (id && !r) return toast('Transaction not found', 'error');
    var p = policy(), editableAny = r ? p.edit !== 'NONE' : p.create;
    var base = r || preset || { year: S.filters.year, month: S.filters.monthTo, number_of_shipment: 1, project_status: 'ON GOING', sales_pic: p.scope === 'OWN' ? S.me.sales_pic : '', payment_fee_status: 'NO' };
    var body = FORM.map(function (sec) {
      return '<div class="form-sec">' + sec[0] + '</div>' + sec[1].map(function (fd) {
        var f = fd[0], type = fd[2], val = base[f] === null || base[f] === undefined ? '' : base[f], ro = !fieldEditable(f, r) ? ' disabled' : '', input;
        if (f === 'fee' && !p.seeFee) val = '';
        if (type === 'month') input = '<select class="inp" name="month"' + ro + '>' + opts(C.MONTHS.map(function (m, i) { return { v: i + 1, l: m }; }), val) + '</select>';
        else if (type.indexOf('select:') === 0) input = '<select class="inp" name="' + f + '"' + ro + '>' + opts(type.slice(7).split(',').map(function (x) { return { v: x, l: x || '—' }; }), val) + '</select>';
        else if (type === 'textarea') input = '<textarea class="inp" name="' + f + '" rows="2"' + ro + '>' + h(val) + '</textarea>';
                else input = '<input class="inp" name="' + f + '" type="' + (type === 'number' ? 'number' : 'text') + '"' + (type === 'number' ? ' step="any"' : '') + ' value="' + h(val) + '"' + ro + ' autocomplete="off">';
        return '<label class="f' + (type === 'textarea' ? '" style="grid-column:1/-1' : '') + '">' + h(fd[1]) + input + (fd[3] ? '<span class="calc-note">' + h(fd[3]) + '</span>' : '') + '<span class="ferr" data-err="' + f + '"></span></label>';
      }).join('');
    }).join('');
    var meta = r ? '<p class="faint" style="margin:0 0 10px">Version ' + r.version + ' · last updated ' + h(r.updated_at ? new Date(r.updated_at).toLocaleString() : '—') + ' by ' + h(r.updated_by || '—') + '</p>' : '';
    var flags = r ? C.derive(r)._flags.filter(function (f) { return /MISMATCH/.test(f); }) : [];
    modal((r ? 'Transaction ' + h(r.transaction_number) : 'New transaction'),
      meta + (flags.length ? '<div class="note warn-text" style="margin-bottom:10px">' + ic('alert') + ' ' + flags.map(function (f) { return f.replace(/_/g, ' ').toLowerCase(); }).join(', ') + '</div>' : '') +
      (!editableAny ? '<div class="note" style="margin-bottom:10px">Read-only for your role.</div>' : '') +
      '<form id="txForm" class="form-grid" novalidate>' + body + '</form>',
      (r && p.remove ? '<button class="btn danger" id="txDel">Delete</button><span style="flex:1"></span>' : '') + '<button class="btn" data-close>Close</button>' + (!r && p.create ? '<button class="btn" id="txSaveNew">Save &amp; add another</button>' : '') + (editableAny ? '<button class="btn primary" id="txSave">' + ic('save') + 'Save</button>' : ''),
      function (m) {
        var form = $('#txForm', m);
        form.addEventListener('input', function (e) {
          var n = e.target.name, g = function (k) { var el = form.elements[k]; return el && el.value !== '' ? Number(el.value) : null; };
          if ((n === 'freight_rate' || n === 'deadweight_df') && fieldEditable('total_business', r) && g('freight_rate') !== null && g('deadweight_df') !== null) form.elements.total_business.value = g('freight_rate') * g('deadweight_df');
          if ((n === 'stay_pol' || n === 'stay_pod') && (g('stay_pol') !== null || g('stay_pod') !== null)) {
            var ts = (g('stay_pol') || 0) + (g('stay_pod') || 0); form.elements.total_stay.value = ts;
            var perf = C.classifyPerformance(ts); if (perf && fieldEditable('performance_shipment', r)) form.elements.performance_shipment.value = perf;
          }
        });
        entryAssist(form);
        var save = $('#txSave', m), again = $('#txSaveNew', m);
        function submit(addAnother) {
          var data = r ? JSON.parse(JSON.stringify(r)) : {};
          $$('[name]', form).forEach(function (el) {
            if (el.disabled) return;
            var isNum = el.type === 'number' || el.name === 'month';
            data[el.name] = isNum ? (el.value === '' ? null : Number(el.value)) : el.value;
          });
          if (!p.seeFee) { delete data.fee; delete data.payment_fee_status; }
          $$('[data-err]', form).forEach(function (e) { e.textContent = ''; });
          $$('.inp.err', form).forEach(function (e) { e.classList.remove('err'); });
          var errs = C.validate(C.derive(p.seeFee ? data : Object.assign({}, data, { fee: r ? r.fee : 0 }))).filter(function (e) { return e.severity === 'error'; });
          if (errs.length) {
            errs.forEach(function (e) { var s = $('[data-err="' + e.field + '"]', form); if (s) s.textContent = e.message; if (form.elements[e.field]) form.elements[e.field].classList.add('err'); });
            return toast('Please fix the highlighted fields', 'error');
          }
          save.disabled = true; save.textContent = 'Saving…'; if (again) again.disabled = true;
          A.saveTransaction(data).then(function (saved) {
            if (r) S.rows = S.rows.map(function (x) { return x.id === saved.id ? saved : x; }); else S.rows.push(saved);
            closeModal(); toast('Transaction ' + saved.transaction_number + ' saved', 'ok'); renderPage();
            if (addAnother) openTx(null, { year: saved.year, month: saved.month, sales_pic: saved.sales_pic, number_of_shipment: 1, project_status: 'ON GOING', payment_fee_status: 'NO' });
          }).catch(function (e) { save.disabled = false; save.innerHTML = ic('save') + 'Save'; if (again) again.disabled = false; toast(errMsg(e), 'error'); });
        }
        if (save) save.addEventListener('click', function () { submit(false); });
        if (again) again.addEventListener('click', function () { submit(true); });
        var del = $('#txDel', m);
        if (del) del.addEventListener('click', function () { deleteTx(r); });
      });
  }

  /* ---------------- modal ---------------- */
  var lastFocus = null;
  function modal(title, body, foot, onMount) {
    closeModal(); lastFocus = document.activeElement;
    var back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle"><div class="modal-h"><h2 id="mTitle">' + title + '</h2><button class="btn icon" data-close aria-label="Close">' + ic('x') + '</button></div>' +
      '<div class="modal-b">' + body + '</div><div class="modal-f">' + foot + '</div></div>';
    document.body.appendChild(back);
    back.addEventListener('click', function (e) { if (e.target === back || e.target.closest('[data-close]')) closeModal(); });
    back.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    if (onMount) onMount(back);
    var first = back.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button');
    if (first) first.focus();
  }
  function closeModal() { var m = $('.modal-back'); if (m) { m.remove(); if (lastFocus && lastFocus.focus) lastFocus.focus(); } }

  /* ================= TARGETS ================= */
  function viewTargets(v) {
    var p = policy(), types = p.targetTypes || [];
    if (types.indexOf(S.tg.type) < 0) S.tg.type = types[0];
    var type = S.tg.type, year = S.tg.year, field = C.ENTITY_FIELD[type], editable = p.editTargets;
    var entities = distinct(field, S.rows.filter(function (r) { return r.year === year || r.year === year - 1; }));
    S.targets.forEach(function (t) { if (t.target_type === type && t.year === year && entities.indexOf(t.entity) < 0) entities.push(t.entity); });
    (S.tg.extra[type] || []).concat(Object.keys(S.tg.dirty).map(function (k) { return k.split('|')[0]; })).forEach(function (e) { if (entities.indexOf(e) < 0) entities.push(e); });
    if (p.scope === 'OWN' && type === 'SALES') entities = [S.me.sales_pic];
    entities.sort();
    var rowsAll = C.filterRows(S.rows, { year: year });
    function cellVal(e, m) {
      var key = e + '|' + m; if (key in S.tg.dirty) return S.tg.dirty[key];
      var t = S.targets.filter(function (x) { return x.target_type === type && x.year === year && x.month === m && C.normalizeKey(x.entity) === C.normalizeKey(e); })[0];
      return t ? t.target_amount : null;
    }
    var dirtyN = Object.keys(S.tg.dirty).length;
    v.innerHTML = '<div class="toolbar"><div class="seg-ctl" role="tablist">' + types.map(function (t) { return '<button type="button" role="tab" data-tt="' + t + '" class="' + (t === type ? 'on' : '') + '">' + t.charAt(0) + t.slice(1).toLowerCase() + '</button>'; }).join('') + '</div>' +
      '<select class="inp" id="tgYear" style="width:auto">' + opts(years().concat([NOW.getFullYear() + 1]).filter(function (x, i, a) { return a.indexOf(x) === i; }), year) + '</select>' +
      (editable ? '<button class="btn primary" id="tgSave"' + (dirtyN ? '' : ' disabled') + '>' + ic('save') + 'Save ' + (dirtyN ? dirtyN + ' change' + (dirtyN > 1 ? 's' : '') : '') + '</button>' +
        '<button class="btn" id="tgAdd">' + ic('plus') + 'Add ' + type.toLowerCase() + '</button><label class="btn" for="tgFile">' + ic('import') + 'Import CSV</label><input type="file" id="tgFile" accept=".csv" hidden>' +
        '<button class="btn" id="tgTpl">' + ic('download') + 'Template</button><button class="btn sm" id="tgFill" title="Copy first filled month to the rest of the year">Fill row →</button>' : '<span class="badge">Read only</span>') + '</div>' +
      '<p class="note">Realization for <b>' + type + '</b> = ' + (type === 'SALES' ? 'Σ FEE' : 'Σ TOTAL BUSINESS') + ' of DONE projects. Enter full Rupiah amounts; leave blank for <b>Not Set</b>. ' +
      (type !== 'SALES' ? 'Ownership and customer targets are optional — dashboards show achievement automatically once filled.' : '') + '</p>' +
      '<div class="card" style="padding:0;margin-top:12px"><div class="table-wrap"><table class="tbl tgrid"><thead><tr><th>' + (type === 'SALES' ? 'Sales PIC' : 'Company') + '</th>' + C.MONTHS.map(function (m) { return '<th class="num">' + m + '</th>'; }).join('') +
      '<th class="num">Year target</th><th class="num">Realization</th><th>Achievement</th></tr></thead><tbody>' +
      entities.map(function (e) {
        var yearT = 0, any = false;
        var cells = C.MONTHS.map(function (_, i) {
          var val = cellVal(e, i + 1); if (val) { yearT += Number(val); any = true; }
          var real = C.performanceTotal(rowsAll, S.targets, type, { year: year, monthFrom: i + 1, monthTo: i + 1 }, e).realization;
          return '<td title="Realization ' + h(money(real)) + '"><input inputmode="numeric" data-e="' + h(e) + '" data-m="' + (i + 1) + '" value="' + (val ? nf0.format(val) : '') + '"' + (editable ? '' : ' readonly') + ' class="' + ((e + '|' + (i + 1)) in S.tg.dirty ? 'dirty' : '') + '" aria-label="' + h(e) + ' ' + C.MONTHS[i] + ' target"></td>';
        }).join('');
        var real = C.performanceTotal(rowsAll, S.targets, type, { year: year, monthFrom: 1, monthTo: 12 }, e).realization;
        var ach = any ? C.achievement(real, yearT) : null;
        return '<tr><td><b>' + h(e) + '</b></td>' + cells + '<td class="num">' + (any ? money(yearT) : '—') + '</td><td class="num">' + money(real) + '</td><td>' + bandBadge(ach) + '</td></tr>';
      }).join('') + (entities.length ? '' : '<tr><td colspan="16" class="empty">No ' + type.toLowerCase() + ' entities yet</td></tr>') + '</tbody></table></div></div>';
    $$('[data-tt]', v).forEach(function (b) { b.addEventListener('click', function () { if (Object.keys(S.tg.dirty).length && !confirm('Discard unsaved target changes?')) return; S.tg.dirty = {}; S.tg.type = b.getAttribute('data-tt'); viewTargets(v); }); });
    $('#tgYear').addEventListener('change', function () { S.tg.dirty = {}; S.tg.year = Number(this.value); viewTargets(v); });
    if (!editable) return;
    $$('input[data-e]', v).forEach(function (inp) {
      inp.addEventListener('focus', function () { inp.value = inp.value.replace(/,/g, ''); });
      inp.addEventListener('change', function () {
        var key = inp.getAttribute('data-e') + '|' + inp.getAttribute('data-m'), raw = inp.value.trim(), n = raw === '' ? null : C.parseNumber(raw.replace(/,/g, ''));
        if (raw !== '' && !(n > 0)) { toast('Target must be a positive number', 'error'); inp.classList.add('err'); return; }
        S.tg.dirty[key] = n; viewTargets(v);
      });
      inp.addEventListener('blur', function () { var n = C.parseNumber(inp.value.replace(/,/g, '')); if (n) inp.value = nf0.format(n); });
    });
    $('#tgSave').addEventListener('click', function () {
      var list = Object.keys(S.tg.dirty).map(function (k) { var parts = k.split('|'); return { target_type: type, entity: parts[0], year: year, month: Number(parts[1]), target_amount: S.tg.dirty[k] }; });
      saveTargetList(list, v);
    });
    $('#tgAdd').addEventListener('click', function () {
      var name = C.normalizeKey(prompt('Name of ' + (type === 'SALES' ? 'Sales PIC' : type.toLowerCase() + ' company') + ':') || '');
      if (!name) return;
      S.tg.extra[type] = (S.tg.extra[type] || []).concat([name]);
      viewTargets(v);
    });
    $('#tgFill').addEventListener('click', function () {
      entities.forEach(function (e) {
        var first = null; for (var m = 1; m <= 12; m++) { var val = cellVal(e, m); if (val) { first = val; break; } }
        if (first) for (var m2 = 1; m2 <= 12; m2++) if (!cellVal(e, m2)) S.tg.dirty[e + '|' + m2] = first;
      });
      viewTargets(v);
    });
    $('#tgTpl').addEventListener('click', function () {
      var tpl = [];
      entities.forEach(function (e) { for (var m = 1; m <= 12; m++) tpl.push({ target_type: type, entity: e, year: year, month: m, target_amount: cellVal(e, m) || '' }); });
      download('targets-template-' + type.toLowerCase() + '-' + year + '.csv', C.toCSV(tpl, [{ key: 'target_type', label: 'TYPE' }, { key: 'entity', label: 'ENTITY' }, { key: 'year', label: 'YEAR' }, { key: 'month', label: 'MONTH' }, { key: 'target_amount', label: 'TARGET' }]));
    });
    $('#tgFile').addEventListener('change', function () {
      var file = this.files[0]; if (!file) return;
      var fr = new FileReader();
      fr.onload = function () {
        var t = C.parseCSV(String(fr.result)), hd = (t[0] || []).map(C.normalizeKey), idx = function (n) { return hd.indexOf(n); };
        if (idx('TYPE') < 0 || idx('ENTITY') < 0 || idx('YEAR') < 0 || idx('MONTH') < 0 || idx('TARGET') < 0) return toast('CSV needs columns TYPE, ENTITY, YEAR, MONTH, TARGET', 'error');
        var list = t.slice(1).map(function (r) { return { target_type: C.normalizeKey(r[idx('TYPE')]), entity: r[idx('ENTITY')], year: Number(r[idx('YEAR')]), month: C.parseMonth(r[idx('MONTH')]), target_amount: r[idx('TARGET')] }; })
          .filter(function (x) { return x.entity; });
        if (list.some(function (x) { return x.target_amount !== '' && !(C.parseNumber(x.target_amount) > 0); }))
          return toast('Invalid or missing TARGET. No changes saved.', 'error');
        if (!confirm('Import ' + list.length + ' target cells? Existing values for the same type/entity/month will be replaced; blank TARGET removes a target.')) return;
        saveTargetList(list, v);
      };
      fr.readAsText(file);
    });
  }
  function saveTargetList(list, v) {
    A.saveTargets(list).then(function (res) {
      if (res.targets) S.targets = res.targets; S.tg.dirty = {}; S.tg.extra = {};
      toast('Targets saved (' + res.saved + ' set, ' + (res.removed || 0) + ' cleared)', 'ok'); viewTargets(v);
    }).catch(function (e) { toast(errMsg(e), 'error'); });
  }

  /* ================= IMPORT ================= */
  function viewImport(v) {
    var st = S.imp;
    v.innerHTML = '<div class="grid"><section class="card span-5"><div class="card-h"><div><h3>1 · Choose file</h3><p>Uses the workbook layout (renamed headers I/J/P/Q supported)</p></div></div>' +
      '<label class="drop" id="drop">' + ic('import') + '<p><b>Drop CSV' + (S.mode === 'rest' ? ' or Excel (.xlsx)' : '') + ' here</b> or click to browse</p><p class="muted" id="fileName">' + (st && st.file ? h(st.file.name) : 'No file selected') + '</p>' +
      '<input type="file" id="impFile" aria-label="Choose import file" accept=".csv' + (S.mode === 'rest' ? ',.xlsx' : '') + '"></label>' +
      '<div class="form-grid" style="margin-top:12px"><label class="f">Default year (if file has no YEAR column)<input class="inp" type="number" id="impYear" value="' + (st ? st.year : S.filters.year) + '"></label>' +
      '<label class="f">Existing transaction numbers<select class="inp" id="impMode">' + opts([{ v: 'skip', l: 'Skip (keep existing)' }, { v: 'update', l: 'Update existing' }], st ? st.mode : 'update') + '</select></label></div>' +
      '<div class="toolbar" style="margin-top:12px"><button class="btn primary" id="impPreview"' + (st && st.file ? '' : ' disabled') + '>Preview & validate</button><button class="btn" id="impTpl">' + ic('download') + 'CSV template</button><button class="btn" id="impCurrent">' + ic('download') + 'Download current data</button><button class="btn" id="impPaste">Paste CSV</button></div>' +
      '<p class="note">To change records, use Download current data, edit the rows, then upload. New transaction numbers are added. Only changed rows are updated, and a blank cell clears that value. Do not let Excel drop leading zeros from transaction numbers (001).</p>' +
      (S.mode !== 'rest' ? '<p class="note">Excel: open the workbook, <b>File › Save As › CSV (UTF-8)</b> for the data sheet, then import the CSV. Year is taken from the YEAR column or the default above.</p>' : '') +
      '</section><section class="card span-7"><div class="card-h"><div><h3>2 · Review</h3><p>Nothing is saved until you commit</p></div></div><div id="impResult">' +
      (st && st.result ? '' : '<div class="empty">Preview results appear here</div>') + '</div></section></div>';
    var inp = $('#impFile'), drop = $('#drop');
    function setFile(f) { if (S.imp && S.imp.busy) return; S.imp = { file: f, year: Number($('#impYear').value), mode: $('#impMode').value }; viewImport(v); }
    inp.addEventListener('change', function () { if (this.files[0]) setFile(this.files[0]); });
    $('#impPaste').addEventListener('click', function () {
      modal('Paste CSV', '<label class="f">CSV text with column headers<textarea id="csvText" class="inp" rows="10" spellcheck="false"></textarea></label><p class="note">Use comma-separated text with a header row. Review the preview before committing.</p>',
        '<button class="btn" data-close>Cancel</button><button class="btn primary" id="useCsv">Use CSV</button>',
        function (m) {
          $('#useCsv', m).addEventListener('click', function () {
            var text = $('#csvText', m).value;
            var table = C.parseCSV(text);
            if (table.length < 2 || C.mapHeaders(table[0]).indexOf('transaction_number') < 0)
              return toast('Include a transaction number column and at least one data row.', 'error');
            closeModal();
            setFile(new File([text], 'pasted-transactions.csv', { type: 'text/csv' }));
          });
        });
      $('#csvText').focus();
    });
    ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    $('#impTpl').addEventListener('click', function () {
      download('transactions-import-template.csv', ['NUMBER OF TRANSACTION', 'NUMBER OF SHIPMENT', 'YEAR', 'PERIODE', 'PIC SALES', 'NAMA KAPAL', 'SIZE', 'DF', 'OWNERSHIP COMPANY', 'OWNERSHIP NAME', 'RUTE', 'POL', 'POD',
        'FREIGHT DESCRIPTION', 'FREIGHT RATE', 'CUSTOMER COMPANY', 'CUSTOMER NAME', 'FEE', 'PAYMENT FEE', 'STATUS PROJECT', 'TOTAL BUSINESS', 'PRORATE', 'DEMURRAGE', 'STAY POL', 'STAY POD', 'TOTAL STAY', 'PERFORMANCE SHIPMENT', 'ISSUE', 'KETERANGAN'].join(','));
    });
    $('#impCurrent').addEventListener('click', function () {
      if (!S.rows.length) return toast('There are no records yet. Start with the template.', 'error');
      var cols = SBSCore.TX_FIELDS.filter(function (k) { return policy().seeFee || (k !== 'fee' && k !== 'payment_fee_status'); })
        .map(function (k) { return { key: k, label: k.toUpperCase().replace(/_/g, ' ') }; });
      download('transactions-current.csv', C.toCSV(S.rows, cols));
    });
    $('#impPreview').addEventListener('click', function () { run(false); });
    function invalidatePreview() {
      if (!S.imp || S.imp.busy) return;
      S.imp.year = Number($('#impYear').value);
      S.imp.mode = $('#impMode').value;
      S.imp.result = null;
      $('#impResult').textContent = 'Settings changed. Preview again before importing.';
    }
    $('#impYear').addEventListener('input', invalidatePreview);
    $('#impMode').addEventListener('change', invalidatePreview);
    function setBusy(busy) {
      ['#impYear', '#impMode', '#impFile', '#impPaste', '#impPreview', '#impCommit'].forEach(function (id) {
        var input = $(id);
        if (input) input.disabled = busy;
      });
    }
    if (st && st.busy) setBusy(true);
    function run(commit) {
      var s = S.imp;
      if (!s || s.busy) return;
      var year = Number($('#impYear').value), mode = $('#impMode').value;
      if (commit && (!s.result || s.year !== year || s.mode !== mode)) return invalidatePreview();
      if (!commit) {
        s.result = null;
        s.year = year;
        s.mode = mode;
        $('#impResult').textContent = 'Validating…';
      }
      s.busy = true;
      setBusy(true);
      A.importFile(s.file, s.year, s.mode, commit).then(function (res) {
        s.busy = false;
        if (commit) {
          toast('Imported: ' + res.committed.insert + ' new, ' + res.committed.update + ' updated', 'ok'); S.imp = null; load(true); return;
        }
        s.result = res;
        if (S.page === 'import' && S.imp === s) viewImport(v);
      }).catch(function (e) {
        s.busy = false; s.result = null;
        if (S.page === 'import' && S.imp === s) viewImport(v);
        toast(errMsg(e), 'error');
      });
    }
    function renderResult() {
      var res = S.imp.result, sm = res.summary, box = $('#impResult');
      box.innerHTML = '<div class="stat-row"><div class="stat"><b class="ok-text">' + sm.insert + '</b><span>new</span></div><div class="stat"><b>' + sm.update + '</b><span>update</span></div>' +
        '<div class="stat"><b class="faint">' + sm.skip + '</b><span>unchanged / skipped</span></div><div class="stat"><b class="err-text">' + sm.reject + '</b><span>rejected</span></div><div class="stat"><b class="faint">' + sm.skippedNonData + '</b><span>summary/blank rows</span></div></div>' +
        '<div class="table-wrap" style="margin-top:12px;max-height:420px"><table class="tbl"><thead><tr><th>Row</th><th>Action</th><th>No</th><th>Period</th><th>Sales</th><th>Status</th><th class="num">Fee</th><th class="num">Total business</th><th>Messages</th></tr></thead><tbody>' +
        res.preview.map(function (r) {
          var changed = r._changes && r._changes.length ? ['<span>changes: ' + h(r._changes.join(', ').replace(/_/g, ' ')) + '</span>'] : [];
          var msgs = changed.concat((r._errors || []).map(function (e) { return '<span class="err-text">' + h(e.field + ': ' + e.message) + '</span>'; }))
            .concat((r._warnings || []).map(function (e) { return '<span class="warn-text">' + h(e.message) + '</span>'; }))
            .concat((r._flags || []).map(function (f) { return '<span class="faint">' + h(f.replace(/_/g, ' ').toLowerCase()) + '</span>'; }));
          return '<tr class="' + (r._action === 'reject' ? 'err-row' : '') + '"><td>' + r.source_row + '</td><td><span class="badge ' + ({ insert: 'done', update: 'ongoing', skip: '', reject: 'cancel' }[r._action]) + '">' + r._action + '</span></td><td>' + h(r.transaction_number) + '</td><td>' + (r.month ? monthName(r.month) : '?') + ' ' + h(r.year) + '</td><td>' + h(r.sales_pic) + '</td><td>' + h(r.project_status) + '</td><td class="num">' + money(r.fee) + '</td><td class="num">' + money(r.total_business) + '</td><td class="wrap">' + msgs.join('<br>') + '</td></tr>';
        }).join('') + '</tbody></table></div><div class="toolbar" style="margin-top:12px"><button class="btn primary" id="impCommit"' + (sm.insert + sm.update ? '' : ' disabled') + '>Commit import (' + (sm.insert + sm.update) + ' rows)</button><span class="muted">Rejected rows are not imported.</span></div>';
      $('#impCommit').addEventListener('click', function () { run(true); });
    }
    if (st && st.result) renderResult();
  }

  /* ================= DATA QUALITY ================= */
  function viewQuality(v) {
    var y = S.filters.year, rows = S.rows.filter(function (r) { return r.year === y; });
    var dq = C.dataQuality(rows, S.targets, y);
    var sev = { error: 0, warning: 0, info: 0 }; dq.issues.forEach(function (i) { sev[i.severity]++; });
    var byField = C.topN(dq.issues.map(function (i) { return { f: i.field }; }), 'f', 'count', 10);
    var k = kpiRow([
      { label: 'Rows checked', value: rows.length, fmt: 'int', icon: 'transactions', color: '#22d3ee', foot: 'Year ' + y },
      { label: 'Errors', value: sev.error, fmt: 'int', icon: 'alert', color: '#fb7185', foot: 'Block saving / import' },
      { label: 'Warnings', value: sev.warning, fmt: 'int', icon: 'alert', color: '#fbbf24', foot: 'Review recommended' },
      { label: 'Rule mismatches', value: sev.info, fmt: 'int', icon: 'quality', color: '#a78bfa', foot: 'Stored value ≠ calculated rule' },
      { label: 'Missing sales targets', value: dq.missingSalesTargets.length, fmt: 'int', icon: 'targets', color: '#f472b6', foot: 'Sales PIC × month cells' }
    ], v);
    v.innerHTML = k.html + '<div class="grid">' + card('dqField', 'Issues by field', '', 4, '', 40) +
      '<section class="card span-8" style="--d:80ms"><div class="card-h"><div><h3>Issue list</h3><p>Click a row to open the transaction</p></div></div><div class="table-wrap" style="max-height:460px"><table class="tbl"><thead><tr><th>Severity</th><th>No</th><th>Field</th><th>Message</th></tr></thead><tbody>' +
      (dq.issues.map(function (i) { return '<tr' + (i.id ? ' class="clickable" data-id="' + h(i.id) + '"' : '') + '><td><span class="badge ' + ({ error: 'cancel', warning: 'risk', info: 'ongoing' }[i.severity]) + '">' + i.severity + '</span></td><td>' + h(i.transaction_number) + '</td><td>' + h(i.field) + '</td><td class="wrap">' + h(i.message) + '</td></tr>'; }).join('') ||
        '<tr><td colspan="4" class="empty">No issues found 🎉</td></tr>') + '</tbody></table></div></section>' +
      '<section class="card span-12" style="--d:120ms"><div class="card-h"><div><h3>Missing sales targets ' + y + '</h3><p>Achievement shows Not Set for these months</p></div></div><div id="dqMissing"></div></section></div>';
    k.mount();
    Ch.ranking($('#dqField'), { items: byField, format: function (x) { return nf0.format(x); } });
    var people = {}; dq.missingSalesTargets.forEach(function (m) { (people[m.entity] = people[m.entity] || []).push(m.month); });
    $('#dqMissing').innerHTML = Object.keys(people).length ? '<div class="chips">' + Object.keys(people).map(function (p) { return '<span class="chip"><b>' + h(p) + '</b> ' + people[p].map(monthName).join(', ') + '</span>'; }).join('') + '</div>' : '<div class="empty">All sales PICs have targets for every month</div>';
    $$('tr[data-id]', v).forEach(function (tr) { tr.addEventListener('click', function () { openTx(tr.getAttribute('data-id')); }); });
  }

  /* ================= ADMIN ================= */
  function viewAdmin(v) {
    v.innerHTML = '<div class="grid"><section class="card span-7"><div class="card-h"><div><h3>Users & roles</h3><p>Only registered, active Google accounts can open the app</p></div><button class="btn primary sm" id="uAdd">' + ic('plus') + 'Add user</button></div><div id="uList"><div class="empty">Loading…</div></div></section>' +
      '<section class="card span-5"><div class="card-h"><div><h3>Role permissions</h3><p>Enforced on the server</p></div></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Role</th><th>Scope</th><th>Edit</th><th>Targets</th><th>Import</th><th>Fee</th></tr></thead><tbody>' +
      Object.keys(SBSRbac.POLICIES).map(function (r) { var q = SBSRbac.POLICIES[r]; return '<tr><td><b>' + q.label + '</b></td><td>' + q.scope + '</td><td>' + q.edit + '</td><td>' + (q.editTargets ? 'Edit' : 'View') + '</td><td>' + (q.importData ? 'Yes' : '—') + '</td><td>' + (q.seeFee ? 'Yes' : 'Hidden') + '</td></tr>'; }).join('') +
      '</tbody></table></div></section><section class="card span-12"><div class="card-h"><div><h3>Audit log</h3><p>Latest 300 changes</p></div></div><div id="aList"><div class="empty">Loading…</div></div></section></div>';
    function drawUsers(users) {
      S.users = users;
      $('#uList').innerHTML = '<div class="table-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Sales PIC</th><th>Status</th></tr></thead><tbody>' + users.map(function (u) {
        return '<tr class="clickable" data-u="' + h(u.email) + '"><td>' + h(u.email) + '</td><td>' + h(u.name) + '</td><td>' + h(u.role) + '</td><td>' + h(u.sales_pic || '—') + '</td><td>' + (u.active ? '<span class="badge done">Active</span>' : '<span class="badge cancel">Inactive</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      $$('[data-u]', v).forEach(function (tr) { tr.addEventListener('click', function () { editUser(users.filter(function (u) { return u.email === tr.getAttribute('data-u'); })[0]); }); });
    }
    function editUser(u) {
      u = u || { email: '', name: '', role: 'SALES', sales_pic: '', active: true };
      modal(u.email ? 'Edit user' : 'Add user', '<form class="form-grid" id="uForm"><label class="f">Google email<input class="inp" name="email" type="email" value="' + h(u.email) + '"' + (u.email ? ' readonly' : '') + ' required></label>' +
        '<label class="f">Display name<input class="inp" name="name" value="' + h(u.name) + '"></label><label class="f">Role<select class="inp" name="role">' + opts(Object.keys(SBSRbac.POLICIES), u.role) + '</select></label>' +
        '<label class="f">Linked Sales PIC (Sales role)<input class="inp" name="sales_pic" list="dl-sp" value="' + h(u.sales_pic) + '"></label><label class="f">Status<select class="inp" name="active">' + opts([{ v: 'true', l: 'Active' }, { v: 'false', l: 'Inactive' }], String(u.active !== false)) + '</select></label></form>' +
        '<datalist id="dl-sp">' + distinct('sales_pic').map(function (x) { return '<option value="' + h(x) + '">'; }).join('') + '</datalist>',
        '<button class="btn" data-close>Cancel</button><button class="btn primary" id="uSave">Save</button>', function (m) {
          $('#uSave', m).addEventListener('click', function () {
            var f = $('#uForm', m).elements;
            A.saveUser({ email: f.email.value, name: f.name.value, role: f.role.value, sales_pic: f.sales_pic.value, active: f.active.value === 'true' })
              .then(function (users) { closeModal(); toast('User saved', 'ok'); drawUsers(users); }).catch(function (e) { toast(errMsg(e), 'error'); });
          });
        });
    }
    $('#uAdd').addEventListener('click', function () { editUser(null); });
    A.listUsers().then(drawUsers).catch(function (e) { $('#uList').innerHTML = '<div class="empty err-text">' + h(errMsg(e)) + '</div>'; });
    A.listAudit().then(function (list) {
      $('#aList').innerHTML = '<div class="table-wrap" style="max-height:420px"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Summary</th></tr></thead><tbody>' +
        (list.map(function (a) { return '<tr><td>' + h(new Date(a.at).toLocaleString()) + '</td><td>' + h(a.actor) + '</td><td>' + h(a.action) + '</td><td>' + h(a.entity) + '</td><td class="wrap">' + h(a.summary) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">No changes recorded yet</td></tr>') + '</tbody></table></div>';
    }).catch(function (e) { $('#aList').innerHTML = '<div class="empty err-text">' + h(errMsg(e)) + '</div>'; });
  }

  /* ================= TIME ANALYSIS ================= */
  var TM = {
    business: { label: 'Business handled (DONE)', fmt: 'short', add: true },
    fee: { label: 'Trader fee (DONE)', fmt: 'short', add: true, fee: true },
    transactions: { label: 'Transactions', fmt: 'int', add: true },
    invoiceEq: { label: 'Invoice equivalents', fmt: 'num', add: true },
    doneCount: { label: 'DONE transactions', fmt: 'int', add: true },
    salesAchievement: { label: 'Sales achievement', fmt: 'pct', pp: true, fee: true },
    feeRate: { label: 'Effective fee rate', fmt: 'pct', pp: true, fee: true },
    avgStay: { label: 'Avg total stay', fmt: 'days', inverse: true },
    demurrage: { label: 'Demurrage', fmt: 'short', add: true, inverse: true }
  };
  var TIME_COLS = [['MONTH', 'MTD', 'vs last month'], ['QTD', 'QTD', 'vs last quarter'], ['YTD', 'YTD', ''], ['R12M', 'Rolling 12M', 'vs prior 12M']];
  function tmKeys() { return Object.keys(TM).filter(function (k) { return policy().seeFee || !TM[k].fee; }); }
  function tmFmt(k, v) { return (FMT[TM[k].fmt] || num)(v); }
  function chg(k, cur, prev) { return TM[k].pp ? (C.isNum(cur) && C.isNum(prev) ? C.round2(cur - prev) : null) : C.growth(cur, prev); }

  function viewTime(v) {
    var f = S.filters, y = f.year, m = f.monthTo, rows = C.filterRows(S.rows, baseFilter()), T = S.targets;
    var keys = tmKeys();
    if (keys.indexOf(S.timeMetric) < 0) S.timeMetric = 'business';
    var mk = S.timeMetric, meta = TM[mk], anchor = C.ym(y, m);
    var mf = function (win) { return C.timeMetrics(rows, T, win)[mk]; };

    // hero comparisons for the selected metric
    var w = function (p) { return C.timeWindow(p, y, m); };
    var cmpCard = function (label, win, cwin, color, icon, spark) {
      var a = mf(win), b = cwin ? mf(cwin) : null;
      return { label: label + ' · ' + C.windowLabel(win), value: a, fmt: meta.fmt, color: color, icon: icon, hasCmp: !!cwin, prev: b, change: chg(mk, a, b),
        pp: meta.pp, inverse: meta.inverse, cmpLabel: cwin ? C.windowLabel(cwin) : '', empty: '—', spark: spark };
    };
    var last12 = C.timeSeries(rows, T, mk, anchor, 12).map(function (x) { return x.value || 0; });
    var k = kpiRow([
      cmpCard('MTD vs last month', w('MONTH'), C.compareWindow('MONTH', w('MONTH'), 'prev'), '#22d3ee', 'clock', last12),
      cmpCard('MTD vs same month LY', w('MONTH'), C.compareWindow('MONTH', w('MONTH'), 'yoy'), '#a78bfa', 'executive'),
      cmpCard('QTD vs last quarter', w('QTD'), C.compareWindow('QTD', w('QTD'), 'prev'), '#f472b6', 'percent'),
      cmpCard('YTD vs last year', w('YTD'), C.compareWindow('YTD', w('YTD'), 'yoy'), '#34d399', 'trophy'),
      cmpCard('Rolling 12M vs prior', w('R12M'), C.compareWindow('R12M', w('R12M'), 'prev'), '#fbbf24', 'sales')
    ], v);

    // matrix
    var head1 = '<tr><th rowspan="2">Metric</th>' + TIME_COLS.map(function (c) { return '<th colspan="3" class="grp">' + h(c[1]) + '<small>' + h(C.windowLabel(w(c[0]))) + '</small></th>'; }).join('') + '</tr>';
    var head2 = '<tr>' + TIME_COLS.map(function (c) { return '<th class="num">Value</th><th>' + (c[0] === 'YTD' ? '—' : 'Δ prev') + '</th><th>Δ last year</th>'; }).join('') + '</tr>';
    var body = keys.map(function (key, ri) {
      var t = TM[key];
      return '<tr class="clickable' + (key === mk ? ' sel' : '') + '" data-tm="' + key + '" style="animation-delay:' + ri * 35 + 'ms"><td><b>' + h(t.label) + '</b></td>' + TIME_COLS.map(function (c) {
        var win = w(c[0]), cur = C.timeMetrics(rows, T, win)[key];
        var pv = c[0] === 'YTD' ? null : C.timeMetrics(rows, T, C.compareWindow(c[0], win, 'prev'))[key];
        var ly = C.timeMetrics(rows, T, C.compareWindow(c[0], win, 'yoy'))[key];
        return '<td class="num">' + h(tmFmt(key, cur)) + '</td><td>' + (c[0] === 'YTD' ? '<span class="faint">—</span>' : deltaChip(chg(key, cur, pv), t.pp, t.inverse, 'Previous: ' + tmFmt(key, pv))) + '</td><td>' + deltaChip(chg(key, cur, ly), t.pp, t.inverse, 'Last year: ' + tmFmt(key, ly)) + '</td>';
      }).join('') + '</tr>';
    }).join('');

    var dims = [{ v: 'sales_pic', l: 'Sales PIC' }, { v: 'customer_company', l: 'Customer' }, { v: 'ownership_company', l: 'Ownership' }, { v: 'route', l: 'Route' }];
    if (policy().scope === 'OWN') dims = dims.filter(function (d) { return d.v !== 'sales_pic'; });
    if (!dims.some(function (d) { return d.v === S.timeDim; })) S.timeDim = dims[0].v;
    var metricSel = '<label class="f inline">Metric<select class="inp" id="tmMetric">' + opts(keys.map(function (x) { return { v: x, l: TM[x].label }; }), mk) + '</select></label>';
    v.innerHTML = '<div class="toolbar">' + metricSel + '<span class="muted">As of <b>' + h(monthName(m) + ' ' + y) + '</b>. Change it with <b>As of month</b> and <b>Year</b>. Click a metric row to chart it.</span></div>' + k.html +
      '<div class="grid">' +
      '<section class="card span-12" style="--d:40ms"><div class="card-h"><div><h3>Time intelligence matrix</h3><p>Every metric across MTD, QTD, YTD and rolling 12 months · % growth, or percentage points (pp) for ratios · green = better</p></div></div>' +
      '<div class="table-wrap"><table class="tbl tm-matrix">' + '<thead>' + head1 + head2 + '</thead><tbody>' + body + '</tbody></table></div></section>' +
      card('tmYoy', meta.label + ': ' + y + ' vs ' + (y - 1), 'Bars = ' + y + ' · dashed = ' + (y - 1) + (meta.add ? ' · line = YoY growth %' : ''), 8, '', 80) +
      card('tmRace', meta.add ? 'YTD race (cumulative)' : 'Monthly trend this year vs last year', meta.add ? 'Running total ' + y + ' vs ' + (y - 1) + ' · gap = growth' : 'Ratios and averages are not cumulative', 4, '', 120) +
      card('tmMom', 'Month-over-month growth', '13 months to ' + monthName(m) + ' ' + y + ' · each month vs the month before', 6, '', 160) +
      card('tmYoyG', 'Year-over-year growth by month', 'Each month of ' + y + ' vs the same month of ' + (y - 1), 6, '', 200) +
      card('tmRoll', 'Rolling 12-month trend', '24 months · bars = monthly value · line = rolling 12M' + (meta.add ? ' total' : ' value') + ' (shown once 12 months of history exist)', 8, '', 240) +
      '<section class="card span-4" style="--d:280ms"><div class="card-h"><div><h3>Seasonality index</h3><p>Month vs average month (100 = average), ' + (y - 1) + ' and ' + y + '</p></div></div><div id="tmSeason"></div></section>' +
      '<section class="card span-12" style="--d:320ms"><div class="card-h"><div><h3>Top movers</h3><p>' + h(C.windowLabel(curWin())) + ' ' + h(COMPARE_LABEL[prevWin() ? f.compare : 'yoy']) + ' (' + h(C.windowLabel(prevWin() || C.compareWindow(f.preset, curWin(), 'yoy'))) + ') · uses the Period and Compare filters</p></div>' +
      '<div class="seg-ctl" role="group" aria-label="Movers dimension">' + dims.map(function (d) { return '<button type="button" data-dim="' + d.v + '" class="' + (S.timeDim === d.v ? 'on' : '') + '">' + d.l + '</button>'; }).join('') + '</div></div><div class="split" id="tmMovers"></div></section>' +
      '</div>';
    k.mount();
    $('#tmMetric').addEventListener('change', function () { S.timeMetric = this.value; renderPage(); });
    $$('tr[data-tm]', v).forEach(function (tr) { tr.addEventListener('click', function () { S.timeMetric = tr.getAttribute('data-tm'); renderPage(); }); });
    $$('[data-dim]', v).forEach(function (b) { b.addEventListener('click', function () { S.timeDim = b.getAttribute('data-dim'); renderPage(); }); });

    var fmtAxis = meta.fmt === 'short' ? axisMoney : meta.fmt === 'pct' ? pctAxis : function (x) { return nf0.format(Math.round(x)); };
    var cy = C.timeSeries(rows, T, mk, C.ym(y, 12), 12).map(function (x) { return x.value; });
    var ly = C.timeSeries(rows, T, mk, C.ym(y - 1, 12), 12).map(function (x) { return x.value; });
    cy = cy.map(function (x, i) { return i < m ? x : null; });
    var yoyG = cy.map(function (x, i) { return x === null ? null : chg(mk, x, ly[i]); });
    Ch.combo($('#tmYoy'), { labels: C.MONTHS, bars: [{ name: String(y), values: cy.map(function (x) { return x || 0; }), color: '#22d3ee' }],
      lines: [{ name: String(y - 1), values: ly, color: '#fbbf24', dashed: true, pulse: false }].concat(meta.add ? [{ name: 'YoY growth %', values: yoyG, color: '#34d399', axis: 'right' }] : []),
      format: fmtAxis, formatRight: function (x) { return Math.round(x) + '%'; }, refLineRight: meta.add ? 0 : undefined, height: 290, highlight: m - 1,
      tipTitle: function (i) { return C.MONTHS[i] + ' ' + y + ' vs ' + (y - 1); } });
    if (meta.add) {
      var acc = 0, acc2 = 0;
      var cumC = cy.map(function (x) { if (x === null) return null; acc += x || 0; return acc; }), cumL = ly.map(function (x) { acc2 += x || 0; return acc2; });
      Ch.combo($('#tmRace'), { labels: C.MONTHS, bars: [], lines: [{ name: String(y), values: cumC, color: '#a78bfa', area: true }, { name: String(y - 1), values: cumL, color: '#fbbf24', dashed: true, pulse: false }], format: fmtAxis, height: 290 });
    } else {
      Ch.combo($('#tmRace'), { labels: C.MONTHS, bars: [], lines: [{ name: String(y), values: cy, color: '#a78bfa' }, { name: String(y - 1), values: ly, color: '#fbbf24', dashed: true, pulse: false }], format: fmtAxis, height: 290 });
    }
    var s13 = C.timeSeries(rows, T, mk, anchor, 13);
    var mom = s13.slice(1).map(function (x, i) { return chg(mk, x.value, s13[i].value); });
    Ch.diverging($('#tmMom'), { labels: s13.slice(1).map(function (x) { return x.label.split(' ')[0]; }), values: mom, inverse: meta.inverse, name: meta.pp ? 'Change (pp)' : 'MoM growth',
      format: meta.pp ? function (x) { return (x > 0 ? '+' : '') + Math.round(x * 10) / 10 + 'pp'; } : undefined, tipTitle: function (i) { return s13[i + 1].label + ' vs ' + s13[i].label; },
      tipExtra: function (i) { return '<div>Value<span>' + h(tmFmt(mk, s13[i + 1].value)) + '</span></div><div>Previous<span>' + h(tmFmt(mk, s13[i].value)) + '</span></div>'; } });
    Ch.diverging($('#tmYoyG'), { labels: C.MONTHS, values: yoyG, inverse: meta.inverse, name: meta.pp ? 'Change (pp)' : 'YoY growth',
      format: meta.pp ? function (x) { return (x > 0 ? '+' : '') + Math.round(x * 10) / 10 + 'pp'; } : undefined, tipTitle: function (i) { return C.MONTHS[i] + ' ' + y + ' vs ' + (y - 1); },
      tipExtra: function (i) { return '<div>' + y + '<span>' + h(tmFmt(mk, cy[i])) + '</span></div><div>' + (y - 1) + '<span>' + h(tmFmt(mk, ly[i])) + '</span></div>'; } });
    var s24 = C.timeSeries(rows, T, mk, anchor, 24);
    var firstYm = rows.reduce(function (a, r) { var k = C.ym(r.year, r.month); return a === null || k < a ? k : a; }, null);
    var roll = s24.map(function (x) { // only when a full 12 months of history exists
      var win = C.timeWindow('R12M', C.ymYear(x.ym), C.ymMonth(x.ym));
      return firstYm !== null && win[0] >= firstYm ? C.timeMetrics(rows, T, win)[mk] : null;
    });
    Ch.combo($('#tmRoll'), { labels: s24.map(function (x) { return x.label; }), bars: [{ name: 'Monthly', values: s24.map(function (x) { return x.value || 0; }), color: '#60a5fa' }],
      lines: [{ name: 'Rolling 12M', values: roll, color: '#f472b6', axis: meta.add ? 'right' : 'left', area: !meta.add }], format: fmtAxis, formatRight: fmtAxis, height: 280, highlight: 23 });
    // seasonality index
    var seasonRows = [y - 1, y].map(function (yy) {
      var vals = C.timeSeries(rows, T, mk, C.ym(yy, 12), 12).map(function (x) { return x.value; });
      var lim = yy === y ? m : 12, have = vals.slice(0, lim).filter(C.isNum), avg = have.length ? have.reduce(function (a, b) { return a + b; }, 0) / have.length : 0;
      return { label: String(yy), values: vals.map(function (x, i) { return i < lim && avg ? x / avg * 100 : null; }) };
    });
    Ch.heat($('#tmSeason'), { compact: true, cols: C.MONTHS.map(function (x) { return x.charAt(0); }), rows: seasonRows, format: function (x) { return Math.round(x) + ' index'; } });
    // movers
    var mm = meta.add ? mk : 'business', dim = S.timeDim;
    var cw = curWin(), pwn = prevWin() || C.compareWindow(f.preset, cw, 'yoy'), set = {};
    rows.forEach(function (r) { var kk = C.normalizeKey(r[dim]); if (kk) set[kk] = C.normalizeText(r[dim]); });
    var mv = Object.keys(set).map(function (kk) {
      var rr = rows.filter(function (r) { return C.normalizeKey(r[dim]) === kk; });
      var a = C.timeMetrics(rr, T, cw)[mm] || 0, b = C.timeMetrics(rr, T, pwn)[mm] || 0;
      return { label: set[kk], a: a, b: b, d: a - b, g: C.growth(a, b) };
    }).filter(function (x) { return x.a || x.b; });
    var maxD = Math.max.apply(null, mv.map(function (x) { return Math.abs(x.d); }).concat([1]));
    var list = function (arr, cls, title) {
      return '<div><h4 class="mv-h ' + cls + '">' + title + '</h4>' + (arr.length ? '<ol class="movers">' + arr.map(function (x, i) {
        var good = TM[mm].inverse ? x.d < 0 : x.d > 0;
        return '<li style="--d:' + i * 70 + 'ms"><div class="mv-t"><b title="' + h(x.label) + '">' + h(x.label) + '</b>' + deltaChip(x.g, false, TM[mm].inverse, 'From ' + tmFmt(mm, x.b)) + '</div>' +
          '<div class="mv-bar"><i class="' + (good ? 'up' : 'down') + '" style="--w:' + (Math.abs(x.d) / maxD * 100).toFixed(1) + '%"></i></div>' +
          '<div class="mv-s">' + h(tmFmt(mm, x.b)) + ' → <b>' + h(tmFmt(mm, x.a)) + '</b> (' + (x.d >= 0 ? '+' : '−') + h(tmFmt(mm, Math.abs(x.d))) + ')</div></li>';
      }).join('') + '</ol>' : '<div class="empty">None</div>') + '</div>';
    };
    var sorted = mv.slice().sort(function (a, b) { return b.d - a.d; });
    var gain = sorted.filter(function (x) { return TM[mm].inverse ? x.d < 0 : x.d > 0; }), lose = sorted.filter(function (x) { return TM[mm].inverse ? x.d > 0 : x.d < 0; });
    if (TM[mm].inverse) gain.reverse(); else lose.reverse();
    $('#tmMovers').innerHTML = list(gain.slice(0, 6), 'up', '▲ Top gainers · ' + TM[mm].label) + list(lose.slice(0, 6), 'down', '▼ Top decliners · ' + TM[mm].label);
  }

  /* ================= AUTO-PLAY (presentation / TV mode) ================= */
  var PLAY_DIMS = ['dash', 'preset', 'month', 'focus'];
  var PLAY_TEXT = { dash: 'Rotate dashboards', preset: 'Rotate time view (MTD → QTD → YTD → R12M)', month: 'Step through months (time travel)', focus: 'Rotate sales focus (team → top 5 PICs)' };
  function loadPlayPrefs() {
    try { var p = JSON.parse(localStorage.getItem('sbs-play') || 'null'); if (p) { S.play.sec = p.sec || 10; S.play.dims = Object.assign(S.play.dims, p.dims || {}); } } catch (e) { /* */ }
  }
  function savePlayPrefs() { try { localStorage.setItem('sbs-play', JSON.stringify({ sec: S.play.sec, dims: S.play.dims })); } catch (e) { /* */ } }
  function playLists() {
    var y = S.filters.year, maxM = 0;
    S.rows.forEach(function (r) { if (r.year === y && r.month > maxM) maxM = r.month; });
    var months = []; for (var i = 1; i <= (maxM || 12); i++) months.push(i);
    var focus = [''];
    if (policy().scope !== 'OWN' && policy().seeFee) focus = focus.concat(C.topN(C.doneRows(S.rows.filter(function (r) { return r.year === y; })), 'sales_pic', 'fee', 5).map(function (x) { return x.label; }));
    return { dash: DASH.filter(can), preset: ['MONTH', 'QTD', 'YTD', 'R12M'], month: months, focus: focus };
  }
  function playApply(L) {
    var d = S.play.dims, ix = S.play.idx;
    if (d.preset) S.filters.preset = L.preset[ix.preset % L.preset.length];
    if (d.month) S.filters.monthTo = L.month[ix.month % L.month.length];
    if (d.focus) S.filters.sales = L.focus[ix.focus % L.focus.length];
    var target = d.dash ? L.dash[ix.dash % L.dash.length] : S.page;
    if (target !== S.page) go(target); else renderPage();
    playPill(L);
  }
  function playStep() {
    var L = playLists(), carry = true;
    var cur = L.dash.indexOf(S.page); if (cur >= 0) S.play.idx.dash = cur;
    PLAY_DIMS.forEach(function (d) {
      if (!carry || !S.play.dims[d] || L[d].length < 2) return;
      S.play.idx[d] = (S.play.idx[d] + 1) % L[d].length;
      carry = S.play.idx[d] === 0;
    });
    playApply(L);
  }
  function playSchedule() {
    clearTimeout(S.play.timer);
    if (!S.play.on) return;
    var bar = $('#playBar');
    if (bar) { bar.classList.remove('run'); void bar.offsetWidth; bar.style.setProperty('--dur', S.play.sec + 's'); bar.classList.add('run'); }
    S.play.timer = setTimeout(function () {
      if (!S.play.on) return;
      if ($('.modal-back') || document.hidden) return playSchedule(); // hold while editing or hidden
      playStep(); playSchedule();
    }, S.play.sec * 1000);
  }
  function playToggle(on) {
    S.play.on = on === undefined ? !S.play.on : on;
    if (S.play.on) {
      var L = playLists();
      S.play.idx.dash = Math.max(0, L.dash.indexOf(S.page));
      S.play.idx.preset = Math.max(0, L.preset.indexOf(S.filters.preset));
      S.play.idx.month = Math.max(0, L.month.indexOf(S.filters.monthTo));
      S.play.idx.focus = Math.max(0, L.focus.indexOf(S.filters.sales));
      if (S.play.dims.dash && L.dash.indexOf(S.page) < 0) { S.play.idx.dash = 0; playApply(L); } else playPill(L);
      toast('Auto-play on · every ' + S.play.sec + ' s');
    } else {
      var bar = $('#playBar'); if (bar) bar.classList.remove('run');
      toast('Auto-play paused');
    }
    document.body.classList.toggle('playing', S.play.on);
    syncPlayUi();
    playSchedule();
  }
  function playPill(L) {
    var pill = $('#playPill'); if (!pill) return;
    if (!S.play.on) { pill.hidden = true; return; }
    L = L || playLists();
    var meta = PAGES.filter(function (p) { return p.id === S.page; })[0];
    var parts = [meta ? meta.title.replace(' Performance', '').replace(' Overview', '') : S.page, PRESET_LABEL[S.filters.preset] + ' ' + periodLabel()];
    if (S.play.dims.focus) parts.push(S.filters.sales || 'Team');
    var total = 1, pos = 0, mult = 1;
    PLAY_DIMS.forEach(function (d) { if (S.play.dims[d] && L[d].length > 1) { pos += (S.play.idx[d] % L[d].length) * mult; mult *= L[d].length; total = mult; } });
    pill.hidden = false;
    pill.innerHTML = '<i></i>' + h(parts.join(' · ')) + ' <span class="faint">' + (pos + 1) + '/' + total + '</span>';
  }
  function syncPlayUi() {
    var b = $('#playBtn');
    if (b) { b.innerHTML = ic(S.play.on ? 'pause' : 'play'); b.setAttribute('aria-pressed', String(S.play.on)); b.classList.toggle('primary', S.play.on); }
    var st = $('#ppStart'); if (st) st.innerHTML = S.play.on ? ic('pause') + 'Pause' : ic('play') + 'Start';
    playPill();
  }
  function playPanel() {
    var ex = $('.play-panel'); if (ex) { ex.remove(); return; }
    var p = document.createElement('div'); p.className = 'play-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Auto-play settings');
    p.innerHTML = '<div class="pp-h"><b>' + ic('play') + ' Auto-play</b><button class="btn icon sm" data-x aria-label="Close">' + ic('x') + '</button></div>' +
      '<p class="faint">Presentation / TV mode. Each step re-renders the dashboard with its animations.</p>' +
      '<label class="f">Seconds per step<div class="pp-sec"><input class="inp" type="range" min="3" max="60" step="1" id="ppRange" value="' + Math.min(60, S.play.sec) + '"><input class="inp" type="number" min="3" max="600" id="ppSec" value="' + S.play.sec + '"></div></label>' +
      '<div class="pp-dims">' + PLAY_DIMS.map(function (d) { return '<label class="chk"><input type="checkbox" data-pd="' + d + '"' + (S.play.dims[d] ? ' checked' : '') + '> ' + h(PLAY_TEXT[d]) + '</label>'; }).join('') + '</div>' +
      '<p class="faint">Dashboards change every step. After a full round, the next ticked option advances. Esc pauses.</p>' +
      '<div class="pp-f"><button class="btn primary" id="ppStart"></button><button class="btn" id="ppNext">Next ›</button><button class="btn" id="ppFull">' + ic('executive') + 'Full screen</button></div>';
    document.body.appendChild(p);
    var setSec = function (v) { var n = Math.round(Number(v)); if (!(n >= 3)) n = 3; if (n > 600) n = 600; S.play.sec = n; $('#ppSec').value = n; $('#ppRange').value = Math.min(60, n); savePlayPrefs(); playSchedule(); };
    $('#ppRange').addEventListener('input', function () { setSec(this.value); });
    $('#ppSec').addEventListener('change', function () { setSec(this.value); });
    $$('[data-pd]', p).forEach(function (c) { c.addEventListener('change', function () { S.play.dims[c.getAttribute('data-pd')] = c.checked; savePlayPrefs(); playPill(); }); });
    $('#ppStart').addEventListener('click', function () { playToggle(); });
    $('#ppNext').addEventListener('click', function () { playStep(); playSchedule(); });
    $('#ppFull').addEventListener('click', function () {
      try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { toast('Full screen is not available here', 'error'); }
    });
    $('[data-x]', p).addEventListener('click', function () { p.remove(); });
    syncPlayUi();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && S.play.on && !$('.modal-back')) playToggle(false);
  });

  var VIEWS = { executive: viewExecutive, time: viewTime, sales: viewSales, ownership: function (v) { viewParty(v, 'OWNERSHIP'); }, customer: function (v) { viewParty(v, 'CUSTOMER'); },
    operations: viewOperations, financial: viewFinancial, transactions: viewTransactions, targets: viewTargets, import: viewImport, quality: viewQuality, admin: viewAdmin };

  /* ================= BOOT ================= */
  function loader(msg, isError) {
    var l = $('#loader'); if (!l) return;
    l.classList.remove('hide');
    $('p', l).innerHTML = msg;
    if (isError) $('.eq', l).style.display = 'none';
  }
  function hideLoader() { var l = $('#loader'); if (l) l.classList.add('hide'); }

  function load(isRefresh) {
    return A.bootstrap().then(function (d) {
      S.me = d.me; S.rows = d.rows || []; S.targets = d.targets || []; S.users = d.users || []; S.loadedAt = new Date();
      if (S.me.policy.scope === 'OWN') S.filters.sales = '';
      shell();
      route(); hideLoader();
      if (isRefresh) toast('Data refreshed · ' + S.rows.length + ' transactions', 'ok');
    }).catch(function (e) {
      if (e.status === 401 && S.mode === 'rest') return showLogin();
      loader('<b>Access not available</b><br>' + h(errMsg(e)) + '<br><br><button class="btn" id="retryBtn">Retry</button>', true);
      var rb = $('#retryBtn'); if (rb) rb.addEventListener('click', function () { location.reload(); });
    });
  }

  function showLogin() {
    var cfg = S.auth || {};
    hideLoader();
    document.getElementById('root').innerHTML = '<div class="login"><div class="card"><div class="brand" style="justify-content:center"><span class="logo">' + ic('ship') + '</span><div style="text-align:left"><b>Shipping Business</b><small>Professional Edition</small></div></div>' +
      '<p class="muted">Sign in with your registered company account.</p><div id="gsi" style="display:flex;justify-content:center;margin:16px 0"></div>' +
      (cfg.allow_dev_login ? '<form id="devForm" class="form-grid" style="grid-template-columns:1fr"><label class="f">Development login (disabled in production)<input class="inp" name="email" type="email" placeholder="admin@example.com" required></label><button class="btn primary">Sign in (dev)</button></form>' : '') +
      (!cfg.google_client_id && !cfg.allow_dev_login ? '<p class="err-text">No sign-in method configured. Set GOOGLE_CLIENT_ID on the server.</p>' : '') + '</div></div>';
    if (cfg.google_client_id) {
      var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = function () {
        google.accounts.id.initialize({ client_id: cfg.google_client_id, callback: function (resp) {
          A.loginGoogle(resp.credential).then(function () { load(); }).catch(function (e) { toast(errMsg(e), 'error'); });
        } });
        google.accounts.id.renderButton(document.getElementById('gsi'), { theme: 'filled_black', size: 'large', shape: 'pill' });
      };
      document.head.appendChild(s);
    }
    var df = $('#devForm');
    if (df) df.addEventListener('submit', function (e) { e.preventDefault(); A.loginDev(df.elements.email.value).then(function () { load(); }).catch(function (er) { toast(errMsg(er), 'error'); }); });
  }

  function start() {
    try { var t = localStorage.getItem('sbs-theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) { /* */ }
    loadPlayPrefs();
    var qp = /[?&]autoplay=(\d+)/.exec(location.search + location.hash); // e.g. index.html?autoplay=10 for a TV screen
    if (qp) { S.play.sec = Math.max(3, Number(qp[1])); setTimeout(function () { if (S.me) playToggle(true); }, 1500); }
    Ch.equalizer($('#loader .eqhost'), { values: [3, 6, 4, 8, 5, 9, 6, 7, 4, 8, 5, 6] });
    A.init().then(function (info) {
      S.mode = info.mode; S.auth = info.auth;
      window.addEventListener('hashchange', function () { if (S.me) route(); });
      load(false);
      // live refresh every 2 minutes for server-backed modes (skipped while editing)
      if (S.mode !== 'demo') setInterval(function () {
        if (document.hidden || $('.modal-back') || Object.keys(S.tg.dirty).length || S.page === 'import') return;
        A.bootstrap().then(function (d) { S.rows = d.rows; S.targets = d.targets; S.loadedAt = new Date(); renderPage(); }).catch(function () { /* keep current data */ });
      }, 120000);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
