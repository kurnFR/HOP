/* Generates synthetic demo CSVs (fictional data) for trying either edition: node tools/make_demo_csv.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['shared/calculations.js', 'apps/web-ui/js/demo-data.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx);
const d = vm.runInContext('SBSDemo.build(2026, 12)', ctx);
const C = ctx.SBSCalc;
const cols = [['transaction_number', 'NUMBER OF TRANSACTION'], ['number_of_shipment', 'NUMBER OF SHIPMENT'], ['year', 'YEAR'], ['month', 'PERIODE'], ['sales_pic', 'PIC SALES'],
  ['vessel_name', 'NAMA KAPAL'], ['vessel_size', 'SIZE'], ['deadweight_df', 'DF'], ['ownership_company', 'OWNERSHIP COMPANY'], ['ownership_name', 'OWNERSHIP NAME'],
  ['route', 'RUTE'], ['pol', 'POL'], ['pod', 'POD'], ['freight_description', 'FREIGHT DESCRIPTION'], ['freight_rate', 'FREIGHT RATE'], ['customer_company', 'CUSTOMER COMPANY'],
  ['customer_name', 'CUSTOMER NAME'], ['fee', 'FEE'], ['payment_fee_status', 'PAYMENT FEE'], ['project_status', 'STATUS PROJECT'], ['total_business', 'TOTAL BUSINESS'],
  ['prorate', 'PRORATE'], ['demurrage', 'DEMURRAGE'], ['stay_pol', 'STAY POL'], ['stay_pod', 'STAY POD'], ['total_stay', 'TOTAL STAY'],
  ['performance_shipment', 'PERFORMANCE SHIPMENT'], ['issue', 'ISSUE'], ['notes', 'KETERANGAN'], ['invoice_group_id', 'INVOICE GROUP']].map(([key, label]) => ({ key, label }));
const rows = d.rows.map(r => Object.assign({}, r, { demurrage: r.demurrage === null ? (r.demurrage_note || '') : r.demurrage }));
const out = path.join(__dirname, '..', 'shared', 'fixtures');
fs.writeFileSync(path.join(out, 'demo_transactions_2026.csv'), C.toCSV(rows, cols));
fs.writeFileSync(path.join(out, 'demo_targets_2026.csv'), C.toCSV(d.targets, [{ key: 'target_type', label: 'TYPE' }, { key: 'entity', label: 'ENTITY' }, { key: 'year', label: 'YEAR' }, { key: 'month', label: 'MONTH' }, { key: 'target_amount', label: 'TARGET' }]));
console.log('wrote', rows.length, 'transactions and', d.targets.length, 'targets');
