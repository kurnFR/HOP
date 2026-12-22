# Try HOP privately with one Google account

Use an empty, standalone project for this test. The preview creates a new spreadsheet named **HOP - PRIVATE TEST DATA**. It uses fictional transactions for the current and prior years. It requires no VPS, OneDrive, OAuth client ID or existing spreadsheet.

## First run

1. Open [Apps Script](https://script.google.com/home) on a desktop with your Google account. Choose **New project** and name it **HOP Private Test**. Keep the project unshared.
2. Open the supplied HOP-Google-Preview.txt in a text editor. Copy the entire file. In Apps Script select **Code.gs**, replace its contents and save. There is no second HTML file.
3. Choose **startHop** in the function dropdown and click **Run**. Review the Google account and permissions. Only authorize your own project if you understand its access. If your organization blocks access, stop and contact the Workspace administrator.
4. The execution log should show a private spreadsheet URL followed by a Ready message. Keep that spreadsheet private. Running startHop again keeps existing sample rows.
5. For a new project choose **Deploy → New deployment → Web app**. Set **Execute as** to **Me** and **Who has access** to **Only myself**. Verify both settings before deploying. Bookmark the private `/exec` URL. To update it later use **Manage deployments → Edit → New version** and check access again.
6. Look for the **HOP · TEST DATA** label. Verify that Executive shows YTD against last year. Open Time Analysis and switch to MTD. Change a test record and refresh to check persistence.

If the account cannot be identified, use a browser profile signed into only the project owner account. Open the test URL again from the editor. Keep actual customer records and company spreadsheets out of this test. To remove the preview, trash its test project and test spreadsheet in your own Google Drive.

The owner preview checks the signed-in and effective account on every call. Additional accounts in Administration do not grant access to this preview. For a team trial use the [two-project staging guide](GOOGLE_DEPLOY.md) with separate test identities and a fresh spreadsheet.

## Check an existing trial

Select `healthCheck` in the editor and click Run. Inspect the execution log for `PRIVATE`, four recognized tabs, valid headers and an active admin. This function only reads the configured test spreadsheet. Updating a working trial does not require another `startHop` run. Keep the web app set to **Only myself**.

## Give a client an independent trial

Run `python tools/build.py --check` and `python tools/client_trial.py` at the repository root. The local ZIP contains the generated Code.gs, [setup instructions](CLIENT_TRIAL.txt), a CSV template and two synthetic rows. Give the client the ZIP after reviewing it. Keep your own spreadsheet, project and dashboard link private. The client runs setup in a fresh project under their account.

Use **Import Data → Paste CSV** if file selection is unavailable. Include the header, review proposed changes, and commit only the intended rows. Changing the year or duplicate policy requires another preview.

## Regenerate from source

Run from the repository root with Python 3.12.

```bash
python tools/build.py --check
python tools/owner_preview.py > HOP-Google-Preview.txt
```

The generator combines the current UI, shared logic, storage and synthetic data in a single Apps Script file. The generated output is disposable. Do not commit it.
