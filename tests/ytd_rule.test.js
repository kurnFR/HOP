/* Confirmed business rules D8/D9/D11 (2026-12-11). Run with: node --test tests/*.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/calculations.js');

test('D9: YTD = JAN to as-of month, compared with the same months last year', () => {
  for (const [m, cur, ly] of [[12, 'JAN–DEC 2026', 'JAN–DEC 2025'], [6, 'JAN–JUN 2026', 'JAN–JUN 2025'], [1, 'JAN 2026', 'JAN 2025']]) {
    const w = C.timeWindow('YTD', 2026, m);
    assert.equal(C.windowLabel(w), cur);
    assert.equal(C.windowLabel(C.compareWindow('YTD', w, 'yoy')), ly, 'vs last year');
    assert.equal(C.windowLabel(C.compareWindow('YTD', w, 'prev')), ly, 'vs previous period is identical for YTD');
  }
});

test('D8: MTD = the whole as-of month; previous = last month, last year = same month', () => {
  const w = C.timeWindow('MONTH', 2026, 12);
  assert.equal(C.windowLabel(w), 'DEC 2026');
  assert.equal(C.windowLabel(C.compareWindow('MONTH', w, 'prev')), 'NOV 2026');
  assert.equal(C.windowLabel(C.compareWindow('MONTH', w, 'yoy')), 'DEC 2025');
  assert.equal(C.windowLabel(C.compareWindow('MONTH', C.timeWindow('MONTH', 2026, 1), 'prev')), 'DEC 2025', 'crosses year boundary');
});

test('D10: growth from a zero or missing base is "no base" (null)', () => {
  assert.equal(C.growth(100, 0), null);
  assert.equal(C.growth(100, null), null);
  assert.equal(C.growth(150, 100), 50);
});
