'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../shared/calculations.js');
const Core = require('../shared/server-core.js');

const ADMIN = { email: 'a@x.com', role: 'ADMIN', active: true };
const OPS = { email: 'o@x.com', role: 'OPERATIONS', active: true };
const BASE = { transaction_number: 'T1', number_of_shipment: 1, year: 2026, month: 1, sales_pic: 'ANDI', project_status: 'DONE',
  fee: 5000000, payment_fee_status: 'YES', total_business: 900000000, vessel_size: 300, deadweight_df: 2000,
  invoice_group_id: 'G1', demurrage_note: 'NON DEMM', stay_pol: 2, stay_pod: 3, notes: '=keep' };

function setup() {
  const rows = [];
  let n = 0;
  const core = Core.create({ getRows: () => rows, insertRow: r => rows.push(r), updateRow: r => { rows[rows.findIndex(x => x.id === r.id)] = r; },
    getTargets: () => [], getUsers: () => [], appendAudit() {}, withLock: f => f(), now: () => 'now', uuid: () => 'id' + (++n) });
  core.saveTransaction(ADMIN, BASE);
  return { core, rows };
}
const snapshot = r => Object.fromEntries(Core.TX_FIELDS.map(f => [f, r[f] ?? '']));
const csv = text => C.parseCSV(text);

test('money uses dot thousands; shipment counts keep decimals', () => {
  assert.equal(C.parseNumber('750.000'), 750000);
  assert.equal(C.parseNumber('Rp 500.000'), 500000);
  assert.equal(C.parseNumber('1.500.000'), 1500000);
  assert.equal(C.parseNumber('0.500'), 0.5);
  assert.equal(C.parseDecimal('1.000'), 1);
  assert.equal(C.parseNumber('156,000'), 156000);
  assert.equal(C.parseNumber('156.000,50'), 156000.5);
  assert.equal(C.parseNumber('156,000.50'), 156000.5);
  assert.equal(C.parseNumber('0,500'), 0.5);
  assert.equal(C.parseDecimal('0,500'), 0.5);
  assert.equal(C.parseDecimal('0,125'), 0.125);
  assert.equal(C.parseDecimal('1000,125'), 1000.125);
});

test('semicolon CSV is read; a file without transaction numbers is refused', () => {
  assert.deepEqual(csv('A;B;C\n1;"x;y";2,5'), [['A', 'B', 'C'], ['1', 'x;y', '2,5']]);
  assert.throws(() => setup().core.importTable(ADMIN, [['FOO'], ['1']], 2026, 'skip', false), /transaction number/);
});

test('export then update-import changes nothing', () => {
  const { core, rows } = setup();
  const before = snapshot(rows[0]);
  const columns = Core.TX_FIELDS.map(f => ({ key: f, label: f.toUpperCase().replace(/_/g, ' ') }));
  const res = core.importTable(ADMIN, csv(C.toCSV(rows, columns)), 2026, 'update', true);
  assert.equal(res.summary.skip, 1); // identical rows are not rewritten
  assert.deepEqual(snapshot(rows[0]), before);
});

test('update-import keeps columns that are not in the file', () => {
  const { core, rows } = setup();
  core.importTable(ADMIN, csv('TRANSACTION NUMBER,YEAR,VESSEL NAME,FREIGHT RATE,DF\nT1,2026,NEW,50000,2000'), 2026, 'update', true);
  assert.equal(rows[0].vessel_name, 'NEW');
  assert.equal(rows[0].total_business, 900000000);
  assert.equal(rows[0].fee, 5000000);
  assert.equal(rows[0].payment_fee_status, 'YES');
});

test('a partial save keeps omitted fields', () => {
  const { core, rows } = setup();
  core.saveTransaction(ADMIN, { id: rows[0].id, version: 1, notes: 'changed' });
  assert.equal(rows[0].fee, 5000000);
  assert.equal(rows[0].vessel_size, 300);
  assert.equal(rows[0].notes, 'changed');
});

test('Operations cannot import a new DONE row, and previews never show stored fees', () => {
  const { core } = setup();
  const header = 'TRANSACTION NUMBER,NUMBER OF SHIPMENT,YEAR,MONTH,SALES PIC,PROJECT STATUS,FEE\n';
  assert.equal(core.importTable(OPS, csv(header + 'T9,1,2026,1,ANDI,DONE,123'), 2026, 'skip', true).summary.reject, 1);
  const preview = core.importTable(OPS, csv('TRANSACTION NUMBER,YEAR,VESSEL NAME\nT1,2026,NEW'), 2026, 'update', false).preview;
  assert.equal(preview[0]._action, 'update');
  assert.equal(preview[0].fee, null);
});

test('current data download: only edited rows update, new numbers insert', () => {
  const { core, rows } = setup();
  core.saveTransaction(ADMIN, { ...BASE, transaction_number: 'T2', vessel_size: 1.125 });
  const columns = Core.TX_FIELDS.map(f => ({ key: f, label: f.toUpperCase().replace(/_/g, ' ') }));
  const table = csv(C.toCSV(rows, columns));
  table[1][columns.findIndex(c => c.key === 'fee')] = '6.000.000';
  const added = [...table[2]]; added[0] = 'T3';
  const preview = core.importTable(ADMIN, [...table, added], 2026, 'update', false);
  assert.deepEqual(preview.preview.map(r => r._action), ['update', 'skip', 'insert']);
  assert.deepEqual(preview.preview[0]._changes, ['fee']);
  core.importTable(ADMIN, [...table, added], 2026, 'update', true);
  assert.equal(rows[0].fee, 6000000);
  assert.equal(rows[1].version, 1);
  assert.equal(rows[1].vessel_size, 1.125);
  assert.equal(rows.length, 3);
});

test('suggestions match the start of any word and rank by use', () => {
  const values = ['PT ABC', 'PT ABC', 'ABADI JAYA', 'CV LABUAN', 'PT XYZ', 'pt abc', ''];
  assert.deepEqual(C.suggest(values, 'ab'), ['ABADI JAYA', 'PT ABC', 'CV LABUAN']);
  assert.deepEqual(C.suggest(values, 'PT A'), ['PT ABC']);
  assert.deepEqual(C.suggest(values, ''), []);
});
