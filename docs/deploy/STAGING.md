# HOP staging checks • 21 December 2026

**Release decision — hold.** Local tests use synthetic data. Neither edition has been deployed to production.

| Area | Evidence | Remaining checks |
|---|---|---|
| Google Edition | Simulated Apps Script setup, proxy, role scoping, account rejection, grid growth, import handling and owner-only preview. The [private preview](PRIVATE_PREVIEW.md) opened all 12 pages with one owner. Verified entry, editing, pasted CSV, duplicate handling, validation and soft deletion against Sheets and its audit log. The original 259 synthetic transactions were unchanged. | File selection passed locally but timed out in the remote Google browser. Complete [G0](GOOGLE_DEPLOY.md) with live test accounts. Verify the sheet remains private, concurrent edits, daily backup, quotas and restore. |
| Shared rules | Regression checks for target batches and Operations imports. | Business owner to sign off on [pending decisions](../DECISIONS.md) and [role matrix](../shared/RBAC.md). |
| Professional Edition | SQLite and PostgreSQL 16.2 tests. Browser E2E on SQLite. Local Caddy 2.11.1 HTTPS with a local CA and PostgreSQL in production configuration. Verified disabled dev login, API headers, denied anonymous bootstrap, backup restore into a second database, and 503 then 200 on database stop and recovery. | Verify the exact Compose images, a real staging domain and trusted certificate, live OAuth with registered and unregistered accounts, and recovery on the intended host. |
| Identity | Professional tests substitute verified Google claims and simulate provider failure. Google proxy tests simulate token validation. | Test real consent, revocation, expiry and account selection. Review Google token verification before production. Google describes tokeninfo as a development and debugging endpoint in its [ID token guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). |

## Reproduction

- From the repository root run `python tools/build.py --check` and `node --test tests/*.test.js`. Python 3 is needed for the preview generator.
- Install `apps/professional/backend/requirements-dev.txt`. Run `python -m pytest -q apps/professional/backend/tests` twice, first without TEST_DATABASE_URL and then with a new empty PostgreSQL test database. Use a disposable database because tests create and change records.
- Use `bash tools/check_stack.sh` on an isolated Docker host with current Compose V2 supporting `!override`. It tests committed HEAD, creates temporary secrets and volumes, binds HTTPS only to 127.0.0.1 port 18443, and removes the test stack on exit. The local Caddy test is independent of this container check.
- Run `python tools/ui_smoke.py` with Playwright and Chromium. Use `tools/e2e_professional.py` only against a disposable development server with the fixture admin, never a shared environment.
- For each hosted test record commit, environment, UTC timestamp, result and sanitized evidence. Do not record OAuth tokens or customer data. A failed check, missing live identity evidence or an untested restore keeps the release on hold.
