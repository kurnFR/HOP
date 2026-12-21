/**
 * Google ID token verification (PROXY mode).
 * The UI project (executing as the signed-in user) sends ScriptApp.getIdentityToken().
 * We verify it with Google's tokeninfo endpoint and check issuer, audience, expiry and email_verified.
 * Successful verifications are cached until shortly before token expiry to keep requests fast.
 */
function verifyIdToken_(token) {
  if (!token || typeof token !== 'string' || token.split('.').length !== 3) throw new Error('UNAUTHENTICATED: Missing identity token');
  var cfg = config_();
  if (!cfg.ALLOWED_AUDIENCES.length) throw new Error('SETUP: ALLOWED_AUDIENCES is not configured in the API project');

  var digest = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([cfg.ALLOWED_AUDIENCES, token])));
  var cache = CacheService.getScriptCache(), hit = cache.get('idt:' + digest);
  if (hit) return JSON.parse(hit);

  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('UNAUTHENTICATED: Identity token rejected by Google');
  var c = JSON.parse(res.getContentText());
  var now = Math.floor(Date.now() / 1000);
  if (['accounts.google.com', 'https://accounts.google.com'].indexOf(c.iss) < 0) throw new Error('UNAUTHENTICATED: Invalid token issuer');
  if (cfg.ALLOWED_AUDIENCES.indexOf(c.aud) < 0) throw new Error('UNAUTHENTICATED: Token was not issued for this application');
  if (!(Number(c.exp) > now)) throw new Error('UNAUTHENTICATED: Identity token expired. Reload the page.');
  if (String(c.email_verified) !== 'true' || !c.email) throw new Error('UNAUTHENTICATED: Google account email is not verified');

  var identity = { email: String(c.email).toLowerCase(), sub: c.sub };
  var ttl = Math.min(600, Number(c.exp) - now - 30);
  if (ttl > 5) cache.put('idt:' + digest, JSON.stringify(identity), ttl);
  return identity;
}
