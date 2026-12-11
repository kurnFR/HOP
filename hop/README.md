# Shipping Business Management System

Two independent editions of a shared business specification:

- [Google Edition baseline](docs/editions/GOOGLE_EDITION.md): Google Apps Script + Google Sheets, private shared company dataset, Google-account identity and RBAC.
- [Professional Edition baseline](docs/editions/PROFESSIONAL_EDITION.md): React + FastAPI + PostgreSQL, VPS deployment, identity and RBAC.

**Status:** Planning baseline v0.1.0, not implemented or deployed. No automatic data synchronization between editions.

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
