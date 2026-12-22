/*
 HOP | Private Google Apps Script preview. Synthetic data only.
 1. Create a new standalone project at https://script.google.com/home. Keep it private.
 2. Replace all of Code.gs with this entire file, then save.
 3. Select startHop and click Run. Review the permissions and authorize with your Google account.
 4. Deploy > New deployment > Web app. Execute as Me, access Only myself. Open /exec with the same account.
 Do not share this project or the test spreadsheet. No production deployment is required.
*/

function startHop() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Setup is already running.');
  try {
    var email = ownerEmail_();
    var props = PropertiesService.getScriptProperties();
    if (!props.getProperty('HOP_PREVIEW_OWNER')) {
      if (props.getProperty('DB_SPREADSHEET_ID')) throw new Error('Use a new, empty project.');
      props.setProperty('HOP_PREVIEW_OWNER', email);
    }
    createTestSheet_();
    var book = db_();
    var seed = SBSDemo.build(new Date().getFullYear(), 12);
    [['Transactions', seed.rows], ['Targets', seed.targets]].forEach(function (pair) {
      var sheet = book.getSheetByName(pair[0]), cols = SHEETS_[pair[0]];
      if (sheet.getLastRow() > 1 || props.getProperty('HOP_SEEDED')) return;
      var values = pair[1].map(function (row) {
        return cols.map(function (col) { return cellValue_(col, row[col]); });
      });
      sheet.getRange(2, 1, values.length, cols.length).setValues(values);
    });
    SpreadsheetApp.flush();
    props.setProperty('HOP_SEEDED', 'yes');
    console.log('Ready. For a first deployment, select Web app, execute as Me, access Only myself.');
  } finally {
    lock.releaseLock();
  }
}

function ownerEmail_() {
  var active = Session.getActiveUser().getEmail().toLowerCase();
  var effective = Session.getEffectiveUser().getEmail().toLowerCase();
  var owner = PropertiesService.getScriptProperties().getProperty('HOP_PREVIEW_OWNER');
  if (!active || active !== effective || (owner && active !== owner)) throw new Error('FORBIDDEN: Owner only.');
  return active;
}

function requirePreview_() {
  var email = ownerEmail_();
  if (!PropertiesService.getScriptProperties().getProperty('HOP_SEEDED')) throw new Error('SETUP: Run startHop first.');
  return email;
}

function healthCheck() {
  var result = checkDatabase_(requirePreview_());
  result.authMode = 'PRIVATE';
  console.log('Private health check: ' + JSON.stringify(result));
  return result;
}

function doGet() {
  requirePreview_();
  return HtmlService.createHtmlOutput(previewHtml_()).setTitle('HOP | Private preview')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function apiCall(action, payloadJson) {
  try {
    return JSON.stringify(handle_(requirePreview_(), action, parsePayload_(payloadJson)));
  } catch (err) {
    return JSON.stringify({ok:false, error:publicError_(err)});
  }
}
