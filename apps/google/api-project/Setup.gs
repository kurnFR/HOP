/**
 * One-time setup and maintenance. Run these from the Apps Script editor (Run menu) as the owner.
 * Each function refuses to run unless the active user is the script owner (protects WORKSPACE mode).
 */

/** Creates (or repairs) the private company database and registers you as the first ADMIN. */
function setup() {
  assertOwner_();
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('DB_SPREADSHEET_ID'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('SBS Company Database (private - do not share)');
    props.setProperty('DB_SPREADSHEET_ID', ss.getId());
  }
  Object.keys(SHEETS_).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name), cols = SHEETS_[name];
    var width = sh.getMaxColumns();
    if (width < cols.length) sh.insertColumnsAfter(width, cols.length - width);
    if (sh.getMaxRows() < 2) sh.insertRowsAfter(1, 1);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#0f1733').setFontColor('#e8edff');
    sh.setFrozenRows(1);
    // Text columns as plain text so "001" keeps its leading zeros and nothing is auto-converted.
    cols.forEach(function (c, i) {
      if (NUMERIC_COLS_.indexOf(c) < 0 && BOOL_COLS_.indexOf(c) < 0) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  });
  var def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  if (!props.getProperty('AUTH_MODE')) props.setProperty('AUTH_MODE', 'PROXY');

  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var store = createSheetsStore_();
  if (!store.getUsers().some(function (u) { return String(u.email).toLowerCase() === me; })) {
    store.putUser({ email: me, name: 'Owner', role: 'ADMIN', sales_pic: '', active: true, updated_at: new Date().toISOString(), updated_by: 'setup' });
  }
  console.log('Database ready: ' + ss.getUrl());
  console.log('AUTH_MODE=' + props.getProperty('AUTH_MODE') + '. In PROXY mode add Script Property ALLOWED_AUDIENCES = the aud printed by setupShowIdentity() in the UI project (docs/deploy/GOOGLE_DEPLOY.md).');
}

/** Switch between PROXY (any Google account) and WORKSPACE (same domain, single project). */
function setAuthModeWorkspace() { assertOwner_(); PropertiesService.getScriptProperties().setProperty('AUTH_MODE', 'WORKSPACE'); }
function setAuthModeProxy() { assertOwner_(); PropertiesService.getScriptProperties().setProperty('AUTH_MODE', 'PROXY'); }

/** Copies the database spreadsheet into a dated backup file in the owner's Drive. Schedule with a daily trigger. */
function backupDatabase() {
  assertOwner_(true);
  var id = PropertiesService.getScriptProperties().getProperty('DB_SPREADSHEET_ID');
  var ss = SpreadsheetApp.openById(id);
  ss.copy(ss.getName() + ' backup ' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm'));
}

/** Installs a daily 02:00 backup trigger. */
function installDailyBackup() {
  assertOwner_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupDatabase') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDatabase').timeBased().everyDays(1).atHour(2).create();
}

/** Owner-only guard. Triggers run with no active user, so allowTrigger lets scheduled jobs pass. */
function assertOwner_(allowTrigger) {
  var active = Session.getActiveUser().getEmail(), effective = Session.getEffectiveUser().getEmail();
  if (allowTrigger && !active) return;
  if (!active || active.toLowerCase() !== effective.toLowerCase()) throw new Error('FORBIDDEN: Only the script owner can run setup functions.');
}
