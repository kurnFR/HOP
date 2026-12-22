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

function retentionDays_() {
  var raw = PropertiesService.getScriptProperties().getProperty('BACKUP_RETENTION_DAYS');
  if (raw === null || raw === '') return 30;
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return null;
  return Number(raw);
}

/** Create a private copy before considering any older, app-owned copies for trash. */
function backupDatabase(event) {
  assertOwner_(event);
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('DB_SPREADSHEET_ID');
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('SETUP: Check DB_SPREADSHEET_ID and run setup() first.');
  var days = retentionDays_();
  if (days === null) throw new Error('SETUP: BACKUP_RETENTION_DAYS must be a non-negative integer.');
  var source = SpreadsheetApp.openById(id);
  var name = source.getName() + ' backup ' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');
  var copy = Drive.Files.copy({name: name, parents: ['root'], appProperties: {hopBackupOf: id}}, id, {fields: 'id'});
  if (!copy || !copy.id || copy.id === id) throw new Error('UNAVAILABLE: Backup creation failed.');
  var count = 0;
  if (days > 0) {
    var cutoff = Date.now() - days * 86400000;
    var token, expired = [];
    // Collect IDs before changing the list. A file name alone is never proof of ownership.
    do {
      var page = Drive.Files.list({
        q: "trashed = false and 'me' in owners and appProperties has { key='hopBackupOf' and value='" + id + "' }",
        fields: 'nextPageToken,files(id,appProperties,createdTime,ownedByMe,mimeType,trashed)',
        pageToken: token, pageSize: 100
      });
      (page.files || []).forEach(function (f) {
        if (f.id && f.id !== id && f.id !== copy.id && f.ownedByMe && !f.trashed &&
            f.mimeType === 'application/vnd.google-apps.spreadsheet' &&
            f.appProperties && f.appProperties.hopBackupOf === id &&
            Date.parse(f.createdTime) < cutoff) expired.push(f.id);
      });
      token = page.nextPageToken;
    } while (token);
    expired.forEach(function (fileId) {
      Drive.Files.update({trashed: true}, fileId, null, {fields: 'id'});
      count++;
    });
  }
  console.log('Backup created, expired copies moved to trash: ' + count);
  return {ok: true, pruned: count};
}

/** Installs a daily 02:00 backup trigger. */
function installDailyBackup() {
  assertOwner_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupDatabase') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDatabase').timeBased().everyDays(1).atHour(2).create();
}

/** Read-only checks shared by the API project and the private preview. */
function checkDatabase_(ownerEmail) {
  var id = PropertiesService.getScriptProperties().getProperty('DB_SPREADSHEET_ID');
  var names = Object.keys(SHEETS_), issues = [], found = 0, admin = false;
  if (!id) issues.push('DB_SPREADSHEET_ID is missing.');
  else {
    try {
      var ss = SpreadsheetApp.openById(id);
      names.forEach(function (name) {
        var sheet = ss.getSheetByName(name);
        if (!sheet) { issues.push('Missing sheet tab: ' + name); return; }
        found++;
        if (sheet.getMaxColumns() < SHEETS_[name].length) {
          issues.push('Sheet tab too narrow: ' + name);
          return;
        }
        var headers = sheet.getRange(1, 1, 1, SHEETS_[name].length).getValues()[0];
        if (SHEETS_[name].some(function (key, i) { return headers[i] !== key; })) {
          issues.push('Unexpected column headers: ' + name);
          return;
        }
        if (name === 'Users') {
          admin = createSheetsStore_().getUsers().some(function (u) {
            return String(u.email).toLowerCase() === ownerEmail && u.role === 'ADMIN' && !!u.active;
          });
          if (!admin) issues.push('Owner account is not an active ADMIN.');
        }
      });
    } catch (_) {
      issues.push('Cannot read the configured spreadsheet. Check access and availability.');
    }
  }
  return {ok: !issues.length, dbConfigured: !!id, tabsFound: found, tabsExpected: names.length,
    ownerAdminActive: admin, issues: issues};
}

/** Owner-only diagnostic check for the Google Edition deployment. */
function healthCheck() {
  assertOwner_();
  var cfg = config_(), result = checkDatabase_(Session.getEffectiveUser().getEmail().toLowerCase());
  result.authMode = cfg.AUTH_MODE;
  result.audiencesConfigured = cfg.ALLOWED_AUDIENCES.length;
  if (cfg.AUTH_MODE === 'PROXY' && !result.audiencesConfigured) result.issues.push('ALLOWED_AUDIENCES is empty (required in PROXY mode).');
  if (['PROXY', 'WORKSPACE'].indexOf(cfg.AUTH_MODE) < 0) result.issues.push('Invalid AUTH_MODE.');
  result.retentionDays = retentionDays_();
  if (result.retentionDays === null) result.issues.push('Invalid BACKUP_RETENTION_DAYS.');
  result.dailyBackupTrigger = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'backupDatabase' && t.getEventType() === ScriptApp.EventType.CLOCK;
  });
  result.ok = !result.issues.length;
  console.log('Health check: ' + JSON.stringify(result));
  return result;
}

/** Only an installed backup trigger can run without an active user. */
function assertOwner_(event) {
  var active = Session.getActiveUser().getEmail(), effective = Session.getEffectiveUser().getEmail();
  if (!active && effective && event && event.triggerUid && ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'backupDatabase' && t.getEventType() === ScriptApp.EventType.CLOCK &&
      String(t.getUniqueId()) === String(event.triggerUid);
  })) return;
  if (!active || active.toLowerCase() !== effective.toLowerCase()) throw new Error('FORBIDDEN: Only the script owner can run setup functions.');
}
