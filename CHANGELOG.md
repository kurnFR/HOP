# Changelog
All notable changes to both editions and the shared business rules.

## Unreleased

### Fixed
- Transaction form: suggestions from existing values, Enter moves to the next field, "Save & add another", and Edit/Delete buttons in the table.
- Import page: "Download current data", a list of changed fields per row, and identical rows are no longer rewritten.
- Money values such as `750.000` were read as 750.
- "Update existing" and partial API updates erased or replaced fields that were not supplied.
- Exported CSV columns were not all recognised on re-import.
- Semicolon-separated CSV files were not read.
- Operations could import a new DONE row without a fee (Professional Edition).
- The Team ZIP was out of date.

## Google hardening (2026-12-22)

- Added early claim rejection, transient error handling and request validation in the Google API and UI proxy. Added owner diagnostics in the multi-user and private builds.
- The API project uses a database-specific backup tag, owner checks and a 30-day default retention window. The single-owner trial retains its existing permissions.
- Professional sign-in rate limiting removes stale entries and serializes concurrent updates. CSV exports protect leading control characters and preserve blank cells.

## Private trial and transaction import (2026-12-21)

- Kept Google navigation inside the Apps Script frame and corrected first deployment instructions. Added a client trial ZIP builder using only generated code, instructions and synthetic CSVs.
- Both editions support pasted CSV and discard the preview when the user changes the import year or duplicate policy. The file input now covers its drop zone.
- Both calculation engines reject fractional periods and malformed numeric import values. A blank year still uses the default. Shared examples cover these cases.

## Staging validation (2026-12-21)

- Added a single-account Google preview with synthetic data. Added sheet grid expansion and invalidation of cached identity checks when allowed audiences change.
- Both editions validate target batches before accepting edits. A blank amount explicitly clears a target. Missing amounts, invalid values and duplicate keys are rejected. Operations imports preserve fields restricted by the edit policy.
- The Professional API uses the current month in Jakarta by default and reports database outages. Added isolation checks, backup verification and a Compose test.
- See [staging evidence and release checks](docs/deploy/STAGING.md).

## HOP integration of 0.3.1 (2026-12-21)

- Restored the complete 0.3.0 project and replaced the temporary time helpers with the full calculation engine. Retained the 0.3.1 decisions and tests. Both engines now report 0.3.1.
- Fixed PostgreSQL startup. The migration history query previously opened a transaction that rolled back all schema changes on disconnect. Each migration now commits its SQL and history entry together.
- Verified 25 Node tests including simulated Apps Script, and 21 Python tests on each of SQLite and PostgreSQL 16.2. A new regression test checks migration persistence, repeat execution and rollback.
- Chromium checks passed for 12 desktop and four mobile pages, dashboard rotation and the Professional workflow with local sign-in and synthetic CSVs. Live Google identity, Apps Script deployment and Docker/Caddy deployment remain unverified.

## [0.3.1] - 2026-12-11
### Confirmed (business decisions, no calculation change)
- **D8 MTD** = the as-of month (PERIODE is monthly, so MTD = this month).
- **D9 YTD** = JAN of this year → as-of month (default: today's month); compared with the **same months of last year** (as of DEC 2026: JAN–DEC 2026 vs JAN–DEC 2025).
- **D10** Growth from a zero/missing base shows "no base"; ratios compare in percentage points.
- **D11** Default view: YTD vs last year, as of the current month.

### Added
- `tests/ytd_rule.test.js`: locks D8, D9 and D10 so a future change cannot silently alter them.

### Documentation
- `docs/DECISIONS.md`: D8–D11 moved to *Accepted*; QTD "previous period" listed as the remaining open time question.
- `docs/shared/BUSINESS_RULES.md`: rules 20–23 and 27 marked confirmed; YTD rule (21) written out explicitly.
- Edition docs and `package.json` bumped to 0.3.1.

### Verification
- All three new tests passed against the full calculation engine during HOP integration.

## [0.3.0] - 2026-12-11
### Added
- **Time intelligence on every dashboard.** Period presets: MTD (as-of month), QTD, YTD, Rolling 3M/6M/12M, Full year, Custom. Compare: *previous period* (last month / last quarter / prior 12M), *same period last year*, or none. Windows may cross years.
- **Growth chips on every KPI** (▲/▼ % or percentage points for ratios; colour-aware for "lower is better" metrics such as stay and demurrage).
- **Time Analysis dashboard**: comparison cards (MTD vs last month, MTD vs same month LY, QTD vs last quarter, YTD vs LY, R12M vs prior), a time-intelligence matrix (9 metrics × MTD/QTD/YTD/R12M × Δ previous/Δ last year), this-year-vs-last-year chart with YoY growth line, cumulative YTD race, month-over-month and year-over-year growth (diverging bars), rolling 12-month trend, seasonality index, and top gainers/decliners by Sales PIC, Customer, Ownership or Route.
- **Auto-play / TV mode**: rotates dashboards, time views (MTD → QTD → YTD → R12M), months ("time travel") and sales focus; seconds per step adjustable (default 10 s, 3–600 s), progress bar, "now playing" pill, full screen, Esc to pause, `?autoplay=10` URL option, settings remembered.
- Last-year overlays on the Executive, Sales, Ownership and Customer monthly charts; growth columns in the Sales, Ownership and Customer tables.
- `GET /api/v1/dashboard/time` (Professional) with fee masking for Operations.
- Two-year synthetic demo data (2025 + 2026) with seasonality and per-salesperson growth/decline.

### Changed
- Global "From/To + Month/YTD/Year" replaced by Period preset + As-of month + Compare. The Sales page's own Monthly/Period/YTD switch was removed (the global preset covers it).
- `performance`/`performanceTotal` accept cross-year windows (backward compatible).

### Verification
- `node --test`: 22 passed (2 new time-intelligence golden tests). `pytest`: 20 passed (Python mirror + `/dashboard/time`).
- Headless Chromium: all 12 pages render without JS errors (desktop + mobile); KPI growth chips present; auto-play rotated Executive → Time Analysis → Sales at 3 s and Esc paused it.
- Professional E2E: server YTD-vs-LY growth on demo data equals the browser engine (business +19.46 %, fee +28.25 %).

## [0.2.0] - 2026-12-11
### Added
- **Shared UI** (`apps/web-ui`): 11 pages (Executive, Sales, Ownership, Customer, Operations, Financial, Transactions, Targets, Import, Data Quality, Administration). Animated SVG charts with no dependencies, "Business Pulse" rhythm visuals, dark/light themes, responsive down to 320 px, reduced-motion support.
- **Shared engine** (`shared/`): calculations, import mapping for the workbook layout (renamed I/J/P/Q, duplicate FREIGHT, blank columns, summary rows), RBAC policies and storage-agnostic server core.
- **Google Edition**: two-project Apps Script architecture with Google ID-token verification, Google Sheets store with formula-injection guard, locking, versions, audit, owner-only setup and daily backup.
- **Professional Edition**: FastAPI API, SQLite/PostgreSQL layer with SQL migrations, Google sign-in, signed sessions, CSRF, strict CSP, CSV/XLSX import, CSV export, dashboard summary API, Docker/Compose/Caddy, backup script.
- Golden fixtures with hand-calculated expectations; CI on SQLite and PostgreSQL.
- Synthetic demo CSVs (`shared/fixtures/demo_*_2026.csv`).

### Changed
- Professional frontend: shared vanilla UI instead of React; SQL migrations instead of SQLAlchemy/Alembic (see `docs/editions/PROFESSIONAL_EDITION.md` §3).

### Decisions requiring confirmation
- Covered-realization achievement rule; no computed TOTAL BUSINESS for CANCEL rows; performance classification vs "AVERAGE" values (`docs/DECISIONS.md`).

### Fixed (found during build)
- Achievement inflated when only some entities had targets (now covered realization).
- TOTAL BUSINESS was being computed for cancelled rows (caught by the JS↔Python parity test).

### Verification
- `node --test`: 20 passed (shared engine + Google API in a simulated Apps Script runtime).
- `pytest`: 18 passed (golden parity + API end-to-end, SQLite).
- Headless Chromium: every page renders without JS errors (desktop + mobile). Professional E2E: sign-in → import → targets → dashboards → create transaction, under strict CSP.
- **Not yet verified:** live Google deployment (G0 checklist), PostgreSQL/Docker stack, real Google sign-in.

## [0.1.0] - 2026-12-11
### Added (specification only)
- Two-edition baseline, shared business rules, RBAC proposal, dashboard specification, GitHub templates.
