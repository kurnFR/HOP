# Shipping Business Management System

Two independent editions of a shared business specification:

- [Google Edition baseline](docs/editions/GOOGLE_EDITION.md): Google Apps Script + Google Sheets, private shared company dataset, Google-account identity and RBAC.
- [Professional Edition baseline](docs/editions/PROFESSIONAL_EDITION.md): shared web UI + FastAPI + PostgreSQL, VPS deployment, identity and RBAC.

## What this checkout contains

HOP combines the v0.1.0 specification with the v0.3.1 documentation and time-rule tests.
The changelog and edition guides describe the full project. Their implementation and test history
refer to a separate v0.3.0 codebase. This checkout contains neither application, the original
22 Node tests, the Python backend, nor the tools used by `npm run build` and `npm run demo-data`.

Run `npm test` with Node.js 18 or later. The three supplied tests check monthly and year-to-date
comparisons and growth when the prior value is zero or missing. They run against a small HOP
implementation in `shared/calculations.js` that covers these functions only. No dependencies are required.

When importing v0.3.0, use its complete calculation engine in place of this subset, retain
`tests/ytd_rule.test.js`, and run the combined suite (25 expected tests). Verify the dashboard
defaults and both editions separately before deployment. The two editions use independent datasets.

## Project navigation
- [Business rules](docs/shared/BUSINESS_RULES.md)
- [Data dictionary](docs/shared/DATA_DICTIONARY.md)
- [Roles and permissions](docs/shared/RBAC.md)
- [Dashboard specification](docs/shared/DASHBOARDS.md)
- [Decisions and open questions](docs/DECISIONS.md)
- [Change log](CHANGELOG.md)
- [Contributing and update process](CONTRIBUTING.md)

## Development order
1. Approve shared data dictionary and golden test cases.
2. Google edition: prove external Gmail identity + server-side RBAC + private Sheets access before onboarding users.
3. Implement Google edition CRUD, import, targets and dashboards.
4. Implement Professional edition database, authentication, API and UI.
5. Compare both editions using the same business fixtures.

## Source workbook
`SAMPLE DATABASE.xlsx` is the reference workbook but **is not included** in this repository package because it may contain confidential business data. Keep it in an authorized private location; use anonymized fixtures in Git.
