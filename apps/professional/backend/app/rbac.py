"""Role policies - mirror of shared/rbac.js. Keep both files identical in meaning."""
from __future__ import annotations

ALL_PAGES = ['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial', 'transactions', 'targets', 'import', 'quality', 'admin']
OPERATIONAL_FIELDS = ['vessel_name', 'vessel_size', 'deadweight_df', 'route', 'pol', 'pod', 'project_status', 'prorate', 'demurrage',
                      'demurrage_note', 'stay_pol', 'stay_pod', 'total_stay', 'performance_shipment', 'issue', 'notes', 'ownership_name', 'customer_name']

POLICIES = {
    'ADMIN': dict(label='Admin', pages=ALL_PAGES, scope='ALL', create=True, edit='ALL', remove=True, importData=True, editTargets=True,
                  targetTypes=['SALES', 'OWNERSHIP', 'CUSTOMER'], manageUsers=True, exportData=True, seeFee=True),
    'MANAGEMENT': dict(label='Management', pages=['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial', 'transactions', 'targets', 'quality'],
                       scope='ALL', create=False, edit='NONE', remove=False, importData=False, editTargets=False,
                       targetTypes=['SALES', 'OWNERSHIP', 'CUSTOMER'], manageUsers=False, exportData=True, seeFee=True),
    'SALES': dict(label='Sales', pages=['sales', 'time', 'operations', 'transactions', 'targets'], scope='OWN', create=True, edit='OWN_NO_PIC', remove=False,
                  importData=False, editTargets=False, targetTypes=['SALES'], manageUsers=False, exportData=True, seeFee=True),
    'OPERATIONS': dict(label='Operations', pages=['time', 'ownership', 'customer', 'operations', 'transactions', 'targets', 'import', 'quality'], scope='ALL',
                       create=True, edit='OPERATIONAL', remove=False, importData=True, editTargets=False, targetTypes=['OWNERSHIP', 'CUSTOMER'],
                       manageUsers=False, exportData=True, seeFee=False),
}


class Forbidden(Exception):
    pass


def policy(role):
    return POLICIES.get(role)


def public_policy(role):
    p = policy(role)
    return None if p is None else {**p, 'operationalFields': OPERATIONAL_FIELDS}


def can_see_row(user, r) -> bool:
    p = policy(user['role'])
    if not p or r.get('deleted'):
        return False
    return p['scope'] == 'ALL' or str(r.get('sales_pic') or '').upper() == str(user.get('sales_pic') or '').upper()


def mask_row(user, r):
    p = policy(user['role'])
    if p and p['seeFee']:
        return r
    return {**r, 'fee': None, 'payment_fee_status': None}


def scope_rows(user, rows):
    return [mask_row(user, r) for r in rows if can_see_row(user, r)]


def scope_targets(user, targets):
    p = policy(user['role'])
    if not p:
        return []
    out = []
    for t in targets:
        if t['target_type'] not in p['targetTypes']:
            continue
        if p['scope'] == 'OWN' and t['target_type'] == 'SALES' and str(t['entity']).upper() != str(user.get('sales_pic') or '').upper():
            continue
        out.append(t)
    return out


def authorize_write(user, existing, incoming: dict) -> dict:
    p = policy(user['role'])
    if not p:
        raise Forbidden('unknown role')
    if existing is None and not p['create']:
        raise Forbidden('cannot create transactions')
    if existing is not None and p['edit'] == 'NONE':
        raise Forbidden('read-only role')
    own = str(user.get('sales_pic') or '').upper()
    if p['scope'] == 'OWN':
        if existing is not None and str(existing.get('sales_pic')).upper() != own:
            raise Forbidden('not your transaction')
        incoming['sales_pic'] = own
    if existing is not None and p['edit'] == 'OPERATIONAL':
        patched = dict(existing)
        for f in OPERATIONAL_FIELDS:
            if f in incoming:
                patched[f] = incoming[f]
        return patched
    if not p['seeFee']:
        if existing is not None:
            incoming['fee'], incoming['payment_fee_status'] = existing.get('fee'), existing.get('payment_fee_status')
        else:
            incoming['fee'], incoming['payment_fee_status'] = None, ''
    return incoming
