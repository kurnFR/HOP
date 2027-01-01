"""
Shipping Business System - Professional Edition API (FastAPI).
Serves /api/v1/* and the shared web UI (apps/web-ui) as static files.

Run locally:  uvicorn app.main:app --reload   (from apps/professional/backend)
"""
from __future__ import annotations

import csv
import io
import os
import pathlib
import re
import time
from collections import defaultdict, deque
from threading import Lock
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, File, Form, Request, Response, UploadFile
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel

from . import calculations as C
from .db import Database
from .service import ApiError, Service

# ---------------- configuration ----------------
APP_ENV = os.getenv('APP_ENV', 'development').strip().lower()
if APP_ENV not in ('development', 'test', 'staging', 'production'):
    raise RuntimeError('Unknown APP_ENV')
PRODUCTION = APP_ENV in ('staging', 'production')
SECRET_KEY = os.getenv('SECRET_KEY', '')
if not SECRET_KEY:
    if PRODUCTION:
        raise RuntimeError('SECRET_KEY must be set in production')
    SECRET_KEY = 'dev-only-insecure-key'
DATABASE_URL = os.getenv('DATABASE_URL', 'sqlite:///./sbs.db')
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID', '')
if PRODUCTION:
    if len(SECRET_KEY.strip()) < 32 or SECRET_KEY.startswith('change-me'):
        raise RuntimeError('Set a random SECRET_KEY of at least 32 characters')
    if not GOOGLE_CLIENT_ID.strip() or GOOGLE_CLIENT_ID == '1234567890-xxxx.apps.googleusercontent.com':
        raise RuntimeError('Set GOOGLE_CLIENT_ID to the configured OAuth client')
    if not DATABASE_URL.startswith(('postgresql://', 'postgres://')):
        raise RuntimeError('Configure PostgreSQL for staging and production')
ALLOW_DEV_LOGIN = os.getenv('ALLOW_DEV_LOGIN', 'false').lower() == 'true' and not PRODUCTION
SESSION_HOURS = int(os.getenv('SESSION_HOURS', '12'))
MAX_UPLOAD_MB = int(os.getenv('MAX_UPLOAD_MB', '10'))
WEB_UI_DIR = pathlib.Path(os.getenv('WEB_UI_DIR', pathlib.Path(__file__).resolve().parents[3] / 'web-ui'))
COOKIE = 'sbs_session'

db = Database(DATABASE_URL)
db.migrate()
service = Service(db)
service.ensure_bootstrap_admin(os.getenv('BOOTSTRAP_ADMIN_EMAIL', ''))
signer = URLSafeTimedSerializer(SECRET_KEY, salt='sbs-session-v1')

app = FastAPI(title='Shipping Business System API', version=C.VERSION, docs_url=None if PRODUCTION else '/api/docs', redoc_url=None,
              openapi_url=None if PRODUCTION else '/api/openapi.json')


# ---------------- middleware: security headers + CSRF ----------------
CSP = ("default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com; "
       "connect-src 'self' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; "
       "img-src 'self' data: https://*.googleusercontent.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")


@app.middleware('http')
async def guard(request: Request, call_next):
    if request.url.path.startswith('/api/') and request.method in ('POST', 'PUT', 'PATCH', 'DELETE') and request.headers.get('x-sbs-csrf') != '1':
        return JSONResponse({'detail': {'code': 'CSRF', 'message': 'Missing CSRF header'}}, status_code=403)
    response = await call_next(request)
    response.headers['Content-Security-Policy'] = CSP
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    response.headers['Cross-Origin-Opener-Policy'] = 'same-origin-allow-popups'
    if PRODUCTION:
        response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.exception_handler(ApiError)
async def api_error(_: Request, exc: ApiError):
    return JSONResponse({'detail': {'code': exc.code, 'message': exc.message, 'errors': exc.details}}, status_code=exc.status)


# ---------------- auth helpers ----------------
_attempts: dict[str, deque] = defaultdict(deque)
_attempts_lock = Lock()
_next_sweep = 0.0


def rate_limit(request: Request, limit=10, window=60):
    ip = request.client.host if request.client else 'unknown'
    global _next_sweep
    with _attempts_lock:
        now = time.time()
        if len(_attempts) > 1000 and now >= _next_sweep:
            for key in [k for k, dq in _attempts.items() if not dq or dq[-1] < now - window]:
                _attempts.pop(key, None)
            _next_sweep = now + window
        q = _attempts[ip]
        while q and q[0] < now - window:
            q.popleft()
        if len(q) >= limit:
            raise ApiError(429, 'RATE_LIMIT', 'Too many sign-in attempts. Wait a minute and try again.')
        q.append(now)


def start_session(response: Response, email: str):
    user = service.get_user(email)
    if not user or not user['active']:
        raise ApiError(403, 'FORBIDDEN', f'{email} is not registered or is inactive. Ask an administrator to add you.')
    response.set_cookie(COOKIE, signer.dumps({'e': user['email']}), max_age=SESSION_HOURS * 3600, httponly=True, secure=PRODUCTION, samesite='lax', path='/')
    return {'ok': True, 'email': user['email'], 'role': user['role']}


def current_user(request: Request):
    token = request.cookies.get(COOKIE)
    if not token:
        raise ApiError(401, 'UNAUTHENTICATED', 'Please sign in')
    try:
        data = signer.loads(token, max_age=SESSION_HOURS * 3600)
    except SignatureExpired:
        raise ApiError(401, 'UNAUTHENTICATED', 'Session expired. Please sign in again.')
    except BadSignature:
        raise ApiError(401, 'UNAUTHENTICATED', 'Invalid session')
    user = service.get_user(data.get('e'))
    if not user or not user['active']:  # re-checked on every request: deactivation takes effect immediately
        raise ApiError(401, 'UNAUTHENTICATED', 'Account is not active')
    return user


# ---------------- schemas ----------------
class GoogleLogin(BaseModel):
    credential: str


class DevLogin(BaseModel):
    email: str


class TargetsIn(BaseModel):
    targets: list[dict]


# ---------------- routes: auth ----------------
@app.get('/api/v1/health')
def health():
    try:
        with db.session() as session:
            session.execute('SELECT 1 FROM users LIMIT 1').fetchone()
    except Exception:
        return JSONResponse({'ok': False}, status_code=503)
    return {'ok': True, 'version': C.VERSION, 'env': APP_ENV}


@app.get('/api/v1/auth/config')
def auth_config():
    return {'google_client_id': GOOGLE_CLIENT_ID, 'allow_dev_login': ALLOW_DEV_LOGIN}


@app.post('/api/v1/auth/google')
def login_google(body: GoogleLogin, request: Request, response: Response):
    rate_limit(request)
    if not GOOGLE_CLIENT_ID:
        raise ApiError(400, 'BAD_REQUEST', 'Google sign-in is not configured')
    from google.auth import exceptions as google_errors
    from google.auth.transport import requests as grequests
    from google.oauth2 import id_token
    try:
        claims = id_token.verify_oauth2_token(body.credential, grequests.Request(), GOOGLE_CLIENT_ID)
    except google_errors.TransportError:
        raise ApiError(503, 'UNAVAILABLE', 'Google sign-in is temporarily unavailable')
    except (ValueError, google_errors.GoogleAuthError):
        raise ApiError(401, 'UNAUTHENTICATED', 'Google sign-in could not be verified')
    if claims.get('iss') not in ('accounts.google.com', 'https://accounts.google.com') or claims.get('email_verified') is not True:
        raise ApiError(401, 'UNAUTHENTICATED', 'Google account email is not verified')
    if not isinstance(claims.get('email'), str) or not claims['email'].strip():
        raise ApiError(401, 'UNAUTHENTICATED', 'Google account email is not verified')
    return start_session(response, claims['email'].lower())


@app.post('/api/v1/auth/dev')
def login_dev(body: DevLogin, request: Request, response: Response):
    if not ALLOW_DEV_LOGIN:
        raise ApiError(404, 'NOT_FOUND', 'Not available')
    rate_limit(request)
    return start_session(response, body.email.strip().lower())


@app.post('/api/v1/auth/logout')
def logout(response: Response):
    response.delete_cookie(COOKIE, path='/')
    return {'ok': True}


# ---------------- routes: data ----------------
@app.get('/api/v1/bootstrap')
def bootstrap(user=Depends(current_user)):
    return service.bootstrap(user)


@app.post('/api/v1/transactions')
def create_tx(body: dict, user=Depends(current_user)):
    body.pop('id', None)
    return service.save_transaction(user, body)


@app.patch('/api/v1/transactions/{tx_id}')
def update_tx(tx_id: str, body: dict, user=Depends(current_user)):
    body['id'] = tx_id
    return service.save_transaction(user, body)


@app.delete('/api/v1/transactions/{tx_id}')
def delete_tx(tx_id: str, version: int, user=Depends(current_user)):
    return service.delete_transaction(user, tx_id, version)


@app.put('/api/v1/targets')
def put_targets(body: TargetsIn, user=Depends(current_user)):
    return service.save_targets(user, body.targets)


def read_table(filename: str, content: bytes):
    """Return (2D table, year hint) from CSV or XLSX (cached formula values)."""
    name = (filename or '').lower()
    if name.endswith('.xlsx') or name.endswith('.xlsm'):
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        sheet = next((ws for ws in wb.worksheets for row in ws.iter_rows(min_row=1, max_row=1, values_only=True)
                      if any(C.normalize_key(c) in ('NUMBER OF TRANSACTION', 'TRANSACTION NUMBER') for c in row)), wb.worksheets[0])
        table = [[('' if c is None else c.isoformat() if hasattr(c, 'isoformat') else c) for c in row] for row in sheet.iter_rows(values_only=True)]
        m = re.search(r'(20\d{2})', sheet.title)
        return table, int(m.group(1)) if m else None
    if name.endswith('.csv') or name.endswith('.txt'):
        text = content.decode('utf-8-sig', errors='replace')
        header = re.sub(r'"[^"]*"', '', (text.splitlines() or [''])[0])
        delimiter = ';' if header.count(';') > header.count(',') else ','
        return [row for row in csv.reader(io.StringIO(text), delimiter=delimiter) if any(str(c).strip() for c in row)], None
    raise ApiError(415, 'BAD_REQUEST', 'Upload a .csv or .xlsx file')


@app.post('/api/v1/import/transactions')
async def import_tx(file: UploadFile = File(...), year: int | None = Form(None), mode: str = Form('skip'), commit: bool = Form(False),
                    user=Depends(current_user)):
    content = await file.read(MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise ApiError(413, 'BAD_REQUEST', f'File larger than {MAX_UPLOAD_MB} MB')
    table, hint = read_table(file.filename, content)
    return service.import_table(user, table, year or hint, 'update' if mode == 'update' else 'skip', commit)


@app.get('/api/v1/dashboard/summary')
def dashboard_summary(type: str = 'SALES', year: int | None = None, month_from: int = 1, month_to: int | None = None, user=Depends(current_user)):
    today = datetime.now(ZoneInfo('Asia/Jakarta'))
    year = today.year if year is None else year
    month_to = today.month if month_to is None else month_to
    if not (1 <= month_from <= month_to <= 12):
        raise ApiError(422, 'VALIDATION', 'Invalid month range')
    return service.dashboard_summary(user, type, year, month_from, month_to)


@app.get('/api/v1/dashboard/time')
def dashboard_time(preset: str = 'YTD', year: int | None = None, month: int | None = None, mode: str = 'yoy', month_from: int = 1, user=Depends(current_user)):
    today = datetime.now(ZoneInfo('Asia/Jakarta'))
    year = today.year if year is None else year
    month = today.month if month is None else month
    return service.time_compare(user, preset, year, month, mode, month_from)


@app.get('/api/v1/export/transactions.csv')
def export_csv(year: int | None = None, user=Depends(current_user)):
    from . import rbac as R
    p = R.policy(user['role'])
    if not p or not p['exportData']:
        raise ApiError(403, 'FORBIDDEN', 'Export not allowed')
    rows, _ = service.visible_rows(user)
    if year:
        rows = [r for r in rows if r['year'] == year]
    fields = [f for f in C.TX_FIELDS if p['seeFee'] or f not in ('fee', 'payment_fee_status')]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([f.upper().replace('_', ' ') for f in fields])
    for r in rows:
        r = {k: f'{v}0' if isinstance(v, float) and re.fullmatch(r'-?[1-9]\d{0,2}\.\d{3}', str(v)) else v for k, v in r.items()}
        w.writerow([("'" + str(v)) if isinstance(v, str) and v.startswith(('=', '+', '-', '@', '\t', '\r', '\n')) else ('' if v is None else v) for v in (r.get(f) for f in fields)])
    return PlainTextResponse('\ufeff' + buf.getvalue(), media_type='text/csv', headers={'Content-Disposition': 'attachment; filename="transactions.csv"'})


@app.get('/api/v1/admin/users')
def list_users(user=Depends(current_user)):
    return service.list_users(user)


@app.put('/api/v1/admin/users')
def save_user(body: dict, user=Depends(current_user)):
    return service.save_user(user, body)


@app.get('/api/v1/admin/audit')
def list_audit(limit: int = 300, user=Depends(current_user)):
    return service.list_audit(user, limit)


# ---------------- static UI ----------------
if WEB_UI_DIR.exists():
    app.mount('/', StaticFiles(directory=str(WEB_UI_DIR), html=True), name='ui')
