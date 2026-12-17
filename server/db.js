// Minimal Supabase PostgREST client. Runs only on the server with the service-role/secret key.
import { fail } from './http.js';

async function rest(env, path, { method = 'GET', body, prefer } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // legacy JWT keys
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error('Supabase error', res.status, text.slice(0, 300));
    fail(502, 'Database request failed.', 'db_error');
  }
  return text ? JSON.parse(text) : null;
}
const eq = (v) => `eq.${encodeURIComponent(v)}`;

export const db = {
  rpc: (env, name, args) => rest(env, `rpc/${name}`, { method: 'POST', body: args }),

  async getSetting(env, key) {
    const rows = await rest(env, `app_settings?key=${eq(key)}&select=value`);
    return rows[0]?.value ?? null;
  },
  setSetting: (env, key, value) => rest(env, 'app_settings?on_conflict=key', {
    method: 'POST', prefer: 'resolution=merge-duplicates',
    body: { key, value, updated_at: new Date().toISOString() } }),
  deleteSetting: (env, key) => rest(env, `app_settings?key=${eq(key)}`, { method: 'DELETE' }),

  async publicIds(env) {
    const ids = [];
    for (let offset = 0; ; offset += 1000) {
      const rows = await rest(env, `file_visibility?visibility=eq.public&select=file_id&order=file_id&limit=1000&offset=${offset}`);
      ids.push(...rows.map((r) => r.file_id));
      if (rows.length < 1000) return ids;
    }
  },
  async isPublic(env, fileId) {
    const rows = await rest(env, `file_visibility?file_id=${eq(fileId)}&visibility=eq.public&select=file_id`);
    return rows.length === 1;
  },
  setVisibility: (env, fileId, visibility) => rest(env, 'file_visibility?on_conflict=file_id', {
    method: 'POST', prefer: 'resolution=merge-duplicates',
    body: { file_id: fileId, visibility, updated_at: new Date().toISOString() } }),
  removeVisibility: (env, fileId) => rest(env, `file_visibility?file_id=${eq(fileId)}`, { method: 'DELETE' }),
  clearVisibility: (env) => rest(env, 'file_visibility?file_id=not.is.null', { method: 'DELETE' }),

  insertDownload: (env, row) => rest(env, 'download_records', { method: 'POST', prefer: 'return=representation', body: row }),
  async record(env, id) { return (await rest(env, `download_records?id=eq.${id}`))[0] || null; },

  createSession: (env, row) => rest(env, 'admin_sessions', { method: 'POST', body: row }),
  async session(env, idHash) {
    const rows = await rest(env, `admin_sessions?id_hash=${eq(idHash)}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`);
    return rows[0] || null;
  },
  deleteSession: (env, idHash) => rest(env, `admin_sessions?id_hash=${eq(idHash)}`, { method: 'DELETE' }),

  auditList: (env, limit) => rest(env, `audit_logs?select=*&order=created_at.desc&limit=${limit}`),
  /** Audit logging must never break the action it describes. */
  async audit(env, action, detail, ip) {
    try { await rest(env, 'audit_logs', { method: 'POST', body: { action, detail, ip } }); }
    catch (e) { console.error('audit failed', e.message); }
  },
};
