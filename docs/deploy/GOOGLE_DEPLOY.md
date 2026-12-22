# Deploying the Google Edition (free, no VPS)

For an owner-only trial, start with the [private preview](PRIVATE_PREVIEW.md). The following steps are for multi-account testing in separate staging projects. Use synthetic data only.

Two Apps Script projects (Apps Script applies "Execute as" per project):

| Project | Folder | Execute as | Access | Purpose |
|---|---|---|---|---|
| **SBS API** | `apps/google/api-project` | Me (owner) | Anyone | Only code that can open the private company spreadsheet. Verifies Google ID tokens, applies RBAC. |
| **SBS UI** | `apps/google/ui-project` | User accessing the web app | Anyone with a Google account | Serves the dashboard. Each call is forwarded with the signed-in user's Google-signed ID token. No data access. |

Users open the **UI** URL and sign in with their own Gmail/Workspace account. Only accounts registered by an Admin (Administration page) can see data. The spreadsheet is **never shared** with users.

## 0. Build
```bash
python tools/build.py          # copies shared code + UI into both Apps Script folders
```

## 1. API project
1. Go to <https://script.google.com> → **New project** → name it `SBS API`.
2. Project Settings → enable **Show "appsscript.json" manifest file**.
3. Create files matching `apps/google/api-project/` and paste each one: `appsscript.json`, `Shared.gs`, `Store.gs`, `Auth.gs`, `Main.gs`, `Setup.gs` (HTML files are only needed for WORKSPACE mode).
   *Faster alternative:* install [clasp](https://github.com/google/clasp), `clasp create --type standalone --rootDir apps/google/api-project`, then `clasp push`.
4. Select `setup` in the Run menu → **Run** → authorize. The log prints the URL of the new private spreadsheet. You are registered as **ADMIN**.
5. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone** → Deploy. Copy the `/exec` URL.
6. Run `healthCheck` after connecting the UI. Check the owner ADMIN, expected tab headers and configured audience. The backup trigger is optional. A clock trigger flag indicates that a trigger exists. Check the Triggers page for its schedule.

### Optional backups for the multi-user API

- Use the updated API manifest including the [advanced Drive service](https://developers.google.com/apps-script/guides/services/advanced) v3 and the `drive.file` scope. Standard Google Cloud projects also require the Drive API to be enabled. The deploying owner must review and authorize the added permission. The service needs access to the source spreadsheet created by this project.
- In a separate staging project, use a synthetic sheet. Run `backupDatabase` as the owner and verify the copy in My Drive. Check sharing and test recovery separately before scheduling. Run `installDailyBackup` only when ready to schedule a daily copy around 02:00 Jakarta time.
- `BACKUP_RETENTION_DAYS` defaults to 30. Use 0 to disable pruning. Invalid settings stop the job. After a successful copy, only older owner-held spreadsheets with the matching private backup tag for this database are moved to trash. Untagged legacy copies remain untouched. Review those separately.
- The one-account trial has its own read-only health check. It does not request Drive backup access or install triggers.

## 2. UI project
1. New project `SBS UI`; add all files from `apps/google/ui-project/` (`appsscript.json`, `Main.gs`, `Index.html`, `Styles.html`, `Js*.html`).
2. Project Settings → **Script Properties** → add `API_URL` = the canonical API URL `https://script.google.com/macros/s/DEPLOYMENT_ID/exec` without query parameters.
3. Run `setupShowIdentity` once → authorize → copy the **aud** value from the log.
4. **Deploy → New deployment → Web app**: Execute as **User accessing the web app**, Who has access **Anyone with Google account**. Copy this URL. This is the app link you share with users.

## 3. Connect them
In the **API** project → Project Settings → Script Properties → add `ALLOWED_AUDIENCES` = the **aud** from step 2.3.

## 4. First use
Open the UI URL → you see all pages as Admin → **Administration → Add user** for each colleague (email, role, Sales PIC for sales). → **Import Data**: in Excel, *File › Save As › CSV UTF-8* for the data sheet, then import (preview → commit). → **Target Management**: enter sales targets or import `TYPE,ENTITY,YEAR,MONTH,TARGET` CSV.

To try it with fictional data first, import `shared/fixtures/demo_transactions_2026.csv` and `demo_targets_2026.csv`.

## G0 acceptance test (run once after deployment — not automatable here)
- [ ] Two **unrelated Gmail accounts** registered with different roles each see only their permitted pages and rows.
- [ ] An unregistered Gmail account sees "not registered" and no data.
- [ ] Opening the **API** `/exec` URL in a browser shows only a JSON status (no UI, no data).
- [ ] Neither user can open the company spreadsheet URL.
- [ ] Edits from two browsers on the same row produce a "changed by …" conflict message.

## Notes and limits
- Local token checks can reject claims early. Only a verified Google result or its unexpired cache entry permits access. Treat `UNAVAILABLE` as a temporary provider failure. Google [recommends a verified library for production](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Keep this tokeninfo-based proxy in staging.
- Users see Google's **"unverified app"** screen the first time (UI asks for email + external request scopes). Review the app owner and scopes before authorizing. Stop if your organization blocks access. Publishing/verifying the OAuth app removes this; unverified apps have a user cap.
- Each request makes one extra hop (UI → API) and the first token check calls Google (cached ~10 min). Expect ~1–3 s per action.
- Apps Script quotas apply (execution time, UrlFetch calls per day). Suitable for small teams and a few thousand rows. Move to the Professional Edition when this becomes limiting.
- **WORKSPACE mode** (everyone in one Google Workspace domain): deploy only the API project with access *Anyone within <domain>*, add the HTML files, and run `setAuthModeWorkspace`. Identity then comes from `Session.getActiveUser()`.
- After any change: `python tools/build.py`, update the files (or `clasp push`), then **Deploy → Manage deployments → Edit → New version** so the URL stays the same.
