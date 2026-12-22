/**
 * SBS UI project (Google Edition, PROXY mode).
 * Deploy as Web app: Execute as = User accessing the web app, Who has access = Anyone with a Google account.
 *
 * This project has NO access to company data. It serves the dashboard and forwards each request to the
 * API project together with a Google-signed ID token for the signed-in user. The API verifies the token
 * and applies role-based access control before touching the private company spreadsheet.
 *
 * Script Property required: API_URL = the API project's web app /exec URL.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Shipping Business System')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Browser entry point (google.script.run.apiCall). Runs as the signed-in user. */
function apiCall(action, payloadJson) {
  try {
    var url = String(PropertiesService.getScriptProperties().getProperty('API_URL') || '').trim();
    if (!url) return JSON.stringify({ ok: false, error: 'SETUP: API_URL is not configured in the UI project.' });
    if (!/^https:\/\/script\.google\.com\/macros\/(?:a\/[a-zA-Z0-9.-]+\/)?s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
      return JSON.stringify({ ok: false, error: 'SETUP: API_URL must be an Apps Script Web app /exec URL.' });
    }
    var payload;
    try {
      payload = JSON.parse(payloadJson || '{}');
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error();
    } catch (_) {
      return JSON.stringify({ ok: false, error: 'BAD_REQUEST: Invalid request payload.' });
    }
    var res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify({ idToken: ScriptApp.getIdentityToken(), action: String(action), payload: payload })
    });
    if (res.getResponseCode() !== 200) return JSON.stringify({ ok: false, error: 'API unavailable (HTTP ' + res.getResponseCode() + ')' });
    var result = JSON.parse(res.getContentText());
    if (!result || typeof result.ok !== 'boolean') throw new Error();
    return JSON.stringify(result);
  } catch (err) {
    console.error('Could not complete the API request.');
    return JSON.stringify({ ok: false, error: 'Request failed. Please reload and try again.' });
  }
}

/**
 * Setup helper: run once from the editor. Prints the token audience ("aud") to paste into the
 * API project's ALLOWED_AUDIENCES Script Property. Prints claims only to the execution log.
 */
function setupShowIdentity() {
  var parts = ScriptApp.getIdentityToken().split('.');
  var claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString());
  console.log('aud (paste into API ALLOWED_AUDIENCES): ' + claims.aud);
  console.log('email: ' + claims.email + ' (verified: ' + claims.email_verified + ')');
}
