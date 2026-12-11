# Google Edition | Living baseline v0.1.0

**Status:** Planned, not implemented. **Last baseline:** 2026-12-11. Refer to `../shared/` for canonical calculations, mapping, RBAC and dashboards. Update this document and root CHANGELOG on every feature, fix or design change.

## Objective
No-VPS company web app: authorized users sign in with their own Google accounts and access the **same private company spreadsheet**. This edition has its own dataset, separate from the Professional edition.

## Stack
- Google Apps Script HTML Service, HTML/CSS/JavaScript UI, Apps Script backend.
- Google Sheets tabs: `Transactions`, `Sales`, `Ownership`, `Customers`, `Targets`, `Users`, `Roles`, `Permissions`, `AuditLogs`, `ImportHistory`, `Settings`.
- Google Drive for controlled imports/backups; Script Properties for configuration.
- Apps Script LockService, batched reads/writes, stable UUIDs, optimistic row versions, caching of safe dashboard summaries.

## Identity and security blocker
Google Apps Script execution identity is deployment-dependent. External Gmail addresses are not always available through `Session.getActiveUser().getEmail()`. First prove a verified identity method with two unrelated Google accounts, private Sheets access, server-side allowlist/RBAC, denial of unregistered accounts and no direct spreadsheet sharing. If infeasible, revise the architecture before building business functions.

## Application modules
- Transactions: CRUD, status, split invoice equivalents, filters, source traceability and audit.
- Import: XLSX/CSV validation and preview, duplicate controls, source reconciliation, approved commit, import history.
- Targets: manual entry and import for Sales, Ownership and Customer; latter two initially empty.
- Six dashboards as specified in `../shared/DASHBOARDS.md`.
- Master data, user/role administration, authorized export, backups and audit.

## Proposed first files
```text
apps/google/
  appsscript.json
  Code.gs
  Auth.gs
  Permissions.gs
  Database.gs
  Transactions.gs
  Targets.gs
  Calculations.gs
  Import.gs
  Dashboard.gs
  Audit.gs
  Index.html
  styles.html
  scripts.html
```
These are planned source files; the repository currently contains documentation and directory placeholders only.

## Milestones and acceptance
- **G0 Security feasibility:** verify external Gmail sign-in, identity, allowlist, RBAC, private sheet and denial paths. **Blocker.**
- **G1 Data:** create schema, stable IDs, audit, concurrency locks; test duplicates and simultaneous edits.
- **G2 Transactions:** CRUD, scoped reads, import preview/commit; reconcile original Excel and split counts.
- **G3 Targets:** manual/import monthly targets for all types, missing-target display, >100% cases.
- **G4 Dashboards:** six responsive views, role-filtered drilldowns, shared golden fixtures.
- **G5 Release:** backup/restore, quotas/load checks, security tests, deployment/rollback guide.

## Risks
Identity/deployment mismatch, Google quotas, concurrent writes, data quality and formula gaps, ambiguous invoice grouping. References: https://developers.google.com/apps-script/guides/web and https://developers.google.com/apps-script/reference/base/session

## Edition change history
| Date | Version | Type | Change | Verification | Status |
|---|---|---|---|---|---|
| 2026-12-11 | 0.1.0 | Baseline | Initial Google architecture, requirements and roadmap | Specification only | Planned |
