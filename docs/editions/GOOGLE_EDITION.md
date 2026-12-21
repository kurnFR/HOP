# Google Edition | Living baseline

> **Version:** 0.3.1 · **Updated:** 2026-12-21 · **Status:** Owner-only preview verified on Google with synthetic data. **Multi-account G0 pending**
>
> **Maintenance rule:** update this file, the shared docs and `CHANGELOG.md` with every feature, fix, configuration or decision change. Mark items *Planned*, *Implemented*, *Tested (automated)* or *Verified live*. Never mark something verified without evidence.

## 1. Objective
A free, no-VPS company web app. Users sign in with their **own Google accounts** and work on **one shared, private company dataset** with role-based access. Independent from the Professional Edition (no data sync in MVP).

## 2. Architecture
```text
Browser (user's Google account)
   │  google.script.run.apiCall(action, payload)
   ▼
SBS UI project  ── executes as the user ── gets ScriptApp.getIdentityToken()
   │  UrlFetch POST {idToken, action, payload}
   ▼
SBS API project ── executes as owner ── verifies token (issuer, audience, expiry, verified email)
   │  shared server core: RBAC, validation, versions, audit
   ▼
Private Google Spreadsheet: Transactions · Targets · Users · AuditLog   (never shared with users)
```
Alternative **WORKSPACE mode**: one project for same-domain users using `Session.getActiveUser()`.

## 3. Files
| Path | Role |
|---|---|
| `apps/google/api-project/Main.gs` | `doPost` (proxy API), `doGet` (status or UI in WORKSPACE mode), `apiCall` (WORKSPACE only) |
| `apps/google/api-project/Auth.gs` | Google ID token verification with caching |
| `apps/google/api-project/Store.gs` | Google Sheets storage: typed reads, formula-injection guard, locking |
| `apps/google/api-project/Setup.gs` | Owner-only `setup`, backups, auth-mode switches |
| `apps/google/api-project/Shared.gs` | **Generated** from `shared/*.js` (calculations, RBAC, server core) |
| `apps/google/ui-project/Main.gs` | Serves UI; forwards calls with ID token; `setupShowIdentity` |
| `apps/google/*/Index.html, Styles.html, Js*.html` | **Generated** from `apps/web-ui` by `tools/build.py` |

## 4. Status by milestone
| Milestone | Scope | Status |
|---|---|---|
| G0 Identity & security | Two-project proxy, ID token verification, allowlist, private sheet | **Implemented; tested (simulated)**. Live check pending, see `docs/deploy/GOOGLE_DEPLOY.md` |
| G1 Data foundation | Tabs, typed storage, locks, versions, audit, plain-text formats | Implemented; tested (simulated) |
| G2 Transactions & import | CRUD, scoped reads, CSV upload or paste with preview, reconciliation flags | Verified with pasted CSV in the private trial. File picker tested locally |
| G3 Targets | Monthly targets for 3 types, grid entry, CSV import, Not Set | Implemented; tested |
| G4 Dashboards | 6 dashboards, drill-downs, animations, responsive | Implemented; UI smoke-tested in headless Chromium (demo mode) |
| G5 Release | Backups (daily copy), deployment guide | Implemented; **live quota/performance test pending** |

## 5. Known limitations
- Excel files must be saved as CSV before import (the Professional Edition reads `.xlsx` directly).
- First-time users see Google's "unverified app" consent screen until the OAuth app is verified.
- Each request costs one extra hop (≈1–3 s). Apps Script quotas apply.
- Whole-table reads per request; fine for thousands of rows, not hundreds of thousands.

## 6. Change history
| Date | Version | Type | Change | Verification | Status |
|---|---|---|---|---|---|
| 2026-12-11 | 0.1.0 | baseline | Initial specification | Spec only | Planned |
| 2026-12-11 | 0.2.0 | feature | Full implementation: two-project proxy auth, Sheets store, shared core, 11-page animated UI, import, targets, admin, backups | 7 simulated-runtime tests + 13 shared engine tests pass; headless UI smoke test without JS errors | Implemented, live G0 pending |
| 2026-12-11 | 0.2.0 | decision | Covered-realization rule; no computed business for CANCEL | Golden fixtures | Awaiting business confirmation |
| 2026-12-11 | 0.3.0 | feature | Time intelligence (presets, MoM/YoY/QoQ, growth chips, Time Analysis page) and auto-play TV mode; served by the same shared UI. No server change: calculations run in the browser from scoped rows | 22 Node tests (incl. simulated Apps Script) + headless UI smoke incl. auto-play | Implemented, live G0 still pending |
| 2026-12-11 | 0.3.1 | decision | Confirmed D8 MTD = as-of month, D9 YTD = JAN→as-of vs same months last year, D10 "no base", D11 default YTD vs LY. No code change | New `tests/ytd_rule.test.js` (3 tests) pass against the v0.3.0 time functions | Confirmed |
| 2026-12-21 | 0.3.1 | integration | Restored API and UI projects and regenerated the shared scripts | 25 Node tests passed, including seven simulated Google tests | Live G0 pending |
| 2026-12-21 | 0.3.1 | staging | Private single-account preview, sheet capacity checks, locked imports, batch validation and audience cache refresh | Simulated Sheets and proxy tests, preview browser check | Live G0 pending |
