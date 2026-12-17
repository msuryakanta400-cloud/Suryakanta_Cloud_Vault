import { db } from '../db.js';
import { json, body, fail, cookie, cookies, clientIp } from '../http.js';
import { sha256, b64url, randomToken, timingSafeEqual } from '../crypto.js';
import { SESSION_COOKIE, limitIp, rateLimit, getSession, requireAdmin, checkOrigin } from '../security.js';

const SESSION_SECONDS = 2 * 60 * 60;

export async function login(request, env) {
  checkOrigin(request, env);
  await limitIp(env, request, 'login', 5, 15 * 60);
  await rateLimit(env, 'login:all', 100, 60 * 60);
  const { password } = await body(request);
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10) fail(500, 'ADMIN_PASSWORD secret is missing or shorter than 10 characters.');
  const ok = typeof password === 'string' && password.length <= 200 &&
    timingSafeEqual(await sha256(password), await sha256(env.ADMIN_PASSWORD));
  if (!ok) {
    await db.audit(env, 'login_failed', {}, clientIp(request));
    fail(401, 'Incorrect password.');
  }
  const id = randomToken(), csrf = randomToken(24);
  await db.createSession(env, { id_hash: b64url(await sha256(id)), csrf_token: csrf,
    expires_at: new Date(Date.now() + SESSION_SECONDS * 1000).toISOString() });
  await db.audit(env, 'login', {}, clientIp(request));
  return json({ admin: true, csrf }, 200, { 'Set-Cookie': cookie(request, SESSION_COOKIE, id, SESSION_SECONDS) });
}
export async function session(request, env) {
  const s = await getSession(request, env);
  return json(s ? { admin: true, csrf: s.csrf_token, expiresAt: s.expires_at } : { admin: false });
}
export async function logout(request, env) {
  await requireAdmin(request, env);
  await db.deleteSession(env, b64url(await sha256(cookies(request)[SESSION_COOKIE])));
  return json({ admin: false }, 200, { 'Set-Cookie': cookie(request, SESSION_COOKIE, '', 0) });
}
