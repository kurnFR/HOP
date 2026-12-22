# Shipping Business System v0.3.1

Animated, responsive business dashboards and transaction management for a shipping **trader**: sales fee achievement, ownership and customer performance, shipment operations and finance. The system comes in two editions that share one UI and one set of business rules.

| | **Google Edition** | **Professional Edition** |
|---|---|---|
| Hosting | Free, Google Apps Script | VPS + domain (Docker, Caddy HTTPS) |
| Database | Private Google Spreadsheet | PostgreSQL |
| Sign-in | Each user's own Google account | Google sign-in |
| Import | CSV | CSV and Excel (.xlsx) |
| Deploy guide | [docs/deploy/GOOGLE_DEPLOY.md](docs/deploy/GOOGLE_DEPLOY.md) | [docs/deploy/PROFESSIONAL_DEPLOY.md](docs/deploy/PROFESSIONAL_DEPLOY.md) |

## Google Team and private testing

For a new client with staff, download the [clean Team ZIP](docs/deploy/team/HOP-Google-Edition-v0.3.1-Clean.zip)
and follow the [Team installation guide](docs/deploy/team/HOP-Google-Setup-Guide.pdf).
To rebuild, run `python3 tools/google_team.py`. The ZIP in `build/google-team/` contains both
Apps Script projects, the bilingual guide, staff instructions and two CSV templates.
Keep the Owner project, pairing key, database and backups private. Only distribute the Dashboard
link to registered staff. The Owner endpoint accepts signed requests from the Dashboard.
The two projects require different deployment settings. Follow the guide before enabling access.

For an existing [owner-only preview](docs/deploy/PRIVATE_PREVIEW.md), generate a replacement
`Code.gs` with `python3 tools/owner_preview.py > HOP-Google-Preview.txt`. Keep the same project,
spreadsheet properties and **Only myself** access. Save and test the development URL before
editing the existing private deployment to use a new version. Do not run setup again.

Both builds support **Transactions → Add transaction** and **Import Data → Preview & validate**.
Start with the [blank CSV](apps/google/team/transactions-template.csv) or review
[three fictional shipments](apps/google/team/transactions-examples.csv).
The Team dashboard generates examples for the current role. By default, uploads skip existing
transaction numbers within each year. Only the Team owner can replace matching records.
Sales must use their assigned PIC. Operations must leave fees blank and ask Sales or the
owner to complete DONE shipments. Management is read-only.

![Executive dashboard](docs/screenshots/executive.png)

## Highlights
- 7 animated dashboards (Executive, **Time Analysis**, Sales, Ownership, Customer, Operations, Financial) plus Transactions, Targets, Import, Data Quality and Admin.
- **Time intelligence everywhere:** MTD, QTD, YTD, rolling 12M; vs previous period or vs last year; ▲/▼ growth on every KPI.
- **Auto-play TV mode:** rotates dashboards, time views, months and sales focus every N seconds (default 10).

## Try it privately

Use the [one-account Google preview](docs/deploy/PRIVATE_PREVIEW.md) to run HOP with a new test spreadsheet. The [staging checklist](docs/deploy/STAGING.md) tracks what must be verified before team use.

Run `python tools/build.py --check` and `python tools/client_trial.py` to package the [independent client trial](docs/deploy/PRIVATE_PREVIEW.md#give-a-client-an-independent-trial).

## Try it in 10 seconds
Open `apps/web-ui/index.html` in a browser. Demo mode loads **synthetic** data in memory. Use the role switcher in the sidebar to see Admin / Management / Sales / Operations views. Press ▶ in the header to start auto-play, or open `index.html?autoplay=10`.

## Reporting periods

Dashboards default to YTD through the current month compared with the same months last year. MTD covers the selected calendar month. A zero or missing comparison base displays “no base”. Ratios use percentage-point changes.

## Business rules
| View | Realization | Achievement |
|---|---|---|
| Sales PIC | Σ FEE (DONE) | ÷ monthly sales target |
| Ownership company | Σ TOTAL BUSINESS (DONE) | ÷ ownership target (Not Set until entered) |
| Customer company | Σ TOTAL BUSINESS (DONE) | ÷ customer target (Not Set until entered) |

Invoice equivalents = Σ NUMBER OF SHIPMENT (0.5 + 0.5 = 1). Full rules: [docs/shared/BUSINESS_RULES.md](docs/shared/BUSINESS_RULES.md) · Decisions awaiting confirmation: [docs/DECISIONS.md](docs/DECISIONS.md)

## Repository map
```text
shared/                 Single source of truth (JS): calculations, RBAC, server core + golden fixtures
apps/web-ui/            Shared animated UI (vanilla JS, SVG charts) – used by both editions
apps/google/            Apps Script projects (api-project, ui-project); HTML/Shared.gs generated
apps/professional/      FastAPI backend, SQL migrations, Docker/Caddy deployment
tests/                  Node tests: shared engine + Google API in a simulated Apps Script runtime
tools/                  build.py (sync generated files), UI smoke test, E2E, demo CSV generator
docs/                   Living specs per edition, shared rules, deployment guides, decisions
```

## Develop
```bash
python tools/build.py                       # after editing shared/ or apps/web-ui/
node --test tests/*.test.js                 # shared engine + Google Edition (simulated)
python -m pip install -r apps/professional/backend/requirements-dev.txt
python -m pytest -q apps/professional/backend/tests
python tools/ui_smoke.py                    # headless browser render of every page (needs Playwright + Chromium)
```
Workflow and documentation rules: [CONTRIBUTING.md](CONTRIBUTING.md) · History: [CHANGELOG.md](CHANGELOG.md)

> Never commit real company workbooks or exports. `.gitignore` blocks `*.xlsx`, `*.csv` (except synthetic fixtures), `.env` and databases.
