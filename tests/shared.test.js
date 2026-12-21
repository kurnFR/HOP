/* Shared engine tests: run with `node --test tests/`  (Node 18+) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../shared/calculations.js');
const R = require('../shared/rbac.js');
const Core = require('../shared/server-core.js');

const FX = path.join(__dirname, '..', 'shared', 'fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(FX, 'expected_results.json'), 'utf8'));
const table = C.parseCSV(fs.readFileSync(path.join(FX, 'golden_transactions.csv'), 'utf8'));
const targets = C.parseCSV(fs.readFileSync(path.join(FX, 'golden_targets.csv'), 'utf8')).slice(1)
  .map((r, i) => ({ id: 't' + i, target_type: r[0], entity: r[1], year: Number(r[2]), month: Number(r[3]), target_amount: Number(r[4]) }));
const imported = C.mapImportRows(table, expected.import.year);
const rows = imported.rows.map((r, i) => Object.assign({ id: 'r' + i, version: 1 }, r));
const P = expected.period;

test('import maps the workbook layout (duplicate FREIGHT, summary row, leading zeros)', () => {
  assert.equal(imported.rows.length, expected.import.rows);
  assert.equal(imported.rejected.length, expected.import.nonDataRows);
  assert.equal(imported.rows.filter(r => r._errors.some(e => e.severity === 'error')).length, expected.import.rejected);
  expected.import.leadingZeroNumbers.forEach(n => assert.ok(rows.some(r => r.transaction_number === n), n));
  assert.deepEqual(rows.filter(r => r._flags.includes('TOTAL_BUSINESS_COMPUTED')).map(r => r.transaction_number), expected.import.computedTotalBusiness);
  assert.equal(rows.find(r => r.transaction_number === '004').total_business, null, 'cancelled rows get no computed business');
  const r6 = rows.find(r => r.transaction_number === '006');
  assert.equal(r6.total_business, 300000000);
  assert.ok(r6._flags.includes('TOTAL_BUSINESS_COMPUTED'));
  assert.equal(r6.freight_description, '40 EXC');
  assert.equal(r6.freight_rate, 40000);
  const r5 = rows.find(r => r.transaction_number === '005');
  assert.equal(r5.demurrage, null);
  assert.equal(r5.demurrage_note, 'NON DEMM');
  assert.equal(r5.prorate, 'CQD');
});

test('invoice equivalents: 0.5 + 0.5 = 1, amounts are not re-weighted', () => {
  assert.equal(C.invoiceEquivalents(rows), expected.invoiceEquivalents.all);
  assert.equal(C.invoiceEquivalents(C.doneRows(rows)), expected.invoiceEquivalents.done);
  const split = rows.filter(r => r.number_of_shipment === 0.5);
  assert.equal(C.sum(split, 'fee'), 10000000);
});

test('sales achievement uses DONE FEE and only target-covered months', () => {
  const perf = C.performance(rows, targets, 'SALES', P);
  for (const name of ['ANDI', 'BELLA']) {
    const p = perf.find(x => x.entity === name), e = expected.sales[name];
    assert.equal(p.realization, e.realization, name + ' realization');
    assert.equal(p.coveredRealization, e.covered, name + ' covered');
    assert.equal(p.target, e.target, name + ' target');
    assert.equal(p.achievement, e.achievement, name + ' achievement');
  }
  const t = C.performanceTotal(rows, targets, 'SALES', P), e = expected.sales._team;
  assert.equal(t.realization, e.realization);
  assert.equal(t.coveredRealization, e.covered);
  assert.equal(t.uncoveredRealization, e.uncovered);
  assert.equal(t.target, e.target);
  assert.equal(t.achievement, e.achievement);
});

test('ownership and customer use DONE TOTAL BUSINESS; missing target => Not Set (null)', () => {
  for (const [type, key] of [['OWNERSHIP', 'ownership'], ['CUSTOMER', 'customer']]) {
    const perf = C.performance(rows, targets, type, P);
    for (const name of Object.keys(expected[key])) {
      const p = perf.find(x => x.entity === name), e = expected[key][name];
      assert.equal(p.realization, e.realization, type + ' ' + name);
      assert.equal(p.target, e.target, type + ' ' + name + ' target');
      assert.equal(p.achievement, e.achievement, type + ' ' + name + ' achievement');
    }
  }
});

test('effective fee rate and performance rule', () => {
  assert.equal(C.effectiveFeeRate(C.doneRows(rows)), expected.effectiveFeeRateDone);
  for (const [stay, label] of Object.entries(expected.performanceRule)) assert.equal(C.classifyPerformance(Number(stay)), label);
  const mismatched = rows.filter(r => C.derive(r)._flags.includes('PERFORMANCE_RULE_MISMATCH')).map(r => r.transaction_number);
  assert.deepEqual(mismatched, expected.performanceMismatchRows);
});

test('status filter never changes achievement', () => {
  const onlyCancel = C.filterRows(rows, C.achievementScope({ status: 'CANCEL' }));
  assert.equal(C.performanceTotal(onlyCancel, targets, 'SALES', P).achievement, expected.sales._team.achievement);
});

/* ---------------- server core + RBAC ---------------- */
function memStore(seed) {
  let n = 0; const s = { rows: [], targets: [], users: seed.users, audit: [] };
  return {
    getRows: () => s.rows, insertRow: r => s.rows.push(r), updateRow: r => { s.rows = s.rows.map(x => x.id === r.id ? r : x); },
    getTargets: () => s.targets, putTarget: t => { const i = s.targets.findIndex(x => x.id === t.id); i >= 0 ? s.targets[i] = t : s.targets.push(t); },
    deleteTarget: id => { s.targets = s.targets.filter(x => x.id !== id); }, getUsers: () => s.users,
    putUser: u => { const i = s.users.findIndex(x => x.email === u.email); i >= 0 ? s.users[i] = u : s.users.push(u); },
    appendAudit: a => s.audit.push(a), getAudit: () => s.audit, withLock: fn => fn(), now: () => '2026-12-11T00:00:00.000Z', uuid: () => 'id' + (++n), _s: s
  };
}
const USERS = [
  { email: 'admin@x.com', name: 'Admin', role: 'ADMIN', sales_pic: '', active: true },
  { email: 'andi@x.com', name: 'Andi', role: 'SALES', sales_pic: 'ANDI', active: true },
  { email: 'ops@x.com', name: 'Ops', role: 'OPERATIONS', sales_pic: '', active: true },
  { email: 'mgmt@x.com', name: 'Mgmt', role: 'MANAGEMENT', sales_pic: '', active: true },
  { email: 'old@x.com', name: 'Old', role: 'ADMIN', sales_pic: '', active: false }
];
function setup() {
  const store = memStore({ users: JSON.parse(JSON.stringify(USERS)) });
  const core = Core.create(store);
  const u = e => store.getUsers().find(x => x.email === e);
  const res = core.importTable(u('admin@x.com'), table, 2026, 'skip', true);
  core.saveTargets(u('admin@x.com'), targets.map(t => ({ ...t, id: undefined })));
  return { store, core, u };
}

test('import commit via core, then idempotent re-import skips existing', () => {
  const { store, core, u } = setup();
  assert.equal(store.getRows().length, 6);
  const again = core.importTable(u('admin@x.com'), table, 2026, 'skip', false);
  assert.equal(again.summary.skip, 6);
  assert.equal(again.summary.insert, 0);
});

test('RBAC: sales sees only own rows/targets; ops has fee masked; inactive user rejected', () => {
  const { core, u } = setup();
  const s = core.bootstrap(u('andi@x.com'));
  assert.ok(s.rows.length > 0 && s.rows.every(r => r.sales_pic === 'ANDI'));
  assert.ok(s.targets.every(t => t.target_type === 'SALES' && t.entity === 'ANDI'));
  assert.equal(s.users, undefined);
  const o = core.bootstrap(u('ops@x.com'));
  assert.ok(o.rows.every(r => r.fee === null));
  assert.ok(o.targets.every(t => t.target_type !== 'SALES'));
  assert.throws(() => core.bootstrap(u('old@x.com')), /FORBIDDEN/);
  assert.throws(() => core.bootstrap(undefined), /FORBIDDEN/);
});

test('RBAC: writes are enforced server-side', () => {
  const { store, core, u } = setup();
  const bella = store.getRows().find(r => r.sales_pic === 'BELLA');
  assert.throws(() => core.saveTransaction(u('andi@x.com'), { ...bella }), /NOT_FOUND|FORBIDDEN/);
  const mine = store.getRows().find(r => r.sales_pic === 'ANDI');
  const saved = core.saveTransaction(u('andi@x.com'), { ...mine, sales_pic: 'BELLA', notes: 'updated' });
  assert.equal(saved.sales_pic, 'ANDI', 'sales cannot reassign PIC');
  assert.equal(saved.version, 2);
  assert.throws(() => core.saveTransaction(u('mgmt@x.com'), { ...saved }), /FORBIDDEN/);
  assert.throws(() => core.saveTargets(u('mgmt@x.com'), [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 5, target_amount: 1 }]), /FORBIDDEN/);
  assert.throws(() => core.importTable(u('andi@x.com'), table, 2026, 'skip', true), /FORBIDDEN/);
  assert.throws(() => core.listUsers(u('ops@x.com')), /FORBIDDEN/);
  // ops can only change operational fields; fee is preserved
  const opsEdit = core.saveTransaction(u('ops@x.com'), { ...saved, fee: 1, issue: 'Weather delay', total_business: 1 });
  const stored = store.getRows().find(r => r.id === saved.id);
  assert.equal(stored.fee, mine.fee);
  assert.equal(stored.total_business, mine.total_business);
  assert.equal(stored.issue, 'Weather delay');
  assert.equal(opsEdit.fee, null, 'fee masked in response for ops');
});

test('optimistic concurrency, duplicates, validation and soft delete', () => {
  const { store, core, u } = setup();
  const r = store.getRows()[0];
  core.saveTransaction(u('admin@x.com'), { ...r, notes: 'first' });
  assert.throws(() => core.saveTransaction(u('admin@x.com'), { ...r, notes: 'stale' }), /CONFLICT/);
  assert.throws(() => core.saveTransaction(u('admin@x.com'), { ...r, id: undefined, version: undefined }), /already exists/);
  assert.throws(() => core.saveTransaction(u('admin@x.com'), { transaction_number: '900', year: 2026, month: 13, sales_pic: 'X', project_status: 'DONE', number_of_shipment: 1 }), /VALIDATION/);
  const cur = store.getRows()[0];
  assert.throws(() => core.deleteTransaction(u('andi@x.com'), cur.id, cur.version), /FORBIDDEN/);
  core.deleteTransaction(u('admin@x.com'), cur.id, cur.version);
  assert.equal(core.bootstrap(u('admin@x.com')).rows.length, 5);
  assert.ok(store._s.audit.some(a => a.action === 'DELETE'));
});

test('targets: upsert, clear with null, reject non-positive', () => {
  const { core, u } = setup();
  const a = u('admin@x.com');
  let res = core.saveTargets(a, [{ target_type: 'SALES', entity: 'andi', year: 2026, month: 3, target_amount: 25000000 }]);
  assert.equal(res.targets.filter(t => t.entity === 'ANDI' && t.month === 3).length, 1, 'upsert, no duplicate');
  assert.equal(res.targets.find(t => t.entity === 'ANDI' && t.month === 3).target_amount, 25000000);
  res = core.saveTargets(a, [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 3, target_amount: null }]);
  assert.equal(res.removed, 1);
  assert.throws(() => core.saveTargets(a, [{ target_type: 'SALES', entity: 'ANDI', year: 2026, month: 3, target_amount: -5 }]), /greater than zero/);
  assert.throws(() => core.saveTargets(a, [{ target_type: 'PROFIT', entity: 'ANDI', year: 2026, month: 3, target_amount: 5 }]), /Invalid target type/);
});

test('users: admin cannot lock themselves out; sales must link a PIC', () => {
  const { core, u } = setup();
  assert.throws(() => core.saveUser(u('admin@x.com'), { email: 'admin@x.com', role: 'SALES', sales_pic: 'A' }), /own admin/);
  assert.throws(() => core.saveUser(u('admin@x.com'), { email: 'new@x.com', role: 'SALES' }), /linked to a Sales PIC/);
  const users = core.saveUser(u('admin@x.com'), { email: 'New@X.com', name: 'New', role: 'SALES', sales_pic: 'citra' });
  assert.ok(users.some(x => x.email === 'new@x.com' && x.sales_pic === 'CITRA'));
});

test('CSV export guards against spreadsheet formula injection', () => {
  const csv = C.toCSV([{ a: '=HYPERLINK("x")', b: 'ok, "quoted"' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /"ok, ""quoted"""/);
});

/* ---------------- time intelligence ---------------- */
test('time windows: presets, cross-year rolling, comparison shifts, labels', () => {
  const w = expected.time.windows;
  assert.deepEqual(C.timeWindow('QTD', 2026, 5), w.QTD_2026_05);
  assert.deepEqual(C.timeWindow('R3M', 2026, 2), w.R3M_2026_02);
  assert.equal(C.compareWindow('R12M', C.timeWindow('R12M', 2026, 4), 'prev')[0], w.R12M_2026_04_prev_first);
  assert.deepEqual(C.compareWindow('QTD', C.timeWindow('QTD', 2026, 5), 'prev'), w.QTD_2026_05_prev);
  assert.equal(C.windowLabel(C.timeWindow('R12M', 2026, 4)), w.R12M_2026_04_label);
  assert.equal(C.compareWindow('YTD', [202601], 'none'), null);
});

test('time compare: MoM growth, pp change for ratios, null growth without a base', () => {
  const e = expected.time.MONTH_prev, t = C.timeCompare(rows, targets, 'MONTH', 2026, 4, 'prev');
  assert.equal(t.label, e.label); assert.equal(t.compareLabel, e.compareLabel);
  for (const k of Object.keys(e.current)) assert.equal(t.current[k], e.current[k], 'current ' + k);
  for (const k of Object.keys(e.previous)) assert.equal(t.previous[k], e.previous[k], 'previous ' + k);
  for (const k of Object.keys(e.change)) assert.equal(t.change[k], e.change[k], 'change ' + k);
  const y = C.timeCompare(rows, targets, 'MONTH', 2026, 4, 'yoy');
  assert.equal(y.compareLabel, expected.time.MONTH_yoy.compareLabel);
  for (const k of Object.keys(expected.time.MONTH_yoy.change)) assert.equal(y.change[k], null, k);
  const ytd = C.timeCompare(rows, targets, 'YTD', 2026, 4, 'yoy'), ey = expected.time.YTD_yoy;
  assert.equal(ytd.label, ey.label);
  for (const k of Object.keys(ey.current)) assert.equal(ytd.current[k], ey.current[k], k);
  assert.equal(ytd.change.fee, null);
  assert.equal(C.timeSeries(rows, targets, 'fee', 202604, 3).map(x => x.value).join(), '0,20000000,12000000');
});

test('Operations import updates apply the same field limits as editing', () => {
  const { core, u, store } = setup();
  const row = table[1].slice();
  row[4] = 'CHANGED'; row[17] = '100'; row[20] = '200'; row[27] = 'Delayed';
  const before = {...store.getRows()[0]};
  const result = core.importTable(u('ops@x.com'), [table[0], row], 2026, 'update', true);
  assert.equal(result.committed.update, 1);
  const after = store.getRows()[0];
  for (const k of ['fee', 'sales_pic', 'total_business']) assert.equal(after[k], before[k]);
  assert.equal(after.issue, 'Delayed');
  assert.equal(after.version, before.version + 1);
});

test('import rejects malformed year and amounts, retains blank year fallback and demurrage text', () => {
  const { table, errorFields } = expected.importValidation;
  const rows = C.mapImportRows(table, expected.import.year).rows;
  assert.deepEqual(rows.map(r => r._errors.filter(e => e.severity === 'error').map(e => e.field)), errorFields);
  assert.equal(rows[3].year, expected.import.year);
  assert.equal(rows[3].demurrage_note, 'CQD');
});
