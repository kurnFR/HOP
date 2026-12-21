/**
 * Synthetic demo dataset (fictional companies/people). Deterministic so screenshots and tests are stable.
 * Never replace with real company data in the repository.
 */
var SBSDemo = (function () {
  'use strict';
  var seed = 20261211;
  function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }

  var SALES = ['ANDI', 'BELLA', 'CITRA', 'DIMAS', 'EKA'];
  var OWNERS = [['PT SAMUDRA NUSANTARA', 'RAHMAT'], ['PT ARMADA TIMUR', 'YUSUF'], ['PT BAHARI JAYA', 'TANIA'], ['PT LAUT BIRU', 'KEVIN'],
    ['PT KAPAL MANDIRI', 'SINTA'], ['PT TUNDA PERKASA', 'BAGUS'], ['PT SELAT MAKMUR', 'NADIA'], ['PT ANGKASA MARINE', 'FERRY']];
  var CUSTOMERS = [['PT NIKEL SENTOSA', 'HENDRA'], ['PT MINERAL RAYA', 'WULAN'], ['PT TAMBANG UTAMA', 'AGUS'], ['PT LOGAM INDAH', 'DEWI'],
    ['PT SMELTER PRIMA', 'JOKO'], ['PT ORE NUSA', 'LINA'], ['PT BATU SAKTI', 'RIZKY']];
  var ROUTES = [['PDK - IWIP', 'PDK LUWUK', 'IWIP'], ['SSP - GNI', 'SSP KOLONODALE', 'NNI/GNI'], ['NPM - IMIP', 'STS KALBAR', 'IMIP'],
    ['KKU - NNI', 'KKU LAMERURU', 'NNI/GNI'], ['SDA BULI - WEDA', 'SDA BULI', 'IWIP'], ['PMS - OSS', 'PMS POMALAA', 'OSS'],
    ['MORAMO - IPIP', 'STS STARGATE', 'IPIP'], ['GENBA - BTIIG', 'GENBA TOFOGARO', 'BTIIG']];
  var VESSELS = ['TB SAMUDRA 01 - BG SAMUDRA 301', 'TB BAHARI 7 - BG GLORY 08', 'TB ENORA BAY - BG GAZEBO 02', 'TB MITRA 11 - BG TERUS 12',
    'SPB XPLORER 135', 'TB PRIMA 01 - BG PERKASA 3303', 'TB VARCO - BG LANGKAT IX', 'TB AME 1 - BG AME 801', 'TB DLL BALI - BG DLL 3002'];
  var ISSUES = ['', '', '', '', '', '', 'Late SI release', 'Weather delay at POL', 'Owner payment commitment pending', 'Draft survey dispute'];

  /* Seasonality (monthly volume factor) and per-year growth so MoM / YoY comparisons have a visible story. */
  var SEASON = [0.8, 0.72, 0.9, 1, 1.05, 1.12, 1.02, 1.1, 1.18, 1.25, 1.08, 0.95];
  var YEAR_SCALE = { prior: 0.78, current: 1 };
  /** Fee bias per salesperson per year: EKA and ANDI grow, DIMAS declines, to give "movers". */
  var BIAS = { prior: { ANDI: 1.05, BELLA: 1.1, CITRA: 0.9, DIMAS: 1.0, EKA: 0.8 }, current: { ANDI: 1.25, BELLA: 1.05, CITRA: 0.95, DIMAS: 0.8, EKA: 1.1 } };

  /** Builds the previous full year plus the current year up to lastMonth. */
  function build(year, lastMonth) {
    var prior = buildYear(year - 1, 12, 12, 'prior'), cur = buildYear(year, lastMonth, lastMonth, 'current');
    var users = [
      { email: 'admin@demo.local', name: 'Demo Admin', role: 'ADMIN', sales_pic: '', active: true },
      { email: 'management@demo.local', name: 'Demo Manager', role: 'MANAGEMENT', sales_pic: '', active: true },
      { email: 'andi@demo.local', name: 'Andi (Sales)', role: 'SALES', sales_pic: 'ANDI', active: true },
      { email: 'ops@demo.local', name: 'Demo Operations', role: 'OPERATIONS', sales_pic: '', active: true }
    ];
    return { rows: prior.rows.concat(cur.rows), targets: prior.targets.concat(cur.targets), users: users };
  }

  function buildYear(year, lastMonth, openMonth, era) {
    var rows = [], n = 0, salesBias = BIAS[era], scale = YEAR_SCALE[era];
    for (var m = 1; m <= lastMonth; m++) {
      var count = Math.max(4, Math.round((8 + rnd() * 5) * SEASON[m - 1] * scale));
      for (var i = 0; i < count; i++) {
        var s = pick(SALES), o = pick(OWNERS), c = pick(CUSTOMERS), rt = pick(ROUTES);
        var size = pick([300, 300, 330, 330, 365]), df = pick([7500, 8000, 9300, 9500, 10500, 11000, 12000]);
        var rate = pick([40000, 45000, 60000, 65000, 80000, 84000, 112000, 115000]);
        var split = rnd() < 0.18;
        var statusRoll = rnd(), status;
        if (era === 'current' && m >= openMonth) status = statusRoll < 0.55 ? 'ON GOING' : statusRoll < 0.9 ? 'DONE' : 'PENDING';
        else if (era === 'current' && m >= openMonth - 1) status = statusRoll < 0.25 ? 'ON GOING' : statusRoll < 0.93 ? 'DONE' : 'CANCEL';
        else status = statusRoll < 0.88 ? 'DONE' : statusRoll < 0.95 ? 'CANCEL' : 'POTENSI BAD DEBT';
        var business = rate * df * (split ? 1 : 1);
        var fee = status === 'CANCEL' ? 0 : Math.round(df * pick([500, 700, 1000, 1200, 1500, 1800]) * salesBias[s] / 100000) * 100000;
        if (split) fee = Math.round(fee / 2 / 100000) * 100000;
        var pol = 3 + Math.floor(rnd() * 6), pod = 3 + Math.floor(rnd() * 7);
        var cancelled = status === 'CANCEL';
        n++;
        var base = {
          id: 'demo-' + year + '-' + n, transaction_number: ('000' + n).slice(-3), number_of_shipment: split ? 0.5 : 1, year: year, month: m,
          sales_pic: s, vessel_name: pick(VESSELS), vessel_size: size, deadweight_df: df,
          ownership_company: o[0], ownership_name: o[1], route: rt[0], pol: rt[1], pod: rt[2],
          freight_description: (rate / 1000) + ' EXC', freight_rate: rate, customer_company: c[0], customer_name: c[1],
          fee: fee, payment_fee_status: status === 'DONE' ? (rnd() < 0.85 ? 'YES' : 'NO') : cancelled ? 'CANCEL' : 'NO',
          project_status: status, total_business: cancelled ? null : business, prorate: String(pick([9, 10, 12, 'CQD'])),
          demurrage: cancelled ? null : pick([30000000, 45000000, null]), stay_pol: cancelled ? null : pol, stay_pod: cancelled ? null : pod,
          issue: status === 'POTENSI BAD DEBT' ? 'Owner payment commitment pending' : pick(ISSUES), notes: '',
          invoice_group_id: split ? 'INV-' + year + '-' + n : '', version: 1, updated_at: new Date(year, m - 1, 25).toISOString(), updated_by: 'demo'
        };
        if (base.demurrage === null && !cancelled) base.demurrage_note = 'NON DEMM';
        base.total_stay = cancelled ? null : pol + pod;
        base.performance_shipment = SBSCalc.classifyPerformance(base.total_stay) || '';
        rows.push(base);
        if (split) { // second half of the split invoice, same vessel/route, other PIC
          n++;
          var b2 = JSON.parse(JSON.stringify(base));
          b2.id = 'demo-' + year + '-' + n; b2.transaction_number = ('000' + n).slice(-3);
          b2.sales_pic = pick(SALES.filter(function (x) { return x !== s; }));
          rows.push(b2);
        }
      }
    }
    var targets = [];
    SALES.forEach(function (s) {
      for (var mm = 1; mm <= 12; mm++) {
        targets.push({ id: 't-' + year + s + mm, target_type: 'SALES', entity: s, year: year, month: mm,
          target_amount: Math.round((19 + mm * 0.9) * (era === 'prior' ? 0.85 : 1) * { ANDI: 1.1, BELLA: 1, CITRA: 1, DIMAS: 0.95, EKA: 1.05 }[s]) * 1000000 });
      }
    });
    // Ownership/customer targets are intentionally empty except one example, to show "Not Set" behaviour.
    for (var k = 1; k <= 12; k++) targets.push({ id: 't-own-' + year + '-' + k, target_type: 'OWNERSHIP', entity: OWNERS[0][0], year: year, month: k, target_amount: 1100000000 });
    return { rows: rows, targets: targets };
  }

  return { build: build, SALES: SALES };
})();
