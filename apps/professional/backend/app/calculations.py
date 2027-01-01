"""
Python mirror of shared/calculations.js (v0.3.1). Must produce identical results on shared/fixtures.
Money is summed with Decimal and rounded to 2 places; JSON responses expose floats.
"""
from __future__ import annotations

import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Iterable

VERSION = '0.3.1'
MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
MONTH_ALIASES = {
    'JANUARI': 1, 'JANUARY': 1, 'JAN': 1, 'FEBRUARI': 2, 'FEBRUARY': 2, 'FEB': 2, 'PEB': 2,
    'MARET': 3, 'MARCH': 3, 'MAR': 3, 'APRIL': 4, 'APR': 4, 'MEI': 5, 'MAY': 5,
    'JUNI': 6, 'JUNE': 6, 'JUN': 6, 'JULI': 7, 'JULY': 7, 'JUL': 7,
    'AGUSTUS': 8, 'AUGUST': 8, 'AGU': 8, 'AGS': 8, 'AUG': 8, 'SEPTEMBER': 9, 'SEP': 9, 'SEPT': 9,
    'OKTOBER': 10, 'OCTOBER': 10, 'OKT': 10, 'OCT': 10, 'NOVEMBER': 11, 'NOV': 11, 'NOP': 11,
    'DESEMBER': 12, 'DECEMBER': 12, 'DES': 12, 'DEC': 12,
}
TARGET_TYPES = ['SALES', 'OWNERSHIP', 'CUSTOMER']
ENTITY_FIELD = {'SALES': 'sales_pic', 'OWNERSHIP': 'ownership_company', 'CUSTOMER': 'customer_company'}
REALIZATION_FIELD = {'SALES': 'fee', 'OWNERSHIP': 'total_business', 'CUSTOMER': 'total_business'}
STATUSES = ['DONE', 'ON GOING', 'PENDING', 'CANCEL', 'POTENSI BAD DEBT']
STATUS_ALIASES = {
    'DONE': 'DONE', 'SELESAI': 'DONE', 'COMPLETED': 'DONE', 'COMPLETE': 'DONE',
    'ON GOING': 'ON GOING', 'ONGOING': 'ON GOING', 'ON-GOING': 'ON GOING', 'PROGRESS': 'ON GOING',
    'PENDING': 'PENDING', 'CANCEL': 'CANCEL', 'CANCELLED': 'CANCEL', 'CANCELED': 'CANCEL', 'BATAL': 'CANCEL',
    'POTENSI BAD DEBT': 'POTENSI BAD DEBT', 'BAD DEBT': 'POTENSI BAD DEBT',
}
BANDS = {'near': 80, 'achieved': 100}
PERFORMANCE_RULES = [(8, 'VERY GOOD'), (9, 'GOOD'), (10, 'AVERAGE HIGHEST')]
PERFORMANCE_ELSE = 'UNDER PERFORMANCE'

TX_FIELDS = ['transaction_number', 'invoice_group_id', 'number_of_shipment', 'year', 'month', 'sales_pic', 'vessel_name', 'vessel_size',
             'deadweight_df', 'ownership_company', 'ownership_name', 'route', 'pol', 'pod', 'freight_description', 'freight_rate',
             'customer_company', 'customer_name', 'fee', 'payment_fee_status', 'project_status', 'total_business', 'prorate', 'demurrage',
             'demurrage_note', 'stay_pol', 'stay_pod', 'total_stay', 'performance_shipment', 'issue', 'notes']
NUMERIC = ['number_of_shipment', 'year', 'month', 'vessel_size', 'deadweight_df', 'freight_rate', 'fee', 'total_business', 'demurrage',
           'stay_pol', 'stay_pod', 'total_stay']
UPPER = ['sales_pic', 'ownership_company', 'customer_company', 'payment_fee_status']

HEADER_MAP = {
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
    'PAYMENT FEE STATUS': 'payment_fee_status', 'DEMURRAGE NOTE': 'demurrage_note',
}
DECIMAL_FIELDS = ['number_of_shipment', 'stay_pol', 'stay_pod', 'total_stay']
IMPORT_NUMERIC = ['number_of_shipment', 'vessel_size', 'deadweight_df', 'freight_rate', 'fee', 'total_business', 'demurrage', 'stay_pol',
                  'stay_pod', 'total_stay', 'year']


def is_num(v: Any) -> bool:
    return isinstance(v, (int, float, Decimal)) and not isinstance(v, bool) and v == v and v not in (float('inf'), float('-inf'))


def round2(v) -> float:
    return float(Decimal(str(v)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def num_out(v):
    """Normalise numbers for JSON: ints stay ints."""
    if v is None:
        return None
    f = float(v)
    return int(f) if f.is_integer() else f


def parse_number(v):
    """Money and size fields: a single dot before exactly three digits is a thousands separator."""
    if isinstance(v, str):
        t = re.sub(r'^rp\.?\s*', '', v.strip(), flags=re.I).replace(' ', '')
        if re.fullmatch(r'-?[1-9]\d{0,2}\.\d{3}', t):
            return int(t.replace('.', ''))
    return parse_decimal(v)


def parse_decimal(v):
    """Shipment counts and stay days: a single dot stays a decimal point."""
    if v is None or v == '':
        return None
    if is_num(v):
        return num_out(v)
    s = re.sub(r'^rp\.?\s*', '', str(v).strip(), flags=re.I).replace(' ', '')
    if not s or not re.fullmatch(r'-?[\d.,]+', s):
        return None
    dots, commas = s.count('.'), s.count(',')
    if dots > 1 and commas <= 1:
        s = s.replace('.', '').replace(',', '.')
    elif commas > 1 and dots <= 1:
        s = s.replace(',', '')
    elif dots == 1 and commas == 1:
        s = s.replace('.', '').replace(',', '.') if s.index('.') < s.index(',') else s.replace(',', '')
    elif commas == 1 and dots == 0:
        s = s.replace(',', '') if re.search(r',\d{3}$', s) else s.replace(',', '.')
    try:
        return num_out(Decimal(s))
    except Exception:
        return None


def parse_month(v):
    if v is None or v == '':
        return None
    if is_num(v):
        return int(v) if 1 <= v <= 12 and int(v) == v else None
    s = str(v).strip().upper()
    if re.fullmatch(r'\d{1,2}', s):
        n = int(s)
        return n if 1 <= n <= 12 else None
    return MONTH_ALIASES.get(s)


def normalize_text(v) -> str:
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return re.sub(r'\s+', ' ', str(v)).strip()


def normalize_key(v) -> str:
    return normalize_text(v).upper()


def normalize_status(v) -> str:
    s = normalize_key(v)
    return STATUS_ALIASES.get(s, s)


def is_done(r) -> bool:
    return normalize_status(r.get('project_status')) == 'DONE'


def classify_performance(total_stay):
    if not is_num(total_stay):
        return None
    for mx, label in PERFORMANCE_RULES:
        if total_stay <= mx:
            return label
    return PERFORMANCE_ELSE


def derive(r: dict) -> dict:
    out = dict(r)
    out['project_status'] = normalize_status(out.get('project_status'))
    flags = []
    # Cancelled deals carry no business value, so TOTAL BUSINESS is never auto-computed for them.
    if not is_num(out.get('total_business')) and out['project_status'] != 'CANCEL' and is_num(out.get('freight_rate')) and is_num(out.get('deadweight_df')):
        out['total_business'] = num_out(round2(Decimal(str(out['freight_rate'])) * Decimal(str(out['deadweight_df']))))
        flags.append('TOTAL_BUSINESS_COMPUTED')
    if is_num(out.get('stay_pol')) or is_num(out.get('stay_pod')):
        ts = (out.get('stay_pol') or 0) + (out.get('stay_pod') or 0)
        if not is_num(out.get('total_stay')):
            out['total_stay'] = num_out(ts)
            flags.append('TOTAL_STAY_COMPUTED')
        elif abs(out['total_stay'] - ts) > 1e-9:
            flags.append('TOTAL_STAY_MISMATCH')
    expected = classify_performance(out.get('total_stay'))
    if not out.get('performance_shipment') and expected:
        out['performance_shipment'] = expected
        flags.append('PERFORMANCE_COMPUTED')
    elif expected and normalize_key(out.get('performance_shipment')) != expected:
        flags.append('PERFORMANCE_RULE_MISMATCH')
    out['_flags'] = flags
    return out


def merge_record(existing: dict, changes: dict, present) -> dict:
    """Apply only the fields in `present` on top of a stored record (mirror of mergeRecord in calculations.js)."""
    out = {k: v for k, v in existing.items() if not k.startswith('_')}
    has = {f for f in present if f and f != 'source_no'}
    for f in has:
        out[f] = changes.get(f)
    if 'demurrage' in has and (changes.get('demurrage_note') or 'demurrage_note' not in has):
        out['demurrage_note'] = changes.get('demurrage_note') or ''
    old_stay = (existing.get('stay_pol') or 0) + (existing.get('stay_pod') or 0)
    if has & {'stay_pol', 'stay_pod'} and 'total_stay' not in has and existing.get('total_stay') == old_stay:
        out['total_stay'] = None
        if 'performance_shipment' not in has and existing.get('performance_shipment') == classify_performance(existing.get('total_stay')):
            out['performance_shipment'] = ''
    return out


def validate_import(record: dict, malformed) -> list[dict]:
    found = validate(record)
    for f in malformed or []:
        if not any(e['field'] == f and e['severity'] == 'error' for e in found):
            found.append({'field': f, 'message': 'Must be numeric', 'severity': 'error'})
    return found


def validate(r: dict) -> list[dict]:
    e = []
    err = lambda f, m: e.append({'field': f, 'message': m, 'severity': 'error'})
    warn = lambda f, m: e.append({'field': f, 'message': m, 'severity': 'warning'})
    if not normalize_text(r.get('transaction_number')):
        err('transaction_number', 'Transaction number is required')
    y = r.get('year')
    if not is_num(y) or not 2000 <= y <= 2100 or int(y) != y:
        err('year', 'Valid year is required')
    m = r.get('month')
    if not is_num(m) or not 1 <= m <= 12 or int(m) != m:
        err('month', 'Month must be 1-12')
    if not normalize_text(r.get('sales_pic')):
        err('sales_pic', 'Sales PIC is required')
    if not normalize_text(r.get('project_status')):
        err('project_status', 'Project status is required')
    elif normalize_status(r.get('project_status')) not in STATUSES:
        warn('project_status', 'Unrecognised status: ' + str(r.get('project_status')))
    n = r.get('number_of_shipment')
    if not is_num(n) or n <= 0 or n > 1:
        err('number_of_shipment', 'Number of shipment must be > 0 and <= 1')
    for f in ['fee', 'total_business', 'freight_rate', 'deadweight_df', 'demurrage', 'stay_pol', 'stay_pod']:
        v = r.get(f)
        if v not in (None, '') and not is_num(v):
            err(f, 'Must be numeric')
        if is_num(v) and v < 0:
            err(f, 'Cannot be negative')
    if normalize_status(r.get('project_status')) == 'DONE':
        if not is_num(r.get('fee')):
            err('fee', 'DONE transactions require a FEE')
        if not is_num(r.get('total_business')):
            warn('total_business', 'DONE transaction has no TOTAL BUSINESS')
        if not normalize_text(r.get('ownership_company')):
            warn('ownership_company', 'Ownership company is missing')
        if not normalize_text(r.get('customer_company')):
            warn('customer_company', 'Customer company is missing')
    return e


def dsum(rows: Iterable[dict], field: str) -> float:
    t = Decimal('0')
    for r in rows:
        v = r.get(field)
        if is_num(v):
            t += Decimal(str(v))
    return round2(t)


def invoice_equivalents(rows) -> float:
    return dsum(rows, 'number_of_shipment')


def done_rows(rows):
    return [r for r in rows if is_done(r)]


def achievement(realization, target):
    if not is_num(target) or target <= 0:
        return None
    return round2(Decimal(str(realization or 0)) / Decimal(str(target)) * 100)


def band(pct):
    if pct is None:
        return 'notset'
    return 'achieved' if pct >= BANDS['achieved'] else 'near' if pct >= BANDS['near'] else 'behind'


def effective_fee_rate(rows):
    b = dsum(rows, 'total_business')
    return round2(Decimal(str(dsum(rows, 'fee'))) / Decimal(str(b)) * 100) if b > 0 else None


def months_in_range(a=None, b=None):
    return list(range(a or 1, (b or 12) + 1))


def target_sum(targets, ttype, entity, year, months):
    t, found, key = Decimal('0'), False, normalize_key(entity) if entity else None
    for x in targets:
        if x['target_type'] != ttype or int(x['year']) != int(year) or int(x['month']) not in months:
            continue
        if key and normalize_key(x['entity']) != key:
            continue
        if is_num(x.get('target_amount')) and x['target_amount'] > 0:
            t += Decimal(str(x['target_amount']))
            found = True
    return round2(t) if found else None


def target_cells(targets, ttype, year):
    return {f"{normalize_key(t['entity'])}|{int(t['month'])}" for t in targets
            if t['target_type'] == ttype and int(t['year']) == int(year) and is_num(t.get('target_amount')) and t['target_amount'] > 0}


def _build(done, targets, ttype, year, months, entity):
    cells = target_cells(targets, ttype, year)
    field, real = ENTITY_FIELD[ttype], REALIZATION_FIELD[ttype]
    covered = round2(sum((Decimal(str(r[real])) for r in done if is_num(r.get(real)) and f"{normalize_key(r.get(field))}|{r['month']}" in cells), Decimal('0')))
    total = dsum(done, real)
    target = target_sum(targets, ttype, entity, year, months)
    pct = achievement(covered, target)
    return {'realization': total, 'coveredRealization': covered, 'uncoveredRealization': round2(Decimal(str(total)) - Decimal(str(covered))),
            'target': target, 'achievement': pct, 'band': band(pct),
            'remaining': None if target is None else round2(max(Decimal(str(target)) - Decimal(str(covered)), Decimal('0')))}


def _in_period(rows, year, months):
    return [r for r in rows if not r.get('deleted') and r.get('year') == int(year) and r.get('month') in months]


def performance(rows, targets, ttype, year, month_from=1, month_to=12):
    months = months_in_range(month_from, month_to)
    field = ENTITY_FIELD[ttype]
    period = _in_period(rows, year, months)
    done = done_rows(period)
    names: dict[str, str] = {}
    for r in period:
        k = normalize_key(r.get(field)) or '(NOT SET)'
        names.setdefault(k, normalize_text(r.get(field)) or '(Not set)')
    for t in targets:
        if t['target_type'] == ttype and int(t['year']) == int(year) and int(t['month']) in months:
            names.setdefault(normalize_key(t['entity']), t['entity'])
    out = []
    for key, name in names.items():
        match = lambda r: (normalize_key(r.get(field)) or '(NOT SET)') == key
        dr, ar = [r for r in done if match(r)], [r for r in period if match(r)]
        res = _build(dr, targets, ttype, year, months, name)
        res.update(entity=name, doneCount=len(dr), transactions=len(ar), invoiceEq=invoice_equivalents(dr),
                   fee=dsum(dr, 'fee'), business=dsum(dr, 'total_business'))
        out.append(res)
    out.sort(key=lambda x: (-x['realization'], str(x['entity'])))
    for i, x in enumerate(out):
        x['rank'] = i + 1
    return out


def performance_total(rows, targets, ttype, year, month_from=1, month_to=12, entity=None):
    months = months_in_range(month_from, month_to)
    field = ENTITY_FIELD[ttype]
    done = done_rows([r for r in _in_period(rows, year, months) if not entity or normalize_key(r.get(field)) == normalize_key(entity)])
    res = _build(done, targets, ttype, year, months, entity)
    res['doneCount'] = len(done)
    return res


def map_headers(headers):
    freight_seen, out = 0, []
    for i, h in enumerate(headers):
        k = normalize_key(h)
        if k == 'FREIGHT':
            freight_seen += 1
            out.append('freight_description' if freight_seen == 1 else 'freight_rate')
        elif not k:
            out.append('ownership_name' if i == 9 else 'customer_name' if i == 16 else None)
        else:
            out.append(HEADER_MAP.get(k))
    return out


def map_import_rows(table, default_year=None):
    if not table:
        return {'rows': [], 'rejected': [], 'mapping': []}
    mapping = map_headers(table[0])
    rows, rejected = [], []
    for i, src in enumerate(table[1:], start=2):
        r: dict[str, Any] = {'source_row': i}
        dem_note = None
        malformed = []
        for c, f in enumerate(mapping):
            if not f:
                continue
            v = src[c] if c < len(src) else None
            # Undo the formula-injection guard that our own CSV export adds.
            if isinstance(v, str) and re.match(r"'[=+\-@\t\r\n]", v):
                v = v[1:]
            if f == 'month':
                r['month'] = parse_month(v)
            elif f == 'transaction_number':
                r[f] = normalize_text(v)
            elif f == 'prorate':
                r[f] = '' if v is None else normalize_text(v)
            elif f == 'demurrage':
                dn = parse_number(v)
                if dn is None and normalize_text(v):
                    dem_note = normalize_text(v)
                r[f] = dn
            elif f in IMPORT_NUMERIC:
                r[f] = (parse_decimal if f in DECIMAL_FIELDS else parse_number)(v)
                if r[f] is None and normalize_text(v):
                    malformed.append(f)
            else:
                r[f] = normalize_text(v)
        if dem_note:
            r['demurrage_note'] = dem_note
        if not r.get('transaction_number'):
            if any(x is not None and str(x).strip() != '' for x in src):
                rejected.append({'source_row': i, 'reason': 'Skipped: no transaction number (summary or note row)'})
            continue
        if r.get('year') is None and 'year' not in malformed:
            r['year'] = parse_number(default_year)
        for k in ('sales_pic', 'ownership_company', 'customer_company'):
            if r.get(k):
                r[k] = normalize_key(r[k])
        r['project_status'] = normalize_status(r.get('project_status'))
        r['payment_fee_status'] = normalize_key(r.get('payment_fee_status'))
        d = derive(r)
        d['_malformed'] = malformed
        d['_errors'] = validate(d)
        for field in malformed:
            if not any(e['field'] == field and e['severity'] == 'error' for e in d['_errors']):
                d['_errors'].append({'field': field, 'message': 'Must be numeric', 'severity': 'error'})
        rows.append(d)
    return {'rows': rows, 'rejected': rejected, 'mapping': mapping}


def clean_input(inp: dict) -> dict:
    """Mirror of server-core clean(): keep known fields, coerce numbers, normalise keys."""
    r: dict[str, Any] = {}
    for f in TX_FIELDS:
        v = inp.get(f)
        if f in NUMERIC:
            r[f] = None if v in ('', None) else (num_out(v) if is_num(v) else (parse_decimal if f in DECIMAL_FIELDS else parse_number)(v))
        else:
            r[f] = normalize_text(v)
        if f in UPPER and r[f]:
            r[f] = normalize_key(r[f])
    if inp.get('month') and not is_num(r.get('month')):
        r['month'] = parse_month(inp.get('month'))
    r['project_status'] = normalize_status(r.get('project_status'))
    return r


# ---------------- time intelligence (mirror of shared/calculations.js v0.3.0) ----------------
PRESETS = ['MONTH', 'QTD', 'YTD', 'R3M', 'R6M', 'R12M', 'YEAR', 'CUSTOM']
PREV_SHIFT = {'MONTH': 1, 'QTD': 3, 'YTD': 12, 'R3M': 3, 'R6M': 6, 'R12M': 12, 'YEAR': 12}
TIME_METRICS = ['business', 'fee', 'transactions', 'invoiceEq', 'doneCount', 'doneInvoiceEq', 'salesAchievement', 'feeRate', 'avgStay', 'demurrage']
RATIO_METRICS = {'salesAchievement', 'feeRate'}


def ym(y, m):
    return int(y) * 100 + int(m)


def add_months(k, n):
    t = (k // 100) * 12 + (k % 100) - 1 + n
    return ym(t // 12, t % 12 + 1)


def time_window(preset, year, month, month_from=1):
    year, month = int(year), int(month)
    end = ym(year, month)
    if preset == 'MONTH':
        n = 1
    elif preset == 'QTD':
        n = (month - 1) % 3 + 1
    elif preset == 'YTD':
        n = month
    elif preset in ('R3M', 'R6M', 'R12M'):
        n = int(preset[1:-1])
    elif preset == 'YEAR':
        end, n = ym(year, 12), 12
    else:
        n = month - min(int(month_from or 1), month) + 1
    return [add_months(end, -i) for i in range(n - 1, -1, -1)]


def compare_window(preset, win, mode):
    if not win or not mode or mode == 'none':
        return None
    n = 12 if mode == 'yoy' else PREV_SHIFT.get(preset, len(win))
    return [add_months(k, -n) for k in win]


def window_label(win):
    if not win:
        return ''
    a, b = win[0], win[-1]
    ma, mb = MONTHS[a % 100 - 1], MONTHS[b % 100 - 1]
    if a == b:
        return f'{ma} {a // 100}'
    if a // 100 == b // 100:
        return f'{ma}–{mb} {b // 100}'
    return f'{ma} {a // 100}–{mb} {b // 100}'


def growth(cur, prev):
    if not is_num(cur) or not is_num(prev) or prev == 0:
        return None
    return round2((Decimal(str(cur)) - Decimal(str(prev))) / abs(Decimal(str(prev))) * 100)


def average(rows, field):
    v = [r for r in rows if is_num(r.get(field))]
    return round2(Decimal(str(dsum(v, field))) / len(v)) if v else None


def _window_result(done, targets, ttype, win, entity=None):
    wset, field, real = set(win), ENTITY_FIELD[ttype], REALIZATION_FIELD[ttype]
    key = normalize_key(entity) if entity else None
    cells, target, found = set(), Decimal('0'), False
    for t in targets:
        if t['target_type'] != ttype or not (is_num(t.get('target_amount')) and t['target_amount'] > 0):
            continue
        k = ym(t['year'], t['month'])
        if k not in wset:
            continue
        cells.add(f"{normalize_key(t['entity'])}|{k}")
        if not key or normalize_key(t['entity']) == key:
            target += Decimal(str(t['target_amount']))
            found = True
    covered = round2(sum((Decimal(str(r[real])) for r in done if is_num(r.get(real)) and f"{normalize_key(r.get(field))}|{ym(r['year'], r['month'])}" in cells), Decimal('0')))
    tgt = round2(target) if found else None
    return {'covered': covered, 'target': tgt, 'achievement': achievement(covered, tgt)}


def time_metrics(rows, targets, win):
    wset = set(win)
    r = [x for x in rows if not x.get('deleted') and ym(x['year'], x['month']) in wset]
    d = done_rows(r)
    s = _window_result(d, targets, 'SALES', win)
    return {'business': num_out(dsum(d, 'total_business')), 'fee': num_out(dsum(d, 'fee')), 'transactions': len(r),
            'invoiceEq': num_out(invoice_equivalents(r)), 'doneCount': len(d), 'doneInvoiceEq': num_out(invoice_equivalents(d)),
            'salesAchievement': s['achievement'], 'salesTarget': s['target'], 'feeRate': effective_fee_rate(d),
            'avgStay': average(r, 'total_stay'), 'demurrage': num_out(dsum(r, 'demurrage'))}


def metric_change(cur, prev):
    out = {}
    for k in TIME_METRICS:
        if prev is None:
            out[k] = None
        elif k in RATIO_METRICS:
            out[k] = round2(Decimal(str(cur[k])) - Decimal(str(prev[k]))) if is_num(cur[k]) and is_num(prev[k]) else None
        else:
            out[k] = growth(cur[k], prev[k])
    return out


def time_compare(rows, targets, preset, year, month, mode='prev', month_from=1):
    win = time_window(preset, year, month, month_from)
    cmp = compare_window(preset, win, mode)
    cur = time_metrics(rows, targets, win)
    prev = time_metrics(rows, targets, cmp) if cmp else None
    return {'preset': preset, 'mode': mode, 'window': win, 'compareWindow': cmp, 'label': window_label(win),
            'compareLabel': window_label(cmp) if cmp else '', 'current': cur, 'previous': prev, 'change': metric_change(cur, prev)}
