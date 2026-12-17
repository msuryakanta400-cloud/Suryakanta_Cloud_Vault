import { db } from './db.js';
import { fail } from './http.js';
import { encrypt, decrypt } from './crypto.js';

export const SCOPES = 'openid email https://www.googleapis.com/auth/drive';
export const API = 'https://www.googleapis.com/drive/v3';
export const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
export const FIELDS = 'id,name,mimeType,size,modifiedTime,createdTime,parents,fileExtension,trashed,capabilities(canDownload)';
export const FOLDER = 'application/vnd.google-apps.folder';

let cache = null; // { key, token, expires }
export const clearTokenCache = () => { cache = null; };

export async function tokenRequest(env, params) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}
export async function accessToken(env, force = false) {
  const conn = await db.getSetting(env, 'google_connection');
  if (!conn) { cache = null; fail(409, 'Google Drive is not connected.', 'drive_disconnected'); }
  if (!force && cache && cache.key === conn.refresh_token && cache.expires > Date.now()) return cache.token;
  const refresh = await decrypt(env.TOKEN_ENCRYPTION_KEY, conn.refresh_token);
  const { ok, data } = await tokenRequest(env, { grant_type: 'refresh_token', refresh_token: refresh });
  if (!ok) {
    cache = null;
    if (data.error === 'invalid_grant') fail(409, 'Google access expired or was revoked. Reconnect Google Drive.', 'drive_reauth');
    fail(502, 'Could not refresh Google access.', 'google_error');
  }
  cache = { key: conn.refresh_token, token: data.access_token, expires: Date.now() + (data.expires_in - 90) * 1000 };
  return cache.token;
}
export async function saveConnection(env, refreshToken, email) {
  await db.setSetting(env, 'google_connection', {
    email, refresh_token: await encrypt(env.TOKEN_ENCRYPTION_KEY, refreshToken), connected_at: new Date().toISOString() });
  cache = null;
}

/** Authenticated fetch to Google. Retries once with a fresh token on 401. */
export async function gfetch(env, url, init = {}) {
  const send = async (force) => fetch(url, { ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${await accessToken(env, force)}` } });
  let res = await send(false);
  if (res.status === 401) res = await send(true);
  return res;
}
export async function googleError(res) {
  const data = await res.json().catch(() => ({}));
  const reason = data.error?.errors?.[0]?.reason || '';
  console.error('Google API error', res.status, reason, data.error?.message);
  if (res.status === 404) fail(404, 'File not found in Google Drive.', 'not_found');
  if (reason === 'storageQuotaExceeded') fail(507, 'Google Drive storage is full.');
  if (reason === 'exportSizeLimitExceeded') fail(413, 'This Google document is too large to export (10 MB limit).');
  if (res.status === 429 || /rateLimit/i.test(reason)) fail(429, 'Google Drive is busy. Try again shortly.');
  if (res.status === 403) fail(403, 'Google Drive does not allow this action on that file.');
  fail(502, 'Google Drive request failed.', 'google_error');
}
export async function gjson(env, url, init) {
  const res = await gfetch(env, url, init);
  if (!res.ok) await googleError(res);
  return res.status === 204 ? null : res.json();
}
export const getFile = (env, id) => gjson(env, `${API}/files/${id}?fields=${FIELDS}&supportsAllDrives=true`);

/** Live metadata for many files, 100 per subrequest, via Drive's batch endpoint. */
export async function getFiles(env, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const boundary = 'scv_batch';
    const payload = ids.slice(i, i + 100).map((id) =>
      `--${boundary}\r\nContent-Type: application/http\r\n\r\nGET /drive/v3/files/${id}?fields=${encodeURIComponent(FIELDS)}&supportsAllDrives=true\r\n\r\n`
    ).join('') + `--${boundary}--`;
    const res = await gfetch(env, 'https://www.googleapis.com/batch/drive/v3', {
      method: 'POST', headers: { 'Content-Type': `multipart/mixed; boundary=${boundary}` }, body: payload });
    if (!res.ok) await googleError(res);
    const responseBoundary = /boundary=([^;]+)/.exec(res.headers.get('Content-Type') || '')?.[1];
    if (!responseBoundary) fail(502, 'Unexpected response from Google Drive.');
    for (const part of (await res.text()).split(`--${responseBoundary}`)) {
      if (!/HTTP\/[\d.]+ 200/.test(part)) continue; // deleted or inaccessible files are skipped
      const start = part.indexOf('{'), end = part.lastIndexOf('}');
      if (start >= 0) out.push(JSON.parse(part.slice(start, end + 1)));
    }
  }
  return out;
}

export const EXPORTS = {
  'application/vnd.google-apps.document': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  'application/vnd.google-apps.spreadsheet': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  'application/vnd.google-apps.presentation': ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'],
  'application/vnd.google-apps.drawing': ['image/png', 'png'],
  'application/vnd.google-apps.script': ['application/vnd.google-apps.script+json', 'json'],
};
export const canDownload = (f) => f.mimeType !== FOLDER && f.capabilities?.canDownload !== false &&
  (!f.mimeType.startsWith('application/vnd.google-apps.') || Boolean(EXPORTS[f.mimeType]));
