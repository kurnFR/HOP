# Professional Edition | Living baseline

> **Version:** 0.3.1 · **Updated:** 2026-12-21 · **Status:** Tested on SQLite and PostgreSQL 16.2. Docker and staging deployment pending
>
> **Maintenance rule:** update this file, the shared docs and `CHANGELOG.md` with every feature, fix, configuration or decision change. Never mark tests as passed without evidence.

## 1. Objective
A production web app on a VPS with a custom domain, individual Google sign-in, server-side RBAC and one shared PostgreSQL company database. Uses the same UI and business rules as the Google Edition.

## 2. Architecture
```text
Browser ──HTTPS──► Caddy (TLS) ──► FastAPI (uvicorn)
                                     ├─ /api/v1/*  auth, bootstrap, transactions, targets, import, dashboard summary, export, admin
                                     └─ /          shared web UI (apps/web-ui, static)
                                   PostgreSQL 16 (private Docker network)
```

## 3. Stack decision changes vs v0.1.0 spec
| Area | v0.1.0 plan | v0.2.0 implementation | Reason |
|---|---|---|---|
| Frontend | React + TypeScript + Vite | Shared vanilla HTML/CSS/JS UI | One UI for both editions (identical dashboards, no build step, runs in Apps Script). React migration remains possible later. |
| ORM/migrations | SQLAlchemy + Alembic | Thin DB-API layer + versioned SQL files (`migrations/*.sql`) | Portable SQLite/PostgreSQL with minimal dependencies |
| Sessions | TBD | Signed HttpOnly cookie (itsdangerous) + CSRF header | Simple, stateless, revocation via user status re-check |

## 4. Files
| Path | Role |
|---|---|
| `backend/app/main.py` | FastAPI app, routes, security headers, CSRF, sessions, static UI |
| `backend/app/service.py` | Business service (mirror of `shared/server-core.js`) |
| `backend/app/calculations.py` | Python engine (mirror of `shared/calculations.js`), golden-tested |
| `backend/app/rbac.py` | Role policies (mirror of `shared/rbac.js`) |
| `backend/app/db.py`, `backend/migrations/` | Database layer and schema |
| `backend/tests/` | Golden parity + end-to-end API tests |
| `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `.env.example`, `scripts/backup.sh` | Deployment |

## 5. API
`GET /api/v1/health` · `GET /api/v1/auth/config` · `POST /api/v1/auth/google` · `POST /api/v1/auth/dev` (dev only) · `POST /api/v1/auth/logout` ·
`GET /api/v1/bootstrap` · `POST /api/v1/transactions` · `PATCH|DELETE /api/v1/transactions/{id}` · `PUT /api/v1/targets` ·
`POST /api/v1/import/transactions` (CSV/XLSX, preview/commit) · `GET /api/v1/dashboard/summary` · `GET /api/v1/dashboard/time?preset=YTD&year=2026&month=11&mode=yoy` · `GET /api/v1/export/transactions.csv` ·
`GET|PUT /api/v1/admin/users` · `GET /api/v1/admin/audit`

## 6. Status by milestone
| Milestone | Status |
|---|---|
| P0 Shared contract (schema, mapping, golden fixtures, RBAC) | Implemented; parity tested (JS ↔ Python) |
| P1 Infrastructure & identity | Implemented: Google ID token sign-in, sessions, CSRF, RBAC, audit. Tested with dev login; **live Google sign-in pending OAuth client** |
| P2 Transactions & import | Implemented: CRUD, optimistic locking, soft delete, CSV upload or paste, XLSX upload and export. Changing the default year or duplicate policy clears the preview. Tested |
| P3 Targets | Implemented; tested |
| P4 Dashboards | Implemented; browser E2E against running server (import → targets → dashboards → create transaction) without JS errors under strict CSP |
| P5 Production hardening | Docker/Compose/Caddy/backups written; **not yet executed**; CI runs tests on SQLite + PostgreSQL |

## 7. Change history
| Date | Version | Type | Change | Verification | Status |
|---|---|---|---|---|---|
| 2026-12-11 | 0.1.0 | baseline | Initial specification | Spec only | Planned |
| 2026-12-11 | 0.2.0 | feature | Full implementation of API, DB, auth, RBAC, import (CSV/XLSX), dashboards via shared UI, deployment files, CI | 18 pytest tests (SQLite) + browser E2E pass | Implemented; PostgreSQL/Docker pending |
| 2026-12-11 | 0.2.0 | change | Frontend/ORM decisions changed (see §3) | n/a | Implemented |
| 2026-12-11 | 0.3.0 | feature | Time intelligence + auto-play (shared UI); `GET /api/v1/dashboard/time`; Python mirror of time functions | 20 pytest + browser E2E; server/browser YoY parity on demo data | Implemented; PostgreSQL/Docker still pending |
| 2026-12-11 | 0.3.1 | decision | Confirmed D8–D11 (MTD = as-of month; YTD = JAN→as-of vs same months last year; "no base"; default YTD vs LY). Python `time_window`/`compare_window` already follow these rules (covered by `test_time_windows_and_compare`) | Docs only; shared test added | Confirmed |
| 2026-12-21 | 0.3.1 | integration | Restored the backend and fixed PostgreSQL migration persistence | 21 tests passed on each database and the local Chromium workflow passed | Live OAuth and Docker/Caddy pending |
| 2026-12-21 | 0.3.1 | staging | Current Jakarta reporting defaults, protected imports, readiness check and backup verification | Local PostgreSQL 16, Caddy HTTPS, restore and outage checks | Live Google OAuth and hosted staging pending |
