# Professional Edition | Living baseline v0.1.0

**Status:** Planned, not implemented. **Last baseline:** 2026-12-11. Refer to `../shared/` for canonical calculations, mapping, RBAC and dashboards. Update this document and root CHANGELOG on every feature, fix or design change.

## Objective
VPS/domain-hosted company app using individual verified accounts, server-side RBAC and one company PostgreSQL database. Separate deployment and dataset from Google edition; no MVP synchronization.

## Stack
- React + TypeScript + Vite + Tailwind CSS frontend.
- Python FastAPI, Pydantic, SQLAlchemy, Alembic backend.
- PostgreSQL with UUID IDs, NUMERIC amounts, foreign keys, unique target constraints, indexes.
- pandas/openpyxl controlled import/export; pytest, Vitest, browser E2E tests.
- Docker Compose, Linux VPS, HTTPS reverse proxy, backups, monitoring, GitHub Actions CI.
- Verified Google OAuth/OIDC or secure email authentication (final provider pending).

## Relational entities
`users`, `roles`, `role_permissions`, `sales_people`, `ownership_companies`, `customer_companies`, `shipments`, `performance_targets`, `imports`, `audit_logs`, optional `invoice_groups`. Targets unique by type/entity/year/month. Consider typed FKs or separate target tables to enforce polymorphic entity references at DB level. Financial values use NUMERIC/Decimal.

## API outline
- `GET /api/v1/health`
- `GET,POST /api/v1/shipments`; `GET,PATCH /api/v1/shipments/{id}`
- `POST /api/v1/imports/shipments/preview`; `POST /api/v1/imports/shipments/commit`
- `GET,PUT /api/v1/targets`; `POST /api/v1/imports/targets`
- `GET /api/v1/dashboard/{name}`; `GET /api/v1/reports/export`
- Admin user management and audit endpoints.

Every endpoint must validate identity, role, row scope and field permissions; secure sessions/tokens, bounded pagination, input validation, audit, and non-disclosing errors.

## Proposed first files
```text
apps/professional/
  frontend/src/{components,pages,features,services,auth,tests}/
  backend/app/{core,db,models,schemas,api/v1,services}/
  backend/alembic/
  backend/tests/{unit,integration,security}/
  docker-compose.yml
  .env.example
```
These are planned code directories, not a working implementation.

## Milestones and acceptance
- **P0 Shared contract:** schema, import mapping, golden fixture results, approved RBAC.
- **P1 Infrastructure/security:** migrations, verified authentication, scoped authorization, audit; cross-role tests.
- **P2 Transactions:** CRUD, import preview/commit, duplicates, optimistic concurrency, export.
- **P3 Targets:** manual/import all categories; Sales active, others initially empty.
- **P4 Dashboards:** six views and shared calculation fixture reconciliation.
- **P5 Production:** CI, TLS, backups/restore, performance/security/accessibility, rollback.

## Risks
Unapproved role scopes, source workbook anomalies, generic target FK integrity, hosting/recovery decisions and incomplete tax/currency rules. Production DB must not be publicly exposed.

## Edition change history
| Date | Version | Type | Change | Verification | Status |
|---|---|---|---|---|---|
| 2026-12-11 | 0.1.0 | Baseline | Initial Professional architecture, requirements and roadmap | Specification only | Planned |
