import { db } from '../db.js';
import { json, fail, cookie, cookies, appUrl, clientIp } from '../http.js';
import { sign, verify, randomToken, decrypt } from '../crypto.js';
import { requireAdmin } from '../security.js';
import { SCOPES, API, tokenRequest, saveConnection, accessToken, clearTokenCache, gjson } from '../google.js';

const STATE_COOKIE = 'scv_oauth';
const redirectUri = (request, env) => `${appUrl(request, env)}/api/drive/callback`;

export async function status(request, env) {
  await requireAdmin(request, env);
  const conn = await db.getSetting(env, 'google_connection');
  if (!conn) return json({ connected: false, state: 'disconnected', redirectUri: redirectUri(request, env) });
  const out = { connected: true, state: 'ok', email: conn.email, connectedAt: conn.connected_at, redirectUri: redirectUri(request, env) };
  try {
    await accessToken(env);
    const about = await gjson(env, `${API}/about?fields=storageQuota`);
    out.quota = { limit: Number(about.storageQuota.limit || 0), usage: Number(about.storageQuota.usage || 0) };
  } catch (e) {
    out.state = e.code === 'drive_reauth' ? 'reauth' : 'error';
    out.message = e.status ? e.message : 'Could not reach Google Drive.';
  }
  return json(out);
}

export async function connect(request, env) {
  await requireAdmin(request, env);
  const nonce = randomToken(24);
  const state = await sign(env.SESSION_SECRET, 'oauth', { n: nonce }, 600);
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(request, env), response_type: 'code',
    scope: SCOPES, access_type: 'offline', prompt: 'consent select_account', state,
  });
  // Lax so the cookie survives Google's redirect back; only an admin can obtain it.
  return json({ url }, 200, { 'Set-Cookie': cookie(request, STATE_COOKIE, nonce, 600, 'Lax') });
}

export async function callback(request, env) {
  const q = new URL(request.url).searchParams;
  const back = (result) => new Response(null, { status: 302, headers: {
    Location: `${appUrl(request, env)}/admin.html?drive=${result}#drive`,
    'Set-Cookie': cookie(request, STATE_COOKIE, '', 0, 'Lax'), 'Cache-Control': 'no-store' } });
  const state = await verify(env.SESSION_SECRET, 'oauth', q.get('state'));
  if (!state || cookies(request)[STATE_COOKIE] !== state.n) fail(403, 'Invalid or expired sign-in attempt. Start again from the admin page.');
  if (q.get('error') || !q.get('code')) return back('cancelled');
  const { ok, data } = await tokenRequest(env, { grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(request, env) });
  if (!ok || !data.refresh_token) return back('failed');
  if (!String(data.scope).split(' ').includes('https://www.googleapis.com/auth/drive')) return back('scope');
  // The ID token came straight from Google's token endpoint over TLS.
  const claims = JSON.parse(atob(data.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  if (env.ALLOWED_GOOGLE_EMAIL && claims.email.toLowerCase() !== env.ALLOWED_GOOGLE_EMAIL.toLowerCase()) return back('email');
  const previous = await db.getSetting(env, 'last_google_email');
  // A different account starts with everything private.
  if (previous && previous.email !== claims.email) await db.clearVisibility(env);
  await saveConnection(env, data.refresh_token, claims.email);
  await db.setSetting(env, 'last_google_email', { email: claims.email });
  await db.audit(env, 'drive_connected', { email: claims.email }, clientIp(request));
  return back('connected');
}

export async function disconnect(request, env) {
  await requireAdmin(request, env);
  const conn = await db.getSetting(env, 'google_connection');
  if (conn) {
    try {
      const token = await decrypt(env.TOKEN_ENCRYPTION_KEY, conn.refresh_token);
      await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) });
    } catch (e) { console.error('revoke failed', e.message); }
    await db.deleteSetting(env, 'google_connection');
    await db.audit(env, 'drive_disconnected', { email: conn.email }, clientIp(request));
  }
  clearTokenCache();
  return json({ connected: false });
}
