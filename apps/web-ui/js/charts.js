/**
 * SBSCharts - dependency-free, responsive, animated SVG/HTML charts.
 * Works in any browser sandbox (Google Apps Script HTML Service, static hosting, FastAPI static).
 * Animations respect prefers-reduced-motion and the global "rhythm" toggle (body.rhythm-off).
 */
var SBSCharts = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var PALETTE = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#60a5fa', '#fb7185', '#2dd4bf', '#a3e635', '#e879f9'];
  var uid = 0;

  /* ---------- helpers ---------- */
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  /** Max value whose quarter is a "nice" step (1, 2, 2.5, 5 x 10^n) so 4 gridlines get round labels. */
  function niceMax(v, ticks) {
    ticks = ticks || 4;
    if (!(v > 0)) return ticks;
    var raw = v / ticks, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p * ticks;
  }
  function defaultFmt(v) { return v === null || v === undefined ? '-' : Math.abs(v) >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(Math.round(v * 100) / 100); }
  function smoothPath(pts, minY, maxY) {
    if (!pts.length) return '';
    var clamp = function (y) { return minY === undefined ? y : Math.max(minY, Math.min(maxY, y)); };
    var d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, t = 0.18;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) * t).toFixed(1) + ',' + clamp(p1[1] + (p2[1] - p0[1]) * t).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) * t).toFixed(1) + ',' + clamp(p2[1] - (p3[1] - p1[1]) * t).toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }
  function gradient(defs, id, color, o1, o2, horizontal) {
    var g = el('linearGradient', { id: id, x1: 0, y1: 0, x2: horizontal ? 1 : 0, y2: horizontal ? 0 : 1 }, defs);
    el('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': o1 }, g);
    el('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': o2 }, g);
    return 'url(#' + id + ')';
  }

  /* ---------- tooltip ---------- */
  var tipEl = null;
  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'sbs-tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(evt, html) {
    var t = tip(); t.innerHTML = html; t.classList.add('show');
    var x = evt.clientX, y = evt.clientY, r = t.getBoundingClientRect();
    var left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 14)), top = y - r.height - 12;
    if (top < 8) top = y + 16;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); }
  document.addEventListener('scroll', hideTip, true);

  /* ---------- responsive mounting ---------- */
  var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) {
      var host = en.target, w = Math.round(en.contentRect.width);
      if (host.__chart && Math.abs(w - (host.__w || 0)) > 6) { host.classList.add('no-anim'); draw(host); }
    });
  }) : null;
  function draw(host) {
    var c = host.__chart; if (!c) return;
    host.__w = Math.round(host.clientWidth || host.getBoundingClientRect().width || 600);
    host.innerHTML = '';
    c.fn(host, c.cfg, Math.max(host.__w, 240));
  }
  function mount(host, fn, cfg) {
    if (!host) return;
    host.__chart = { fn: fn, cfg: cfg || {} };
    host.classList.remove('no-anim');
    draw(host);
    if (ro) ro.observe(host);
  }

  function legendHTML(items) {
    return '<div class="sbs-legend">' + items.map(function (s) {
      return '<span class="lg"><i style="background:' + s.color + (s.dashed ? ';background:repeating-linear-gradient(90deg,' + s.color + ' 0 4px,transparent 4px 7px)' : '') + '"></i>' + esc(s.name) + '</span>';
    }).join('') + '</div>';
  }

  /* ---------- combo: grouped/stacked bars + smooth lines (dual axis) ---------- */
  function combo(host, cfg, W) {
    var labels = cfg.labels || [], bars = cfg.bars || [], lines = cfg.lines || [];
    var H = cfg.height || 280, fmtL = cfg.format || defaultFmt, fmtR = cfg.formatRight || fmtL;
    bars.forEach(function (s, i) { s.color = s.color || PALETTE[i % PALETTE.length]; });
    lines.forEach(function (s, i) { s.color = s.color || PALETTE[(i + bars.length) % PALETTE.length]; });
    if (cfg.legend !== false) host.insertAdjacentHTML('beforeend', legendHTML(bars.concat(lines)));
    var hasRight = lines.some(function (l) { return l.axis === 'right'; });
    var compact = W < 480;
    var m = { t: 14, r: hasRight ? (compact ? 40 : 52) : 14, b: 30, l: compact ? 42 : 56 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b, n = labels.length || 1;
    var maxL = 0, maxR = 0;
    if (cfg.stacked) labels.forEach(function (_, i) { var s = 0; bars.forEach(function (b) { s += Math.max(0, b.values[i] || 0); }); maxL = Math.max(maxL, s); });
    else bars.forEach(function (b) { b.values.forEach(function (v) { maxL = Math.max(maxL, v || 0); }); });
    lines.forEach(function (l) { l.values.forEach(function (v) { if (v === null || v === undefined) return; if (l.axis === 'right') maxR = Math.max(maxR, v); else maxL = Math.max(maxL, v); }); });
    if (cfg.rightMin100) maxR = Math.max(maxR, 110);
    maxL = niceMax(maxL * 1.04); maxR = niceMax(maxR * 1.04);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', height: H, class: 'sbs-svg', role: 'img', 'aria-label': cfg.ariaLabel || 'chart' }, host);
    var defs = el('defs', {}, svg), id = 'c' + (++uid);
    var g = el('g', { transform: 'translate(' + m.l + ',' + m.t + ')' }, svg);
    var ticks = 4;
    for (var t = 0; t <= ticks; t++) {
      var y = ih - (ih * t / ticks);
      el('line', { x1: 0, x2: iw, y1: y, y2: y, class: 'grid' + (t === 0 ? ' base' : '') }, g);
      var tl = el('text', { x: -8, y: y + 4, class: 'axis', 'text-anchor': 'end' }, g); tl.textContent = fmtL(maxL * t / ticks, true);
      if (hasRight) { var tr = el('text', { x: iw + 8, y: y + 4, class: 'axis' }, g); tr.textContent = fmtR(maxR * t / ticks, true); }
    }
    var band = iw / n, skip = Math.ceil(n / Math.max(1, Math.floor(iw / (compact ? 34 : 46))));
    labels.forEach(function (lb, i) {
      if (i % skip !== 0) return;
      var tx = el('text', { x: band * i + band / 2, y: ih + 20, class: 'axis', 'text-anchor': 'middle' }, g); tx.textContent = lb;
    });
    if (cfg.refLineRight !== undefined && hasRight) {
      var ry = ih - ih * cfg.refLineRight / maxR;
      el('line', { x1: 0, x2: iw, y1: ry, y2: ry, class: 'refline' }, g);
      var rt = el('text', { x: iw - 4, y: ry - 5, class: 'axis ref', 'text-anchor': 'end' }, g); rt.textContent = cfg.refLabel || '';
    }
    // bars
    var groupW = band * (bars.length ? 0.72 : 0), bw = cfg.stacked ? groupW : groupW / Math.max(1, bars.length);
    bars.forEach(function (b, bi) {
      var fill = gradient(defs, id + 'b' + bi, b.color, 0.95, 0.35);
      b.values.forEach(function (v, i) {
        if (!v) return;
        var base = 0;
        if (cfg.stacked) for (var k = 0; k < bi; k++) base += Math.max(0, bars[k].values[i] || 0);
        var h = ih * v / maxL, x = band * i + (band - groupW) / 2 + (cfg.stacked ? 0 : bw * bi), yv = ih - h - ih * base / maxL;
        var r = el('rect', { x: x + 1, y: yv, width: Math.max(1, bw - 2), height: Math.max(0, h), rx: Math.min(6, bw / 3), fill: fill,
          class: 'bar anim-bar' + (cfg.highlight === i ? ' hl' : ''), style: '--d:' + (i * 45 + bi * 90) + 'ms' }, g);
        if (b.ghost) r.setAttribute('class', r.getAttribute('class') + ' ghost');
      });
    });
    // lines
    lines.forEach(function (l, li) {
      var max = l.axis === 'right' ? maxR : maxL, runs = [], cur = [];
      l.values.forEach(function (v, i) {
        if (v === null || v === undefined) { if (cur.length) runs.push(cur); cur = []; return; }
        cur.push([band * i + band / 2, ih - ih * v / max, v, i]);
      });
      if (cur.length) runs.push(cur);
      runs.forEach(function (pts) {
        if (l.area && pts.length > 1) {
          var area = smoothPath(pts, 0, ih) + ' L' + pts[pts.length - 1][0] + ',' + ih + ' L' + pts[0][0] + ',' + ih + ' Z';
          el('path', { d: area, fill: gradient(defs, id + 'a' + li + pts[0][3], l.color, 0.35, 0), class: 'anim-fade', style: '--d:300ms' }, g);
        }
        el('path', { d: pts.length > 1 ? smoothPath(pts, 0, ih) : 'M' + pts[0][0] + ',' + pts[0][1] + ' l0.01,0', fill: 'none', stroke: l.color, 'stroke-width': l.width || 2.6,
          'stroke-dasharray': l.dashed ? '6 5' : null, pathLength: l.dashed ? null : 1, class: (l.dashed ? 'anim-fade' : 'anim-line') + ' line', 'stroke-linecap': 'round', style: '--d:' + (200 + li * 150) + 'ms' }, g);
        pts.forEach(function (p, pi) {
          el('circle', { cx: p[0], cy: p[1], r: 3.4, fill: 'var(--panel-solid)', stroke: l.color, 'stroke-width': 2, class: 'dot anim-pop', style: '--d:' + (500 + pi * 50) + 'ms' }, g);
        });
        if (!l.dashed && l.pulse !== false) {
          var lp = pts[pts.length - 1];
          el('circle', { cx: lp[0], cy: lp[1], r: 4, fill: l.color, class: 'pulse-ring' }, g);
        }
      });
    });
    // scanner (rhythm sweep)
    if (cfg.scanner !== false) {
      var lg = el('linearGradient', { id: id + 'sc', x1: 0, y1: 0, x2: 1, y2: 0 }, defs), sg = 'url(#' + id + 'sc)';
      el('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': 0 }, lg);
      el('stop', { offset: '50%', 'stop-color': '#fff', 'stop-opacity': 0.09 }, lg);
      el('stop', { offset: '100%', 'stop-color': '#fff', 'stop-opacity': 0 }, lg);
      el('rect', { x: -60, y: 0, width: 60, height: ih, fill: sg, class: 'scanner', style: '--w:' + (iw + 60) + 'px' }, g);
    }
    // hit areas
    labels.forEach(function (lb, i) {
      var hit = el('rect', { x: band * i, y: 0, width: band, height: ih, fill: 'transparent', class: 'hit' }, g);
      function show(evt) {
        var html = '<b>' + esc(cfg.tipTitle ? cfg.tipTitle(i) : lb) + '</b>';
        bars.concat(lines).forEach(function (s) {
          var v = s.values[i], f = s.axis === 'right' ? fmtR : fmtL;
          html += '<div><i style="background:' + s.color + '"></i>' + esc(s.name) + '<span>' + esc(v === null || v === undefined ? 'Not set' : f(v)) + '</span></div>';
        });
        showTip(evt, html);
        hit.setAttribute('class', 'hit on');
      }
      hit.addEventListener('pointermove', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', function () { hideTip(); hit.setAttribute('class', 'hit'); });
      if (cfg.onClick) { hit.style.cursor = 'pointer'; hit.addEventListener('click', function () { cfg.onClick(i); }); }
    });
  }


  /* ---------- diverging bars (growth %: up = green, down = red) ---------- */
  function diverging(host, cfg, W) {
    var labels = cfg.labels || [], vals = cfg.values || [], H = cfg.height || 240, fmt = cfg.format || function (v) { return (v > 0 ? '+' : '') + Math.round(v * 10) / 10 + '%'; };
    var inverse = !!cfg.inverse, m = { t: 18, r: 10, b: 28, l: W < 480 ? 40 : 50 }, iw = W - m.l - m.r, ih = H - m.t - m.b, n = labels.length || 1;
    var maxAbs = 0; vals.forEach(function (v) { if (v !== null && v !== undefined) maxAbs = Math.max(maxAbs, Math.abs(v)); });
    var max = niceMax(maxAbs * 1.1 || 10, 2), zero = ih / 2;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', height: H, class: 'sbs-svg', role: 'img', 'aria-label': cfg.ariaLabel || 'growth chart' }, host);
    var defs = el('defs', {}, svg), id = 'd' + (++uid), g = el('g', { transform: 'translate(' + m.l + ',' + m.t + ')' }, svg);
    var up = gradient(defs, id + 'u', '#34d399', 0.95, 0.4), dn = gradient(defs, id + 'n', '#fb7185', 0.4, 0.95);
    [-1, -0.5, 0, 0.5, 1].forEach(function (t) {
      var y = zero - t * zero;
      el('line', { x1: 0, x2: iw, y1: y, y2: y, class: 'grid' + (t === 0 ? ' base' : '') }, g);
      var tl = el('text', { x: -8, y: y + 4, class: 'axis', 'text-anchor': 'end' }, g); tl.textContent = fmt(max * t).replace('+', '');
    });
    var band = iw / n, bw = Math.max(4, band * 0.6), skip = Math.ceil(n / Math.max(1, Math.floor(iw / (W < 480 ? 34 : 46))));
    labels.forEach(function (lb, i) {
      var v = vals[i];
      if (i % skip === 0) { var tx = el('text', { x: band * i + band / 2, y: ih + 20, class: 'axis', 'text-anchor': 'middle' }, g); tx.textContent = lb; }
      if (v === null || v === undefined) {
        el('circle', { cx: band * i + band / 2, cy: zero, r: 2.5, class: 'gauge-tick', fill: 'none' }, g);
      } else {
        var hgt = Math.min(zero, Math.abs(v) / max * zero), pos = v >= 0, good = inverse ? !pos : pos;
        el('rect', { x: band * i + (band - bw) / 2, y: pos ? zero - hgt : zero, width: bw, height: Math.max(1, hgt), rx: Math.min(5, bw / 3),
          fill: good ? up : dn, class: 'bar anim-bar', style: '--d:' + (i * 55) + 'ms;transform-origin:50% ' + (pos ? '100%' : '0%') }, g);
        if (W > 420 && hgt > 0) { var vl = el('text', { x: band * i + band / 2, y: pos ? zero - hgt - 5 : zero + hgt + 12, 'text-anchor': 'middle', class: 'axis val-lbl anim-fade', style: '--d:' + (400 + i * 55) + 'ms' }, g); vl.textContent = fmt(v); }
      }
      var hit = el('rect', { x: band * i, y: 0, width: band, height: ih, fill: 'transparent', class: 'hit' }, g);
      var show = function (evt) { showTip(evt, '<b>' + esc(cfg.tipTitle ? cfg.tipTitle(i) : lb) + '</b><div>' + esc(cfg.name || 'Growth') + '<span>' + esc(v === null || v === undefined ? 'No base' : fmt(v)) + '</span></div>' + (cfg.tipExtra ? cfg.tipExtra(i) : '')); hit.setAttribute('class', 'hit on'); };
      hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', function () { hideTip(); hit.setAttribute('class', 'hit'); });
    });
  }

  /* ---------- donut ---------- */
  function donut(host, cfg, W) {
    var items = (cfg.items || []).filter(function (x) { return x.value > 0; });
    var total = items.reduce(function (s, x) { return s + x.value; }, 0);
    var size = Math.min(cfg.size || 200, W - 10), r = size / 2 - 14, c = 2 * Math.PI * r, fmt = cfg.format || defaultFmt;
    var wrap = document.createElement('div'); wrap.className = 'donut-wrap'; host.appendChild(wrap);
    var svg = el('svg', { viewBox: '0 0 ' + size + ' ' + size, width: size, height: size, class: 'sbs-svg donut', role: 'img', 'aria-label': cfg.ariaLabel || 'distribution' }, wrap);
    el('circle', { cx: size / 2, cy: size / 2, r: r, fill: 'none', class: 'donut-track', 'stroke-width': 18 }, svg);
    var acc = 0;
    items.forEach(function (it, i) {
      it.color = it.color || PALETTE[i % PALETTE.length];
      var len = total ? c * it.value / total : 0;
      var seg = el('circle', { cx: size / 2, cy: size / 2, r: r, fill: 'none', stroke: it.color, 'stroke-width': 18, 'stroke-linecap': 'butt',
        'stroke-dasharray': Math.max(0, len - 2) + ' ' + c, 'stroke-dashoffset': -acc, transform: 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')',
        class: 'seg anim-seg', style: '--d:' + (i * 120) + 'ms;--len:' + len + 'px' }, svg);
      acc += len;
      seg.addEventListener('pointermove', function (e) { showTip(e, '<b>' + esc(it.label) + '</b><div>' + esc(fmt(it.value)) + '<span>' + (total ? (it.value / total * 100).toFixed(1) : 0) + '%</span></div>'); });
      seg.addEventListener('pointerleave', hideTip);
      if (cfg.onClick) { seg.style.cursor = 'pointer'; seg.addEventListener('click', function () { cfg.onClick(it); }); }
    });
    var t1 = el('text', { x: size / 2, y: size / 2 - 2, 'text-anchor': 'middle', class: 'donut-value' }, svg); t1.textContent = cfg.centerValue !== undefined ? cfg.centerValue : fmt(total);
    var t2 = el('text', { x: size / 2, y: size / 2 + 18, 'text-anchor': 'middle', class: 'donut-label' }, svg); t2.textContent = cfg.centerLabel || 'Total';
    var lg = document.createElement('ul'); lg.className = 'donut-legend';
    lg.innerHTML = items.map(function (it) {
      return '<li><i style="background:' + it.color + '"></i><span class="n">' + esc(it.label) + '</span><span class="v">' + esc(fmt(it.value)) + '</span><span class="p">' + (total ? (it.value / total * 100).toFixed(0) : 0) + '%</span></li>';
    }).join('') || '<li class="muted">No data</li>';
    wrap.appendChild(lg);
  }

  /* ---------- gauge (achievement) ---------- */
  function gauge(host, cfg, W) {
    var size = Math.min(cfg.size || 220, W), h = size * 0.62, r = size / 2 - 16, cx = size / 2, cy = size / 2 + 4;
    var v = cfg.value, bandName = v === null || v === undefined ? 'notset' : v >= 100 ? 'achieved' : v >= 80 ? 'near' : 'behind';
    var colors = { achieved: '#34d399', near: '#fbbf24', behind: '#fb7185', notset: '#64748b' };
    var svg = el('svg', { viewBox: '0 0 ' + size + ' ' + h, width: size, height: h, class: 'sbs-svg gauge ' + bandName, role: 'img', 'aria-label': (cfg.label || 'Achievement') + ' ' + (v === null ? 'not set' : v + '%') }, host);
    var defs = el('defs', {}, svg), id = 'g' + (++uid);
    var grad = el('linearGradient', { id: id, x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    el('stop', { offset: '0%', 'stop-color': '#a78bfa' }, grad);
    el('stop', { offset: '100%', 'stop-color': colors[bandName] }, grad);
    var arc = 'M' + (cx - r) + ',' + cy + ' A' + r + ',' + r + ' 0 0 1 ' + (cx + r) + ',' + cy;
    el('path', { d: arc, fill: 'none', class: 'gauge-track', 'stroke-width': 14, 'stroke-linecap': 'round' }, svg);
    var pct = v === null || v === undefined ? 0 : Math.max(0, Math.min(v, 100)) / 100;
    if (pct > 0) el('path', { d: arc, fill: 'none', stroke: 'url(#' + id + ')', 'stroke-width': 14, 'stroke-linecap': 'round', pathLength: 1,
      'stroke-dasharray': pct + ' 1', class: 'gauge-fill anim-gauge', style: '--p:' + pct }, svg);
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI - Math.PI * i / 10, x1 = cx + Math.cos(a) * (r - 13), y1 = cy - Math.sin(a) * (r - 13), x2 = cx + Math.cos(a) * (r - (i % 5 ? 17 : 21)), y2 = cy - Math.sin(a) * (r - (i % 5 ? 17 : 21));
      el('line', { x1: x1, y1: y1, x2: x2, y2: y2, class: 'gauge-tick' }, svg);
    }
    var t = el('text', { x: cx, y: cy - 12, 'text-anchor': 'middle', class: 'gauge-value' }, svg);
    t.textContent = v === null || v === undefined ? 'Not Set' : (Math.round(v * 10) / 10) + '%';
    if (cfg.label) { var l = el('text', { x: cx, y: cy + 2, 'text-anchor': 'middle', class: 'gauge-label' }, svg); l.textContent = cfg.label; }
    if (v > 100) { var o = el('text', { x: cx, y: 20, 'text-anchor': 'middle', class: 'gauge-over' }, svg); o.textContent = '▲ ' + (Math.round((v - 100) * 10) / 10) + '% above target'; }
  }

  /* ---------- ranking bars (HTML) ---------- */
  function ranking(host, cfg) {
    var items = cfg.items || [], max = cfg.max || Math.max.apply(null, items.map(function (x) { return x.value; }).concat([1]));
    var fmt = cfg.format || defaultFmt;
    var html = '<ol class="rank">' + items.map(function (it, i) {
      var w = it.pct !== undefined && it.pct !== null ? Math.min(100, it.pct) : (max ? it.value / max * 100 : 0);
      var color = it.color || PALETTE[i % PALETTE.length];
      return '<li class="rank-row' + (cfg.onClick ? ' clickable' : '') + '" data-i="' + i + '" tabindex="' + (cfg.onClick ? 0 : -1) + '" style="--d:' + (i * 60) + 'ms">' +
        '<span class="rk">' + (i + 1) + '</span><div class="rb"><div class="rt"><span class="rn" title="' + esc(it.label) + '">' + esc(it.label) + '</span>' +
        '<span class="rv">' + esc(fmt(it.value)) + (it.badge ? ' ' + it.badge : '') + '</span></div>' +
        '<div class="track"><div class="fill" style="--w:' + w.toFixed(1) + '%;--c:' + color + '"></div>' + (it.marker ? '<i class="marker" style="left:' + Math.min(100, it.marker) + '%"></i>' : '') + '</div>' +
        (it.sub ? '<div class="rs">' + it.sub + '</div>' : '') + '</div></li>';
    }).join('') + '</ol>';
    host.innerHTML = items.length ? html : '<div class="empty">No data for the selected filters</div>';
    if (cfg.onClick) host.querySelectorAll('.rank-row').forEach(function (row) {
      function go() { cfg.onClick(items[Number(row.getAttribute('data-i'))]); }
      row.addEventListener('click', go);
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* ---------- sparkline ---------- */
  function sparkline(host, cfg, W) {
    var vals = cfg.values || [], H = cfg.height || 38, max = Math.max.apply(null, vals.concat([1])), min = Math.min.apply(null, vals.concat([0]));
    var w = Math.max(60, W), pts = vals.map(function (v, i) { return [vals.length > 1 ? i * (w - 6) / (vals.length - 1) + 3 : w / 2, H - 4 - (H - 10) * ((v || 0) - min) / ((max - min) || 1)]; });
    var svg = el('svg', { viewBox: '0 0 ' + w + ' ' + H, width: '100%', height: H, class: 'sbs-svg spark', 'aria-hidden': 'true', preserveAspectRatio: 'none' }, host);
    var defs = el('defs', {}, svg), id = 's' + (++uid), color = cfg.color || PALETTE[0];
    if (pts.length > 1) {
      el('path', { d: smoothPath(pts, 0, H) + ' L' + pts[pts.length - 1][0] + ',' + H + ' L' + pts[0][0] + ',' + H + ' Z', fill: gradient(defs, id, color, 0.35, 0), class: 'anim-fade' }, svg);
      el('path', { d: smoothPath(pts, 0, H), fill: 'none', stroke: color, 'stroke-width': 2, pathLength: 1, class: 'anim-line', 'vector-effect': 'non-scaling-stroke' }, svg);
      var lp = pts[pts.length - 1];
      el('circle', { cx: lp[0], cy: lp[1], r: 3, fill: color, class: 'pulse-ring' }, svg);
    }
  }

  /* ---------- equalizer (rhythm of the business) ---------- */
  function equalizer(host, cfg) {
    var vals = cfg.values || [], max = Math.max.apply(null, vals.concat([1])), labels = cfg.labels || [];
    host.innerHTML = '<div class="eq" aria-hidden="true">' + vals.map(function (v, i) {
      var h = 18 + 82 * (v || 0) / max;
      var dur = (0.9 + (1 - (v || 0) / max) * 0.9).toFixed(2);
      return '<span class="eq-bar" title="' + esc(labels[i] || '') + '" style="--h:' + h.toFixed(0) + '%;--dur:' + dur + 's;--d:' + (i * 0.11).toFixed(2) + 's;--c:' + PALETTE[i % 5] + '"></span>';
    }).join('') + '</div>';
  }

  /* ---------- heat strip (month x entity) ---------- */
  function heat(host, cfg) {
    var rows = cfg.rows || [], cols = cfg.cols || [], fmt = cfg.format || defaultFmt;
    var html = '<div class="heat' + (cfg.compact ? ' compact' : '') + '" style="--cols:' + cols.length + '"><span></span>' + cols.map(function (c) { return '<span class="hc">' + esc(c) + '</span>'; }).join('');
    rows.forEach(function (r, ri) {
      html += '<span class="hr" title="' + esc(r.label) + '">' + esc(r.label) + '</span>';
      r.values.forEach(function (v, ci) {
        var cls = v === null || v === undefined ? 'notset' : v >= 100 ? 'achieved' : v >= 80 ? 'near' : 'behind';
        var o = v === null || v === undefined ? 1 : Math.max(0.25, Math.min(1, v / 120));
        html += '<span class="cell ' + cls + '" style="--o:' + o.toFixed(2) + ';--d:' + ((ri * cols.length + ci) * 12) + 'ms" data-tip="' + esc(r.label + ' · ' + cols[ci] + ': ' + (v === null || v === undefined ? 'Not set' : fmt(v))) + '">' + (v === null || v === undefined ? '' : Math.round(v)) + '</span>';
      });
    });
    host.innerHTML = html + '</div>';
    host.querySelectorAll('.cell').forEach(function (c) {
      c.addEventListener('pointermove', function (e) { showTip(e, esc(c.getAttribute('data-tip'))); });
      c.addEventListener('pointerleave', hideTip);
    });
  }

  return {
    PALETTE: PALETTE, esc: esc, showTip: showTip, hideTip: hideTip, niceMax: niceMax,
    combo: function (h, c) { mount(h, combo, c); },
    donut: function (h, c) { mount(h, donut, c); },
    diverging: function (h, c) { mount(h, diverging, c); },
    gauge: function (h, c) { mount(h, gauge, c); },
    sparkline: function (h, c) { mount(h, sparkline, c); },
    ranking: ranking, equalizer: equalizer, heat: heat
  };
})();
