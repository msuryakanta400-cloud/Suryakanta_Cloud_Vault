import { db } from './db.js';
import { fail, cookies, clientIp, appUrl } from './http.js';
import { sha256, b64url } from './crypto.js';

export const SESSION_COOKIE = 'scv_session';

export async function rateLimit(env, bucket, max, windowSeconds) {
  const allowed = await db.rpc(env, 'hit_rate_limit', { p_key: bucket, p_max: max, p_window_seconds: windowSeconds });
  if (allowed !== true) fail(429, 'Too many attempts. Please wait a while and try again.', 'rate_limited');
}
export const limitIp = (env, request, name, max, seconds) => rateLimit(env, `${name}:${clientIp(request)}`, max, seconds);

export async function getSession(request, env) {
  const id = cookies(request)[SESSION_COOKIE];
  if (!id) return null;
  return db.session(env, b64url(await sha256(id)));
}
/** Reject cross-site state changes. */
export function checkOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== appUrl(request, env) && origin !== new URL(request.url).origin) fail(403, 'Cross-site request blocked.');
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') fail(403, 'Cross-site request blocked.');
}
export async function requireAdmin(request, env) {
  const session = await getSession(request, env);
  if (!session) fail(401, 'Administrator sign-in required.', 'auth_required');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    checkOrigin(request, env);
    if (request.headers.get('X-CSRF-Token') !== session.csrf_token) fail(403, 'Security token expired. Reload the page.', 'csrf');
  }
  return session;
}
