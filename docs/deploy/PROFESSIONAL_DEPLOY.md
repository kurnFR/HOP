# Deploying the Professional Edition (VPS + domain)

Stack: FastAPI (Python 3.12) serving the API and the shared UI · PostgreSQL 16 · Caddy (automatic HTTPS) · Docker Compose.

## Run locally (SQLite, dev login)
```bash
cd apps/professional/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
APP_ENV=development ALLOW_DEV_LOGIN=true BOOTSTRAP_ADMIN_EMAIL=you@company.com uvicorn app.main:app --reload
```
Open <http://localhost:8000>, sign in with the dev form as `you@company.com`, then import `shared/fixtures/demo_transactions_2026.csv` (Import page) and `demo_targets_2026.csv` (Targets page). API docs: <http://localhost:8000/api/docs> (disabled in production).

Tests: `python -m pytest -q tests` (SQLite) · `TEST_DATABASE_URL=postgresql://… python -m pytest -q tests` (PostgreSQL).

## Google sign-in
1. Google Cloud Console → APIs & Services → **Credentials → Create OAuth client ID → Web application**.
2. Authorized JavaScript origins: `https://your-domain` (and `http://localhost:8000` for testing).
3. Put the client ID in `.env` as `GOOGLE_CLIENT_ID`. Users sign in with their own Google accounts; only accounts added by an Admin get in.

## Production on a VPS
Requirements: Ubuntu 22.04+/24.04, 2 vCPU, 2–4 GB RAM, Docker + Compose plugin, DNS A record → VPS IP, ports 80/443 open.
```bash
git clone <your private repo> sbs && cd sbs/apps/professional
cp .env.example .env     # set DOMAIN, SECRET_KEY (openssl rand -hex 32), POSTGRES_PASSWORD, GOOGLE_CLIENT_ID, BOOTSTRAP_ADMIN_EMAIL
docker compose up -d --build
docker compose logs -f app
```
Caddy obtains the TLS certificate automatically. The database is only reachable inside the Docker network.
The first admin is created from `BOOTSTRAP_ADMIN_EMAIL` when the users table is empty.

### Backups
`scripts/backup.sh` creates a `pg_dump` in `backups/` (30-day retention). Schedule it with cron and copy backups off the server.
Test recovery into a new, empty database. Run `docker compose exec -T db createdb -U sbs restore_check` and then `docker compose exec -T db pg_restore --exit-on-error -U sbs -d restore_check < backups/<file>.dump`. Check migration history, sample users and targets before discarding the isolated copy.

### Updating
```bash
git pull && docker compose up -d --build     # migrations run automatically at start-up
```

## Security notes
- Signed, HttpOnly, SameSite=Lax session cookie (12 h); user status re-checked on every request (deactivation is immediate).
- CSRF: all state-changing API calls require the `X-SBS-CSRF` header (sent by the UI; cross-site forms cannot set it).
- Strict Content-Security-Policy, HSTS (production), `nosniff`, no-store API caching, login rate limiting, 10 MB upload limit.
- Dev login is impossible when `APP_ENV=production`.

See the [staging checklist](STAGING.md). Both `staging` and `production` require PostgreSQL, a separate random secret of at least 32 characters and a configured Google client ID. Use separate databases, credentials and OAuth origins. Dev login is disabled in both. Use a hex password for the Compose database URL. The health endpoint checks database availability and returns HTTP 503 if the users table cannot be read.
