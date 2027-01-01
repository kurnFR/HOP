"""
Business service - Python mirror of shared/server-core.js.
All authorization happens here (never in the browser). Every write runs in a DB transaction,
uses optimistic version checks and records an audit entry.
"""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from . import calculations as C
from . import rbac as R
from .db import Database

TX_COLUMNS = ['id', 'version', 'deleted'] + C.TX_FIELDS + ['created_at', 'created_by', 'updated_at', 'updated_by']
EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details=None):
        super().__init__(f'{code}: {message}')
        self.status, self.code, self.message, self.details = status, code, message, details


def forbidden(msg):
    return ApiError(403, 'FORBIDDEN', msg)


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def _row_out(r):
    r = dict(r)
    r['deleted'] = bool(r.get('deleted'))
    return r


class Service:
    def __init__(self, db: Database):
        self.db = db

    # ---------- reads ----------
    def get_user(self, email: str):
        with self.db.session() as s:
            u = s.one('SELECT * FROM users WHERE email = ?', (str(email or '').strip().lower(),))
        if u:
            u['active'] = bool(u['active'])
        return u

    def _rows(self, s):
        return [_row_out(r) for r in s.all('SELECT * FROM transactions WHERE deleted = 0')]

    def _targets(self, s):
        return s.all('SELECT * FROM targets ORDER BY target_type, entity, year, month')

    def _users(self, s):
        users = s.all('SELECT * FROM users ORDER BY email')
        for u in users:
            u['active'] = bool(u['active'])
        return users

    @staticmethod
    def require(user):
        if not user or not user.get('active') or not R.policy(user.get('role')):
            raise forbidden('Your account is not registered or is inactive. Ask an administrator for access.')
        return R.policy(user['role'])

    def bootstrap(self, user):
        p = self.require(user)
        with self.db.session() as s:
            rows, targets = self._rows(s), self._targets(s)
            out = {'me': {'email': user['email'], 'name': user['name'], 'role': user['role'], 'sales_pic': user.get('sales_pic') or '',
                          'policy': R.public_policy(user['role'])},
                   'rows': R.scope_rows(user, rows), 'targets': R.scope_targets(user, targets), 'serverTime': now_iso(), 'version': C.VERSION}
            if p['manageUsers']:
                out['users'] = self._users(s)
        return out

    def visible_rows(self, user):
        self.require(user)
        with self.db.session() as s:
            return R.scope_rows(user, self._rows(s)), R.scope_targets(user, self._targets(s))

    # ---------- audit ----------
    @staticmethod
    def _audit(s, user, action, entity, entity_id, summary):
        s.execute('INSERT INTO audit_log (id, at, actor, role, action, entity, entity_id, summary) VALUES (?,?,?,?,?,?,?,?)',
                  (str(uuid.uuid4()), now_iso(), user['email'], user['role'], action, entity, entity_id or '', str(summary or '')[:1000]))

    @staticmethod
    def _insert(s, rec):
        cols = [c for c in TX_COLUMNS if c in rec]
        s.execute(f"INSERT INTO transactions ({', '.join(cols)}) VALUES ({', '.join('?' for _ in cols)})",
                  [int(rec[c]) if c == 'deleted' else rec[c] for c in cols])

    @staticmethod
    def _update(s, rec, expected_version):
        cols = [c for c in TX_COLUMNS if c != 'id' and c in rec]
        cur = s.execute(f"UPDATE transactions SET {', '.join(c + ' = ?' for c in cols)} WHERE id = ? AND version = ?",
                        [int(rec[c]) if c == 'deleted' else rec[c] for c in cols] + [rec['id'], expected_version])
        if cur.rowcount != 1:
            raise ApiError(409, 'CONFLICT', 'This transaction was changed by someone else. Reload and try again.')

    # ---------- transactions ----------
    def save_transaction(self, user, inp: dict):
        self.require(user)
        with self.db.session(write=True) as s:
            existing = None
            if inp.get('id'):
                existing = s.one('SELECT * FROM transactions WHERE id = ? AND deleted = 0', (inp['id'],))
                if not existing or not R.can_see_row(user, existing):
                    raise ApiError(404, 'NOT_FOUND', 'Transaction not found')
            if existing:  # fields left out of an update keep their stored values
                inp = {**inp, **C.merge_record(existing, inp, [f for f in C.TX_FIELDS if f in inp]), 'version': inp.get('version')}
            incoming = C.clean_input(inp)
            try:
                incoming = R.authorize_write(user, existing, incoming)
            except R.Forbidden as e:
                raise forbidden(str(e))
            if existing and int(inp.get('version') or 0) != int(existing['version']):
                raise ApiError(409, 'CONFLICT', f"This transaction was changed by {existing['updated_by']} at {existing['updated_at']}. Reload and try again.")
            derived = C.derive(incoming)
            errors = [e for e in C.validate(derived) if e['severity'] == 'error']
            if errors:
                raise ApiError(422, 'VALIDATION', '; '.join(f"{e['field']}: {e['message']}" for e in errors), errors)
            dup = s.one('SELECT id FROM transactions WHERE deleted = 0 AND UPPER(transaction_number) = ? AND year = ? AND id <> ?',
                        (C.normalize_key(derived['transaction_number']), derived['year'], existing['id'] if existing else ''))
            if dup:
                raise ApiError(422, 'VALIDATION', f"Transaction number {derived['transaction_number']} already exists in {derived['year']}")
            rec = {k: v for k, v in derived.items() if not k.startswith('_') and k in TX_COLUMNS}
            rec['updated_at'], rec['updated_by'] = now_iso(), user['email']
            if existing:
                rec.update(id=existing['id'], version=int(existing['version']) + 1, deleted=False,
                           created_at=existing['created_at'], created_by=existing['created_by'])
                self._update(s, rec, existing['version'])
                changes = [f"{f}: {existing.get(f)} -> {rec.get(f)}" for f in C.TX_FIELDS if str(existing.get(f) or '') != str(rec.get(f) or '')]
                self._audit(s, user, 'UPDATE', 'transaction', rec['id'], '; '.join(changes) or 'No field changes')
            else:
                rec.update(id=str(uuid.uuid4()), version=1, deleted=False, created_at=rec['updated_at'], created_by=user['email'])
                self._insert(s, rec)
                self._audit(s, user, 'CREATE', 'transaction', rec['id'], f"Created {rec['transaction_number']}")
            return R.mask_row(user, _row_out(rec))

    def delete_transaction(self, user, tx_id: str, version: int):
        p = self.require(user)
        if not p['remove']:
            raise forbidden('You cannot delete transactions')
        with self.db.session(write=True) as s:
            ex = s.one('SELECT * FROM transactions WHERE id = ? AND deleted = 0', (tx_id,))
            if not ex:
                raise ApiError(404, 'NOT_FOUND', 'Transaction not found')
            if int(version) != int(ex['version']):
                raise ApiError(409, 'CONFLICT', 'Transaction changed since you loaded it. Reload and try again.')
            cur = s.execute('UPDATE transactions SET deleted = 1, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?',
                            (now_iso(), user['email'], tx_id, ex['version']))
            if cur.rowcount != 1:
                raise ApiError(409, 'CONFLICT', 'Transaction changed since you loaded it.')
            self._audit(s, user, 'DELETE', 'transaction', tx_id, f"Soft-deleted {ex['transaction_number']}")
        return {'ok': True}

    # ---------- targets ----------
    def save_targets(self, user, items: list):
        p = self.require(user)
        if not p['editTargets']:
            raise forbidden('Only administrators can change targets')
        if len(items) > 2000:
            raise ApiError(422, 'VALIDATION', 'Too many targets in one request (max 2000)')
        seen = set()
        saved = removed = 0
        with self.db.session(write=True) as s:
            for t in items:
                ttype, entity = C.normalize_key(t.get('target_type')), C.normalize_key(t.get('entity'))
                try:
                    year, month = int(str(t.get('year'))), int(str(t.get('month')))
                except (TypeError, ValueError):
                    raise ApiError(422, 'VALIDATION', f'Invalid target period for {entity}')
                if ttype not in C.TARGET_TYPES:
                    raise ApiError(422, 'VALIDATION', f"Invalid target type {t.get('target_type')}")
                if not entity:
                    raise ApiError(422, 'VALIDATION', 'Target entity is required')
                if not (2000 <= year <= 2100 and 1 <= month <= 12):
                    raise ApiError(422, 'VALIDATION', f'Invalid target period for {entity}')
                key = (ttype, entity, year, month)
                if key in seen:
                    raise ApiError(422, 'VALIDATION', f'Duplicate target for {entity} {year}-{month}')
                seen.add(key)
                raw = t.get('target_amount')
                amount = None if raw in (None, '') else C.parse_number(raw)
                if 'target_amount' not in t or (raw not in (None, '') and (amount is None or not amount > 0)):
                    raise ApiError(422, 'VALIDATION', f'Target for {entity} {year}-{month} must be greater than zero')
                cur = s.one('SELECT id FROM targets WHERE target_type = ? AND entity = ? AND year = ? AND month = ?', (ttype, entity, year, month))
                if amount is None:
                    if cur:
                        s.execute('DELETE FROM targets WHERE id = ?', (cur['id'],))
                        removed += 1
                    continue
                if cur:
                    s.execute('UPDATE targets SET target_amount = ?, updated_at = ?, updated_by = ? WHERE id = ?', (amount, now_iso(), user['email'], cur['id']))
                else:
                    s.execute('INSERT INTO targets (id, target_type, entity, year, month, target_amount, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?)',
                              (str(uuid.uuid4()), ttype, entity, year, month, amount, now_iso(), user['email']))
                saved += 1
            self._audit(s, user, 'TARGETS', 'target', '', f'Saved {saved}, removed {removed} target cells')
            targets = self._targets(s)
        return {'saved': saved, 'removed': removed, 'targets': R.scope_targets(user, targets)}

    # ---------- import ----------
    def import_table(self, user, table, default_year, mode: str, commit: bool):
        p = self.require(user)
        if not p['importData']:
            raise forbidden('You cannot import data')
        if not table or len(table) < 2:
            raise ApiError(422, 'VALIDATION', 'The file has no data rows')
        if len(table) > 5001:
            raise ApiError(422, 'VALIDATION', 'Import limited to 5000 rows per file')
        mapped = C.map_import_rows(table, default_year)
        if 'transaction_number' not in mapped['mapping']:
            raise ApiError(422, 'VALIDATION', 'Missing transaction number column. Check the header row.')
        with self.db.session(write=commit) as s:
            existing = {f"{C.normalize_key(r['transaction_number'])}|{r['year']}": r for r in self._rows(s)}
            seen, plan = set(), []
            for r in mapped['rows']:
                key = f"{C.normalize_key(r['transaction_number'])}|{r['year']}"
                # An update is judged on the merged record below, not on the file's partial row.
                errors = [] if mode == 'update' and key in existing else [e for e in r['_errors'] if e['severity'] == 'error']
                warnings = [e for e in r['_errors'] if e['severity'] != 'error']
                action = None
                if key in seen:
                    action = 'reject'
                    errors.append({'field': 'transaction_number', 'message': 'Duplicate within file'})
                seen.add(key)
                match = existing.get(key)
                if not action:
                    action = 'reject' if errors else ('update' if mode == 'update' else 'skip') if match else 'insert'
                record = {k: v for k, v in r.items() if not k.startswith('_')}
                changes = []
                if action in ('insert', 'update'):
                    # Validate what will be stored: merged with the existing row and limited by the user's role.
                    if action == 'update':
                        record = C.merge_record(match, r, mapped['mapping'])
                    record = C.derive(R.authorize_write(user, match if action == 'update' else None, record))
                    if action == 'update':
                        changes = [f for f in C.TX_FIELDS if str('' if match.get(f) is None else C.num_out(match[f]) if C.is_num(match[f]) else match[f])
                                   != str('' if record.get(f) is None else C.num_out(record[f]) if C.is_num(record[f]) else record[f])]
                        if not changes and not r['_malformed']:
                            action = 'skip'  # identical row: keep its version and audit trail
                    found = C.validate_import(record, r['_malformed'])
                    errors = [] if action == 'skip' else [e for e in found if e['severity'] == 'error']
                    warnings = [e for e in found if e['severity'] != 'error']
                    if errors:
                        action = 'reject'
                plan.append((r, match, action, errors, warnings, record, changes))
            summary = {'insert': 0, 'update': 0, 'skip': 0, 'reject': 0, 'skippedNonData': len(mapped['rejected']),
                       'unmappedColumns': sum(1 for m in mapped['mapping'] if not m)}
            for x in plan:
                summary[x[2]] += 1
            if not commit:
                preview = [{**{k: v for k, v in R.mask_row(user, rec).items() if not k.startswith('_')}, 'source_row': r['source_row'],
                            '_action': a, '_errors': e, '_warnings': w, '_flags': r['_flags'], '_changes': ch}
                           for r, m, a, e, w, rec, ch in plan]
                return {'summary': summary, 'preview': preview, 'nonData': mapped['rejected']}
            now, done = now_iso(), {'insert': 0, 'update': 0}
            for r, match, action, _, _, record, _ in plan:
                if action not in ('insert', 'update'):
                    continue
                rec = {k: v for k, v in record.items() if k in TX_COLUMNS}
                rec.update(updated_at=now, updated_by=user['email'], deleted=False)
                if action == 'update':
                    rec.update(id=match['id'], version=int(match['version']) + 1, created_at=match['created_at'], created_by=match['created_by'])
                    self._update(s, rec, match['version'])
                    done['update'] += 1
                else:
                    rec.update(id=str(uuid.uuid4()), version=1, created_at=now, created_by=user['email'])
                    self._insert(s, rec)
                    done['insert'] += 1
            self._audit(s, user, 'IMPORT', 'transaction', '',
                        f"Imported: {done['insert']} inserted, {done['update']} updated, {summary['reject']} rejected, {summary['skip']} skipped")
        return {'summary': summary, 'committed': done}

    # ---------- users & audit ----------
    def list_users(self, user):
        if not self.require(user)['manageUsers']:
            raise forbidden('Only administrators can manage users')
        with self.db.session() as s:
            return self._users(s)

    def save_user(self, user, u: dict):
        if not self.require(user)['manageUsers']:
            raise forbidden('Only administrators can manage users')
        email = str(u.get('email') or '').strip().lower()
        if not EMAIL_RE.match(email):
            raise ApiError(422, 'VALIDATION', 'Valid email is required')
        role = u.get('role')
        if not R.policy(role):
            raise ApiError(422, 'VALIDATION', 'Invalid role')
        if role == 'SALES' and not C.normalize_text(u.get('sales_pic')):
            raise ApiError(422, 'VALIDATION', 'Sales users must be linked to a Sales PIC')
        active = u.get('active') is not False
        if email == user['email'].lower() and (role != 'ADMIN' or not active):
            raise ApiError(422, 'VALIDATION', 'You cannot remove your own admin access')
        with self.db.session(write=True) as s:
            params = (C.normalize_text(u.get('name')) or email, role, C.normalize_key(u.get('sales_pic')) if role == 'SALES' else '', int(active), now_iso(), user['email'])
            if s.one('SELECT email FROM users WHERE email = ?', (email,)):
                s.execute('UPDATE users SET name = ?, role = ?, sales_pic = ?, active = ?, updated_at = ?, updated_by = ? WHERE email = ?', params + (email,))
            else:
                s.execute('INSERT INTO users (name, role, sales_pic, active, updated_at, updated_by, email) VALUES (?,?,?,?,?,?,?)', params + (email,))
            self._audit(s, user, 'USER', 'user', email, f"Role {role}{'' if active else ' (inactive)'}")
            return self._users(s)

    def list_audit(self, user, limit: int = 300):
        if not self.require(user)['manageUsers']:
            raise forbidden('Only administrators can view the audit log')
        with self.db.session() as s:
            return s.all('SELECT * FROM audit_log ORDER BY at DESC LIMIT ?', (max(1, min(int(limit), 2000)),))

    def ensure_bootstrap_admin(self, email: str):
        email = (email or '').strip().lower()
        if not email:
            return
        with self.db.session(write=True) as s:
            if not s.one('SELECT email FROM users LIMIT 1'):
                s.execute('INSERT INTO users (email, name, role, sales_pic, active, updated_at, updated_by) VALUES (?,?,?,?,?,?,?)',
                          (email, 'Administrator', 'ADMIN', '', 1, now_iso(), 'bootstrap'))

    # ---------- reporting ----------
    def dashboard_summary(self, user, ttype: str, year: int, month_from: int, month_to: int):
        ttype = ttype.upper()
        if ttype not in C.TARGET_TYPES:
            raise ApiError(422, 'VALIDATION', 'type must be SALES, OWNERSHIP or CUSTOMER')
        rows, targets = self.visible_rows(user)
        if ttype == 'SALES' and not R.policy(user['role'])['seeFee']:
            raise forbidden('Fee information is not available for your role')
        return {'type': ttype, 'year': year, 'monthFrom': month_from, 'monthTo': month_to,
                'total': C.performance_total(rows, targets, ttype, year, month_from, month_to),
                'entities': C.performance(rows, targets, ttype, year, month_from, month_to),
                'invoiceEquivalents': {'all': C.invoice_equivalents([r for r in rows if r['year'] == year and month_from <= r['month'] <= month_to]),
                                       'done': C.invoice_equivalents(C.done_rows([r for r in rows if r['year'] == year and month_from <= r['month'] <= month_to]))}}

    def time_compare(self, user, preset: str, year: int, month: int, mode: str, month_from: int = 1):
        preset, mode = preset.upper(), mode.lower()
        if preset not in C.PRESETS or mode not in ('prev', 'yoy', 'none') or not (1 <= month <= 12):
            raise ApiError(422, 'VALIDATION', 'Invalid preset, mode or month')
        rows, targets = self.visible_rows(user)
        out = C.time_compare(rows, targets, preset, year, month, mode, month_from)
        if not R.policy(user['role'])['seeFee']:
            for part in (out['current'], out['previous'] or {}, out['change']):
                for k in ('fee', 'feeRate', 'salesAchievement', 'salesTarget'):
                    if k in part:
                        part[k] = None
        return out
