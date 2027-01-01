"""End-to-end API tests (SQLite) covering auth, RBAC, CSRF, import, targets, concurrency and export."""
import pathlib
import pytest
from fastapi.testclient import TestClient
from app.main import app

FX = pathlib.Path(__file__).resolve().parents[4] / 'shared' / 'fixtures'
H = {'X-SBS-CSRF': '1'}


def client_as(email):
    c = TestClient(app)
    r = c.post('/api/v1/auth/dev', json={'email': email}, headers=H)
    assert r.status_code == 200, r.text
    return c


@pytest.fixture(scope='module')
def admin():
    c = client_as('admin@x.com')
    for u in [dict(email='andi@x.com', name='Andi', role='SALES', sales_pic='ANDI'), dict(email='ops@x.com', name='Ops', role='OPERATIONS'),
              dict(email='mgmt@x.com', name='Mgmt', role='MANAGEMENT'), dict(email='gone@x.com', name='Gone', role='ADMIN', active=False)]:
        assert c.put('/api/v1/admin/users', json=u, headers=H).status_code == 200
    data = (FX / 'golden_transactions.csv').read_bytes()
    prev = c.post('/api/v1/import/transactions', files={'file': ('g.csv', data, 'text/csv')}, data={'year': '2026', 'mode': 'skip', 'commit': 'false'}, headers=H)
    assert prev.status_code == 200 and prev.json()['summary']['insert'] == 6
    com = c.post('/api/v1/import/transactions', files={'file': ('g.csv', data, 'text/csv')}, data={'year': '2026', 'commit': 'true'}, headers=H)
    assert com.json()['committed'] == {'insert': 6, 'update': 0}
    tg = [dict(target_type=r[0], entity=r[1], year=r[2], month=r[3], target_amount=r[4]) for r in
          [l.split(',') for l in (FX / 'golden_targets.csv').read_text().splitlines()[1:]]]
    assert c.put('/api/v1/targets', json={'targets': tg}, headers=H).json()['saved'] == 4
    return c


def test_health_and_unauthenticated():
    c = TestClient(app)
    assert c.get('/api/v1/health').json()['ok'] is True
    assert c.get('/api/v1/bootstrap').status_code == 401
    assert c.post('/api/v1/auth/dev', json={'email': 'stranger@x.com'}, headers=H).status_code == 403


def test_csrf_header_required(admin):
    assert admin.put('/api/v1/targets', json={'targets': []}).status_code == 403


def test_security_headers(admin):
    r = admin.get('/api/v1/bootstrap')
    assert "frame-ancestors 'none'" in r.headers['content-security-policy'] and r.headers['cache-control'] == 'no-store'


def test_dashboard_summary_matches_golden(admin):
    s = admin.get('/api/v1/dashboard/summary', params=dict(type='SALES', year=2026, month_from=3, month_to=4)).json()
    assert s['total']['achievement'] == 50 and s['total']['uncoveredRealization'] == 12000000
    o = admin.get('/api/v1/dashboard/summary', params=dict(type='OWNERSHIP', year=2026, month_from=3, month_to=4)).json()
    assert {e['entity']: e['achievement'] for e in o['entities']} == {'PT A': 112.5, 'PT B': None}
    assert s['invoiceEquivalents'] == {'all': 5, 'done': 3}


def test_rbac_scoping(admin):
    sales = client_as('andi@x.com').get('/api/v1/bootstrap').json()
    assert len(sales['rows']) == 3 and {r['sales_pic'] for r in sales['rows']} == {'ANDI'}
    assert {t['entity'] for t in sales['targets']} == {'ANDI'} and 'users' not in sales
    ops = client_as('ops@x.com')
    od = ops.get('/api/v1/bootstrap').json()
    assert all(r['fee'] is None for r in od['rows'])
    assert ops.get('/api/v1/dashboard/summary', params=dict(type='SALES')).status_code == 403
    assert ops.get('/api/v1/admin/users').status_code == 403
    assert 'FEE' not in ops.get('/api/v1/export/transactions.csv').text.splitlines()[0].split(',')
    assert client_as('mgmt@x.com').put('/api/v1/targets', json={'targets': [dict(target_type='SALES', entity='ANDI', year=2026, month=5, target_amount=1)]}, headers=H).status_code == 403
    assert TestClient(app).post('/api/v1/auth/dev', json={'email': 'gone@x.com'}, headers=H).status_code == 403


def test_sales_write_rules(admin):
    andi = client_as('andi@x.com')
    rows = admin.get('/api/v1/bootstrap').json()['rows']
    bella = next(r for r in rows if r['sales_pic'] == 'BELLA')
    assert andi.patch(f"/api/v1/transactions/{bella['id']}", json=bella, headers=H).status_code == 404
    mine = next(r for r in rows if r['sales_pic'] == 'ANDI' and r['transaction_number'] == '001')
    r = andi.patch(f"/api/v1/transactions/{mine['id']}", json={**mine, 'sales_pic': 'BELLA', 'notes': 'checked'}, headers=H)
    assert r.status_code == 200 and r.json()['sales_pic'] == 'ANDI' and r.json()['version'] == 2
    stale = andi.patch(f"/api/v1/transactions/{mine['id']}", json={**mine, 'notes': 'stale'}, headers=H)
    assert stale.status_code == 409
    new = andi.post('/api/v1/transactions', json=dict(transaction_number='200', year=2026, month=6, sales_pic='EKA', project_status='ON GOING', number_of_shipment=1), headers=H)
    assert new.status_code == 200 and new.json()['sales_pic'] == 'ANDI'
    assert andi.delete(f"/api/v1/transactions/{new.json()['id']}", params={'version': 1}, headers=H).status_code == 403


def test_ops_only_operational_fields(admin):
    ops = client_as('ops@x.com')
    row = next(r for r in admin.get('/api/v1/bootstrap').json()['rows'] if r['transaction_number'] == '003')
    r = ops.patch(f"/api/v1/transactions/{row['id']}", json={**row, 'fee': 1, 'total_business': 1, 'issue': 'Weather'}, headers=H)
    assert r.status_code == 200, r.text
    after = next(x for x in admin.get('/api/v1/bootstrap').json()['rows'] if x['id'] == row['id'])
    assert after['fee'] == row['fee'] and after['total_business'] == row['total_business'] and after['issue'] == 'Weather'


def test_validation_duplicates_and_delete(admin):
    bad = admin.post('/api/v1/transactions', json=dict(transaction_number='300', year=2026, month=13, sales_pic='A', project_status='DONE', number_of_shipment=1), headers=H)
    assert bad.status_code == 422 and bad.json()['detail']['code'] == 'VALIDATION'
    dup = admin.post('/api/v1/transactions', json=dict(transaction_number='001', year=2026, month=3, sales_pic='ANDI', project_status='ON GOING', number_of_shipment=1), headers=H)
    assert dup.status_code == 422 and 'already exists' in dup.json()['detail']['message']
    row = next(r for r in admin.get('/api/v1/bootstrap').json()['rows'] if r['transaction_number'] == '004')
    assert admin.delete(f"/api/v1/transactions/{row['id']}", params={'version': row['version']}, headers=H).status_code == 200
    assert all(r['id'] != row['id'] for r in admin.get('/api/v1/bootstrap').json()['rows'])
    actions = {a['action'] for a in admin.get('/api/v1/admin/audit').json()}
    assert {'IMPORT', 'TARGETS', 'UPDATE', 'DELETE', 'USER'} <= actions


def test_reimport_update_mode_and_xlsx(admin):
    import io, openpyxl
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'REKAP OMZET HMI 2026'
    for row in (FX / 'golden_transactions.csv').read_text().splitlines():
        ws.append([int(c) if c.isdigit() and not c.startswith('0') else c for c in row.split(',')])
    buf = io.BytesIO(); wb.save(buf)
    r = admin.post('/api/v1/import/transactions', files={'file': ('wb.xlsx', buf.getvalue())}, data={'mode': 'update', 'commit': 'false'}, headers=H)
    assert r.status_code == 200, r.text
    s = r.json()['summary']
    assert s['update'] == 2 and s['skip'] == 3 and s['insert'] == 1 and s['skippedNonData'] == 1  # 004 was soft-deleted -> new insert; year from sheet name


def test_targets_validation(admin):
    bad = admin.put('/api/v1/targets', json={'targets': [dict(target_type='SALES', entity='ANDI', year=2026, month=3, target_amount=-1)]}, headers=H)
    assert bad.status_code == 422
    cleared = admin.put('/api/v1/targets', json={'targets': [dict(target_type='SALES', entity='ANDI', year=2026, month=4, target_amount=None)]}, headers=H).json()
    assert cleared['removed'] == 1


def test_admin_cannot_demote_self(admin):
    assert admin.put('/api/v1/admin/users', json=dict(email='admin@x.com', role='SALES', sales_pic='X'), headers=H).status_code == 422


def test_static_ui_served():
    r = TestClient(app).get('/')
    assert r.status_code == 200 and 'Shipping Business System' in r.text


def test_time_endpoint_and_masking(admin):
    t = admin.get('/api/v1/dashboard/time', params=dict(preset='MONTH', year=2026, month=4, mode='prev')).json()
    assert t['change']['fee'] == -40 and t['compareLabel'] == 'MAR 2026'
    ops = client_as('ops@x.com').get('/api/v1/dashboard/time', params=dict(preset='MONTH', year=2026, month=4, mode='prev')).json()
    assert ops['current']['fee'] is None and ops['change']['fee'] is None and ops['current']['business'] is not None
    assert admin.get('/api/v1/dashboard/time', params=dict(preset='BAD')).status_code == 422


def test_target_batch_does_not_erase_valid_data(admin):
    original = admin.get('/api/v1/bootstrap').json()['targets']
    item = original[0]
    extra = {**item, 'entity': 'NEW'}
    for invalid in [{**item, 'target_amount': 'invalid'}, {k: v for k, v in item.items() if k != 'target_amount'}, extra]:
        assert admin.put('/api/v1/targets', json={'targets': [extra, invalid]}, headers=H).status_code == 422
        assert admin.get('/api/v1/bootstrap').json()['targets'] == original


def test_operations_import_respects_edit_limits(admin):
    ops = client_as('ops@x.com')
    def current():
        return next(x for x in admin.get('/api/v1/bootstrap').json()['rows'] if x['transaction_number'] == '001')
    before = current()
    header, row = (FX / 'golden_transactions.csv').read_text().splitlines()[:2]
    fields = row.split(',')
    fields[4], fields[17], fields[20], fields[27] = 'CHANGED', '100', '200', 'Delayed'
    data = (header + '\n' + ','.join(fields)).encode()
    response = ops.post('/api/v1/import/transactions', files={'file': ('ops.csv', data, 'text/csv')},
                        data={'year': '2026', 'mode': 'update', 'commit': 'true'}, headers=H)
    assert response.json()['committed']['update'] == 1
    after = current()
    assert after['issue'] == 'Delayed'
    for key in ('fee', 'sales_pic', 'total_business'):
        assert after[key] == before[key]


def test_default_reporting_month(admin, monkeypatch):
    from datetime import datetime
    class Clock(datetime):
        @classmethod
        def now(cls, tz):
            assert tz.key == 'Asia/Jakarta'
            return cls(2027, 2, 1, tzinfo=tz)
    monkeypatch.setattr('app.main.datetime', Clock)
    t = admin.get('/api/v1/dashboard/time').json()
    assert (t['label'], t['compareLabel']) == ('JAN–FEB 2027', 'JAN–FEB 2026')
    s = admin.get('/api/v1/dashboard/summary').json()
    assert (s['year'], s['monthTo']) == (2027, 2)


def test_health_reports_unavailable_database(monkeypatch):
    def unavailable():
        raise RuntimeError('sensitive diagnostics')
    monkeypatch.setattr('app.main.db.session', unavailable)
    response = TestClient(app).get('/api/v1/health')
    assert response.status_code == 503 and response.json() == {'ok': False}


def test_google_login_boundary(monkeypatch):
    from google.auth.exceptions import TransportError
    from google.oauth2 import id_token
    from app import main
    monkeypatch.setattr(main, '_attempts', type(main._attempts)(main._attempts.default_factory))
    monkeypatch.setattr(main, 'GOOGLE_CLIENT_ID', 'test-client')
    monkeypatch.setattr(main, 'PRODUCTION', True)
    client = TestClient(app, base_url='https://testserver')
    claims = dict(iss='https://accounts.google.com', email='admin@x.com', email_verified=True)
    def verify(token, request, audience):
        assert audience == 'test-client'
        if token == 'outage':
            raise TransportError('unavailable')
        return claims
    monkeypatch.setattr(id_token, 'verify_oauth2_token', verify)
    def login(token='test'):
        return client.post('/api/v1/auth/google', json={'credential': token}, headers=H)
    assert login('outage').status_code == 503
    for value in (False, 'false', None):
        claims['email_verified'] = value
        assert login().status_code == 401
    claims['email_verified'] = True
    claims['email'] = 'unregistered@example.invalid'
    assert login().status_code == 403
    claims['email'] = 'admin@x.com'
    response = login()
    assert response.status_code == 200
    cookie = response.headers['set-cookie'].lower()
    assert all(x in cookie for x in ('httponly', 'secure', 'samesite=lax'))
    assert client.get('/api/v1/bootstrap').status_code == 200
    assert client.post('/api/v1/auth/logout', headers=H).status_code == 200
    assert client.get('/api/v1/bootstrap').status_code == 401


def test_invalid_period_and_amount_cannot_be_silently_imported(admin):
    csv = (b'NUMBER OF TRANSACTION,NUMBER OF SHIPMENT,YEAR,PERIODE,PIC SALES,STATUS PROJECT,FEE\n'
           b'BAD-Y,1,202X,DEC,ANDI,PENDING,100\nBAD-F,1,2026,DEC,ANDI,PENDING,bad\n')
    for commit in ('false', 'true'):
        response = admin.post('/api/v1/import/transactions', headers=H,
                              files={'file': ('trial.csv', csv, 'text/csv')},
                              data={'year': '2026', 'commit': commit})
        assert response.status_code == 200, response.text
        assert response.json()['summary']['reject'] == 2
        assert response.json()['summary']['insert'] == 0
    for year, month in [(2026.5, 1), (2026, 1.5)]:
        response = admin.post('/api/v1/transactions', headers=H, json={
            'transaction_number': 'BAD-DATE', 'year': year, 'month': month,
            'sales_pic': 'ANDI', 'project_status': 'PENDING', 'number_of_shipment': 1})
        assert response.status_code == 422, response.text


def test_rate_limit_expires_idle_clients_and_preserves_recent_attempts(monkeypatch):
    from collections import defaultdict, deque
    from types import SimpleNamespace
    from app import main

    buckets = defaultdict(deque, {str(i): deque([1]) for i in range(1001)})
    buckets['recent'] = deque([995])
    monkeypatch.setattr(main, '_attempts', buckets)
    monkeypatch.setattr(main, '_next_sweep', 0)
    monkeypatch.setattr(main, 'time', SimpleNamespace(time=lambda: 1000))
    request = SimpleNamespace(client=SimpleNamespace(host='recent'))
    main.rate_limit(request, limit=2)
    assert list(buckets) == ['recent']
    assert list(buckets['recent']) == [995, 1000]
    with pytest.raises(main.ApiError) as exc:
        main.rate_limit(request, limit=2)
    assert exc.value.status == 429


def test_export_escapes_control_characters_and_preserves_blank_values(monkeypatch):
    import csv
    import io
    from app import main

    values = ['\tvalue', '\rvalue', '\nvalue', '=1', '+1', '-1', '@x', '', None, 12]
    monkeypatch.setattr(main.service, 'visible_rows', lambda user: ([{'notes': v} for v in values], []))
    response = main.export_csv(user={'role': 'ADMIN'})
    rows = list(csv.DictReader(io.StringIO(response.body.decode('utf-8-sig'), newline='')))
    assert [r['NOTES'] for r in rows] == ["'" + v for v in values[:7]] + ['', '', '12']
