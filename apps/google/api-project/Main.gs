/**
 * SBS API project - entry points.
 * Deploy as Web app: Execute as = Me (owner), Who has access = Anyone.
 *
 * AUTH_MODE (Script Property):
 *   PROXY     (default) Requests come from the UI project with a Google-signed ID token, verified here.
 *   WORKSPACE Same Google Workspace domain only: this project also serves the UI and trusts
 *             Session.getActiveUser(), which is reliable for same-domain users.
 *
 * Functions ending with "_" are private and cannot be called from the browser.
 */

function doGet(e) {
  if (config_().AUTH_MODE === 'WORKSPACE') return serveUi_();
  return json_({ ok: true, service: 'SBS API', version: SBSCalc.VERSION });
}

/** PROXY mode: called by the UI project via UrlFetchApp. */
function doPost(e) {
  try {
    if (config_().AUTH_MODE !== 'PROXY') throw new Error('FORBIDDEN: API proxy disabled');
    var body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (_) {
      throw new Error('BAD_REQUEST: Invalid JSON request body');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('BAD_REQUEST: Expected a JSON object');
    var identity = verifyIdToken_(body.idToken);
    return json_(handle_(identity.email, body.action, body.payload));
  } catch (err) {
    return json_({ ok: false, error: publicError_(err) });
  }
}

/** WORKSPACE mode: called from the browser via google.script.run. */
function apiCall(action, payloadJson) {
  try {
    if (config_().AUTH_MODE !== 'WORKSPACE') throw new Error('FORBIDDEN: Direct calls are disabled in PROXY mode');
    var email = Session.getActiveUser().getEmail();
    if (!email) throw new Error('FORBIDDEN: Could not determine your Google account. Use an account in the company Workspace domain.');
    return JSON.stringify(handle_(email, action, parsePayload_(payloadJson)));
  } catch (err) {
    return JSON.stringify({ ok: false, error: publicError_(err) });
  }
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ---------------- private ---------------- */

function handle_(email, action, payload) {
  var store = createSheetsStore_();
  var key = String(email || '').trim().toLowerCase();
  var user = store.getUsers().filter(function (u) { return String(u.email).toLowerCase() === key; })[0];
  if (!user) throw new Error('FORBIDDEN: ' + key + ' is not registered. Ask an administrator to add you.');
  if (!user.active) throw new Error('FORBIDDEN: Your account is inactive.');
  var data = SBSCore.create(store).dispatch(user, action, payload || {});
  return { ok: true, data: data };
}

function serveUi_() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Shipping Business System')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function parsePayload_(json) {
  var data;
  try { data = JSON.parse(json || '{}'); }
  catch (_) { throw new Error('BAD_REQUEST: Invalid JSON payload'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('BAD_REQUEST: Expected an object payload');
  return data;
}

function publicError_(err) {
  var msg = String(err && err.message || err);
  if (/^(FORBIDDEN|VALIDATION|CONFLICT|NOT_FOUND|BAD_REQUEST|BUSY|SETUP|UNAUTHENTICATED|UNAVAILABLE):/.test(msg)) return msg;
  console.error(err && err.stack || msg);
  return 'INTERNAL: Unexpected server error. The administrator can check Executions in the Apps Script dashboard.';
}

function config_() {
  var p = PropertiesService.getScriptProperties();
  return {
    AUTH_MODE: p.getProperty('AUTH_MODE') || 'PROXY',
    ALLOWED_AUDIENCES: String(p.getProperty('ALLOWED_AUDIENCES') || '').split(',').map(function (s) { return s.trim(); }).filter(String)
  };
}
