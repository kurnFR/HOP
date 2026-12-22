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

/** Copies the database spreadsheet into a dated backup file in the owner's Drive and prunes expired backups. Schedule with a daily trigger. */
function backupDatabase() {
  assertOwner_(true);
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('DB_SPREADSHEET_ID');
  if (!id) throw new Error('SETUP: DB_SPREADSHEET_ID is not configured. Run setup() first.');
  var ss = SpreadsheetApp.openById(id);
  var prefix = ss.getName() + ' backup ';
  var backup = ss.copy(prefix + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm'));
  var retentionDays = Number(props.getProperty('BACKUP_RETENTION_DAYS') || 30);
  var pruned = 0;
  if (isFinite(retentionDays) && retentionDays > 0 && typeof DriveApp !== 'undefined') {
    var cutoff = Date.now() - retentionDays * 86400 * 1000;
    var files = DriveApp.searchFiles("title contains '" + prefix.replace(/'/g, "\\'") + "' and trashed = false");
    while (files.hasNext()) {
      var f = files.next();
      if (f.getId() === backup.getId()) continue;
      if (f.getDateCreated().getTime() < cutoff) {
        f.setTrashed(true);
        pruned++;
      }
    }
  }
  console.log('Backup created: ' + backup.getName() + ' (pruned ' + pruned + ' expired backup(s))');
  return backup;
}

/** Installs a daily 02:00 backup trigger. */
function installDailyBackup() {
  assertOwner_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupDatabase') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDatabase').timeBased().everyDays(1).atHour(2).create();
}

/** Owner-only diagnostic check for the Google Edition deployment. */
function healthCheck() {
  assertOwner_();
  var props = PropertiesService.getScriptProperties();
  var cfg = config_();
  var issues = [];
  var dbId = props.getProperty('DB_SPREADSHEET_ID');
  var ownerEmail = Session.getEffectiveUser().getEmail().toLowerCase();
  var sheetNames = [];
  var adminOk = false;

  if (!dbId) {
    issues.push('DB_SPREADSHEET_ID is missing. Run setup().');
  } else {
    var ss = SpreadsheetApp.openById(dbId);
    sheetNames = Object.keys(SHEETS_).filter(function (name) { return !!ss.getSheetByName(name); });
    Object.keys(SHEETS_).forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (!sh) issues.push('Missing sheet tab: ' + name);
      else if (sh.getMaxColumns() < SHEETS_[name].length) issues.push('Sheet tab too narrow: ' + name);
    });
    var store = createSheetsStore_();
    adminOk = store.getUsers().some(function (u) {
      return String(u.email).toLowerCase() === ownerEmail && u.role === 'ADMIN' && !!u.active;
    });
    if (!adminOk) issues.push('Owner account is not an active ADMIN: ' + ownerEmail);
  }

  if (cfg.AUTH_MODE === 'PROXY' && !cfg.ALLOWED_AUDIENCES.length) {
    issues.push('ALLOWED_AUDIENCES is empty (required in PROXY mode).');
  }

  var hasBackupTrigger = false;
  if (typeof ScriptApp !== 'undefined' && typeof ScriptApp.getProjectTriggers === 'function') {
    hasBackupTrigger = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'backupDatabase'; });
  }

  var result = {
    ok: issues.length === 0,
    authMode: cfg.AUTH_MODE,
    dbConfigured: !!dbId,
    tabsFound: sheetNames.length,
    tabsExpected: Object.keys(SHEETS_).length,
    audiencesConfigured: cfg.ALLOWED_AUDIENCES.length,
    ownerAdminActive: adminOk,
    dailyBackupTrigger: hasBackupTrigger,
    retentionDays: Number(props.getProperty('BACKUP_RETENTION_DAYS') || 30),
    issues: issues
  };
  console.log('Health check: ' + JSON.stringify(result));
  return result;
}

/** Owner-only guard. Triggers run with no active user, so allowTrigger lets scheduled jobs pass. */
function assertOwner_(allowTrigger) {
  var active = Session.getActiveUser().getEmail(), effective = Session.getEffectiveUser().getEmail();
  if (allowTrigger && !active) return;
  if (!active || active.toLowerCase() !== effective.toLowerCase()) throw new Error('FORBIDDEN: Only the script owner can run setup functions.');
}
