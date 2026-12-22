/**
 * Google ID token verification (PROXY mode).
 * The UI project (executing as the signed-in user) sends ScriptApp.getIdentityToken().
 * We run fast local claim pre-checks first (to save UrlFetchApp quota on expired or wrong-app tokens),
 * then verify the signature with Google's tokeninfo endpoint and re-check issuer, audience, expiry and email_verified.
 * Successful verifications are cached until shortly before token expiry to keep requests fast.
 */
function verifyIdToken_(token) {
  if (!token || typeof token !== 'string' || token.split('.').length !== 3) throw new Error('UNAUTHENTICATED: Missing identity token');
  var cfg = config_();
  if (!cfg.ALLOWED_AUDIENCES.length) throw new Error('SETUP: ALLOWED_AUDIENCES is not configured in the API project');

  var digest = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([cfg.ALLOWED_AUDIENCES, token])));
  var cache = CacheService.getScriptCache(), hit = cache.get('idt:' + digest);
  if (hit) return JSON.parse(hit);

  var now = Math.floor(Date.now() / 1000);
  var pre = decodeJwtPayload_(token);
  if (pre) validateClaims_(pre, cfg.ALLOWED_AUDIENCES, now);

  var res, c;
  try {
    res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  } catch (_) {
    throw new Error('UNAVAILABLE: Google identity verification is temporarily unavailable.');
  }
  var code = res.getResponseCode();
  if (code === 429 || code >= 500) throw new Error('UNAVAILABLE: Google identity verification is temporarily unavailable (HTTP ' + code + '). Try again shortly.');
  if (code !== 200) throw new Error('UNAUTHENTICATED: Identity token rejected by Google');
  try {
    c = JSON.parse(res.getContentText());
    if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error();
  } catch (_) {
    throw new Error('UNAVAILABLE: Invalid response from Google identity verification.');
  }
  now = Math.floor(Date.now() / 1000);
  validateClaims_(c, cfg.ALLOWED_AUDIENCES, now);

  var identity = { email: String(c.email).toLowerCase(), sub: c.sub };
  var ttl = Math.min(600, Number(c.exp) - now - 30);
  if (ttl > 5) cache.put('idt:' + digest, JSON.stringify(identity), ttl);
  return identity;
}

function validateClaims_(c, allowedAudiences, now) {
  if (['accounts.google.com', 'https://accounts.google.com'].indexOf(c.iss) < 0) throw new Error('UNAUTHENTICATED: Invalid token issuer');
  if (allowedAudiences.indexOf(c.aud) < 0) throw new Error('UNAUTHENTICATED: Token was not issued for this application');
  if (!Number.isFinite(Number(c.exp)) || !(Number(c.exp) > now)) throw new Error('UNAUTHENTICATED: Identity token expired. Reload the page.');
  if (String(c.email_verified) !== 'true' || typeof c.email !== 'string' || !c.email.trim()) throw new Error('UNAUTHENTICATED: Google account email is not verified');
}

function decodeJwtPayload_(token) {
  try {
    var part = token.split('.')[1];
    if (!part) return null;
    if (typeof Utilities.base64DecodeWebSafe !== 'function' || typeof Utilities.newBlob !== 'function') return null;
    var raw = Utilities.newBlob(Utilities.base64DecodeWebSafe(part)).getDataAsString();
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}
