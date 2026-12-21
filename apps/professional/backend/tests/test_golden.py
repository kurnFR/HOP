"""Python engine must reproduce shared/fixtures/expected_results.json exactly (parity with the JS engine)."""
import csv, json, pathlib
from app import calculations as C

FX = pathlib.Path(__file__).resolve().parents[4] / 'shared' / 'fixtures'
EXP = json.loads((FX / 'expected_results.json').read_text())
TABLE = list(csv.reader((FX / 'golden_transactions.csv').read_text().splitlines()))
TARGETS = [dict(target_type=r[0], entity=r[1], year=int(r[2]), month=int(r[3]), target_amount=float(r[4]))
           for r in list(csv.reader((FX / 'golden_targets.csv').read_text().splitlines()))[1:]]
MAPPED = C.map_import_rows(TABLE, EXP['import']['year'])
ROWS = MAPPED['rows']
P = EXP['period']


def test_import_mapping():
    assert len(ROWS) == EXP['import']['rows']
    assert len(MAPPED['rejected']) == EXP['import']['nonDataRows']
    assert [r['transaction_number'] for r in ROWS if 'TOTAL_BUSINESS_COMPUTED' in r['_flags']] == EXP['import']['computedTotalBusiness']
    r6 = next(r for r in ROWS if r['transaction_number'] == '006')
    assert r6['total_business'] == 300000000 and r6['freight_rate'] == 40000 and r6['freight_description'] == '40 EXC'
    r5 = next(r for r in ROWS if r['transaction_number'] == '005')
    assert r5['demurrage'] is None and r5['demurrage_note'] == 'NON DEMM' and r5['prorate'] == 'CQD'


def test_invoice_equivalents():
    assert C.invoice_equivalents(ROWS) == EXP['invoiceEquivalents']['all']
    assert C.invoice_equivalents(C.done_rows(ROWS)) == EXP['invoiceEquivalents']['done']


def test_sales_covered_achievement():
    perf = {p['entity']: p for p in C.performance(ROWS, TARGETS, 'SALES', P['year'], P['monthFrom'], P['monthTo'])}
    for name in ('ANDI', 'BELLA'):
        e = EXP['sales'][name]
        assert (perf[name]['realization'], perf[name]['coveredRealization'], perf[name]['target'], perf[name]['achievement']) == \
               (e['realization'], e['covered'], e['target'], e['achievement'])
    t, e = C.performance_total(ROWS, TARGETS, 'SALES', P['year'], P['monthFrom'], P['monthTo']), EXP['sales']['_team']
    assert (t['realization'], t['coveredRealization'], t['uncoveredRealization'], t['target'], t['achievement']) == \
           (e['realization'], e['covered'], e['uncovered'], e['target'], e['achievement'])


def test_ownership_customer():
    for ttype, key in (('OWNERSHIP', 'ownership'), ('CUSTOMER', 'customer')):
        perf = {p['entity']: p for p in C.performance(ROWS, TARGETS, ttype, P['year'], P['monthFrom'], P['monthTo'])}
        for name, e in EXP[key].items():
            assert (perf[name]['realization'], perf[name]['target'], perf[name]['achievement']) == (e['realization'], e['target'], e['achievement'])


def test_rate_and_performance_rule():
    assert C.effective_fee_rate(C.done_rows(ROWS)) == EXP['effectiveFeeRateDone']
    for stay, label in EXP['performanceRule'].items():
        assert C.classify_performance(int(stay)) == label
    assert [r['transaction_number'] for r in ROWS if 'PERFORMANCE_RULE_MISMATCH' in C.derive(r)['_flags']] == EXP['performanceMismatchRows']


def test_number_parsing():
    assert C.parse_number('7.500.000') == 7500000 and C.parse_number('7,500,000') == 7500000
    assert C.parse_number('0,5') == 0.5 and C.parse_number('45 EXC') is None and C.parse_month('MARET') == 3


def test_time_windows_and_compare():
    w, e = EXP['time']['windows'], EXP['time']['MONTH_prev']
    assert C.time_window('QTD', 2026, 5) == w['QTD_2026_05'] and C.time_window('R3M', 2026, 2) == w['R3M_2026_02']
    assert C.compare_window('R12M', C.time_window('R12M', 2026, 4), 'prev')[0] == w['R12M_2026_04_prev_first']
    assert C.compare_window('QTD', C.time_window('QTD', 2026, 5), 'prev') == w['QTD_2026_05_prev']
    assert C.window_label(C.time_window('R12M', 2026, 4)) == w['R12M_2026_04_label']
    t = C.time_compare(ROWS, TARGETS, 'MONTH', 2026, 4, 'prev')
    assert (t['label'], t['compareLabel']) == (e['label'], e['compareLabel'])
    for part in ('current', 'previous', 'change'):
        for k, v in e[part].items():
            assert t[part][k] == v, (part, k, t[part][k], v)
    y = C.time_compare(ROWS, TARGETS, 'MONTH', 2026, 4, 'yoy')
    assert y['compareLabel'] == EXP['time']['MONTH_yoy']['compareLabel'] and all(y['change'][k] is None for k in EXP['time']['MONTH_yoy']['change'])
    ytd = C.time_compare(ROWS, TARGETS, 'YTD', 2026, 4, 'yoy')
    assert ytd['label'] == EXP['time']['YTD_yoy']['label'] and all(ytd['current'][k] == v for k, v in EXP['time']['YTD_yoy']['current'].items())


def test_transaction_import_validation_parity():
    case = EXP['importValidation']
    rows = C.map_import_rows(case['table'], EXP['import']['year'])['rows']
    assert [[e['field'] for e in row['_errors'] if e['severity'] == 'error']
            for row in rows] == case['errorFields']
    assert rows[3]['year'] == EXP['import']['year']
    assert rows[3]['demurrage_note'] == 'CQD'
