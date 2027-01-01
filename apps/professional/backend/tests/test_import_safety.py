"""Regression tests: imports and partial updates must never lose or misread stored data."""
import pytest
from test_api import client_as
from app import calculations as C
from app import main


@pytest.fixture(scope='module')
def admin():
    main._attempts.clear()  # do not inherit another module's sign-in attempts
    return client_as('admin@x.com')

H = {'x-sbs-csrf': '1'}


def make(admin, number):
    tx = dict(transaction_number=number, number_of_shipment=1, year=2031, month=1, sales_pic='ANDI', project_status='DONE',
              fee=5000000, payment_fee_status='YES', total_business=900000000, vessel_size=300, deadweight_df=2000,
              invoice_group_id='G1', demurrage_note='NON DEMM', stay_pol=2, stay_pod=3)
    r = admin.post('/api/v1/transactions', json=tx, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def stored(admin, number):
    row = next(r for r in admin.get('/api/v1/bootstrap').json()['rows'] if r['transaction_number'] == number)
    return {f: row.get(f) if row.get(f) is not None else '' for f in C.TX_FIELDS}


def upload(admin, text, commit=True):
    r = admin.post('/api/v1/import/transactions', files={'file': ('f.csv', text.encode('utf-8'), 'text/csv')},
                   data={'mode': 'update', 'commit': 'true' if commit else 'false'}, headers=H)
    return r.status_code, r.json()


def test_number_formats():
    assert C.parse_number('750.000') == 750000
    assert C.parse_number('Rp 500.000') == 500000
    assert C.parse_number('0.500') == 0.5
    assert C.parse_decimal('1.000') == 1


def test_export_then_update_import_changes_nothing(admin):
    make(admin, 'SAFE-1')
    before = stored(admin, 'SAFE-1')
    text = admin.get('/api/v1/export/transactions.csv?year=2031').text
    status, body = upload(admin, text)
    assert status == 200 and body['summary']['reject'] == 0, body
    assert stored(admin, 'SAFE-1') == before


def test_partial_semicolon_import_and_partial_patch_keep_other_fields(admin):
    tx = make(admin, 'SAFE-2')
    status, body = upload(admin, 'TRANSACTION NUMBER;YEAR;VESSEL NAME;FREIGHT RATE\nSAFE-2;2031;NEW;50.000\n')
    assert status == 200 and body['summary']['update'] == 1, body
    row = stored(admin, 'SAFE-2')
    assert (row['vessel_name'], row['freight_rate'], row['total_business'], row['payment_fee_status']) == ('NEW', 50000, 900000000, 'YES')
    r = admin.patch(f"/api/v1/transactions/{tx['id']}", json={'version': 2, 'notes': 'changed'}, headers=H)
    assert r.status_code == 200, r.text
    row = stored(admin, 'SAFE-2')
    assert (row['notes'], row['fee'], row['vessel_size']) == ('changed', 5000000, 300)
    r = admin.patch(f"/api/v1/transactions/{tx['id']}", json={'notes': 'no version'}, headers=H)
    assert r.status_code == 409


def test_missing_transaction_column_is_refused(admin):
    status, _ = upload(admin, 'FOO\n1\n', False)
    assert status == 422


def test_reimport_updates_only_edited_rows(admin):
    make(admin, 'SAFE-3')
    text = admin.get('/api/v1/export/transactions.csv?year=2031').text
    status, body = upload(admin, text)
    assert status == 200 and body['summary']['update'] == 0 and body['summary']['reject'] == 0, body
    status, body = upload(admin, 'TRANSACTION NUMBER,YEAR,FEE\nSAFE-3,2031,6.000.000\n', False)
    assert body['preview'][0]['_changes'] == ['fee'], body
