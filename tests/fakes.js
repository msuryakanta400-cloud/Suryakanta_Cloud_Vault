// TEST DOUBLES ONLY. In-memory stand-ins for Google and Supabase. Never deployed or used by the app.
export const env = {
  SUPABASE_URL: 'https://fake.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
  GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csecret', SESSION_SECRET: 'test-session-secret-0123456789abcdef',
  TOKEN_ENCRYPTION_KEY: 'test-encryption-key-0123456789abcdef', ADMIN_PASSWORD: 'test-password-123',
};
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const F = (id, name, mimeType, size, days, parents = ['ROOT']) =>
  ({ id, name, mimeType, size: size === null ? undefined : String(size), modifiedTime: ago(days), createdTime: ago(days), parents, capabilities: { canDownload: true } });

export function reset() {
  const s = {
    failInserts: false,
    files: [
      F('zip001', 'Project_Archive.zip', 'application/zip', 26214400, 0),
      F('pdf001', 'Study_Notes.pdf', 'application/pdf', 2097152, 1),
      F('img001', 'Holiday_Photo.jpg', 'image/jpeg', 5242880, 3),
      F('vid001', 'Demo_Movie.mp4', 'video/mp4', 471859200, 6),
      F('doc001', 'Document.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1048576, 9),
      F('dir001', 'Source Code', 'application/vnd.google-apps.folder', null, 12),
      F('js0001', 'app.js', 'text/javascript', 4096, 12, ['dir001']),
    ],
    t: { app_settings: [], file_visibility: [], download_records: [], audit_logs: [], admin_sessions: [] },
    hits: {},
  };
  return s;
}
export function install(state) {
  const real = globalThis.fetch;
  const reply = (data, status = 200, headers = {}) => new Response(data === null ? null : JSON.stringify(data), { status, headers });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = init.method || 'GET';
    if (url.host === 'fake.supabase.test') return supabase(url, method, init.body && JSON.parse(init.body));
    if (url.host === 'oauth2.googleapis.com') {
      const form = new URLSearchParams(init.body);
      if (url.pathname === '/revoke') return reply({});
      if (form.get('grant_type') === 'authorization_code') return reply({ refresh_token: 'rt', access_token: 'at', scope: 'openid email https://www.googleapis.com/auth/drive',
        id_token: `x.${Buffer.from('{"email":"owner@example.com"}').toString('base64url')}.y` });
      return reply({ access_token: 'at', expires_in: 3600 });
    }
    if (url.host === 'www.googleapis.com') return google(url, method, init);
    return real(input, init);
  };
  function google(url, method, init) {
    const p = url.pathname;
    if (p === '/batch/drive/v3') {
      const ids = [...init.body.matchAll(/GET \/drive\/v3\/files\/([\w-]+)\?/g)].map((m) => m[1]);
      const parts = ids.map((id) => { const f = state.files.find((x) => x.id === id);
        return `--b\r\nContent-Type: application/http\r\n\r\nHTTP/1.1 ${f ? '200 OK' : '404 Not Found'}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(f || { error: {} })}\r\n`; });
      return new Response(parts.join('') + '--b--', { headers: { 'Content-Type': 'multipart/mixed; boundary=b' } });
    }
    if (p === '/drive/v3/about') return reply({ storageQuota: { limit: '16106127360', usage: '536870912' } });
    if (p === '/upload/drive/v3/files') return reply({}, 200, { Location: 'https://www.googleapis.com/upload/session/abc' });
    if (p === '/drive/v3/files' && method === 'GET') return reply({ files: state.files.filter((f) => !f.trashed) });
    if (p === '/drive/v3/files') { const b = JSON.parse(init.body); const f = F(`new${state.files.length}`, b.name, b.mimeType, null, 0, b.parents); state.files.push(f); return reply(f); }
    const id = p.split('/')[4];
    const file = state.files.find((f) => f.id === id);
    if (!file) return reply({ error: {} }, 404);
    if (method === 'DELETE') { state.files = state.files.filter((f) => f !== file); return reply(null, 204); }
    if (method === 'PATCH') {
      Object.assign(file, JSON.parse(init.body));
      if (url.searchParams.get('addParents')) file.parents = [url.searchParams.get('addParents')];
      return reply(file);
    }
    if (url.searchParams.get('alt') === 'media') return new Response(`bytes of ${file.name}`);
    return reply(file);
  }
  function supabase(url, method, body) {
    const path = url.pathname.replace('/rest/v1/', '');
    const q = url.searchParams;
    if (path === 'rpc/hit_rate_limit') { const n = (state.hits[body.p_key] = (state.hits[body.p_key] || 0) + 1); return reply(n <= body.p_max); }
    if (path === 'rpc/dashboard_stats') return reply({ downloads: state.t.download_records.length, visitors: new Set(state.t.download_records.map((r) => r.email)).size });
    if (path === 'rpc/search_records') {
      const has = (v, n) => !n || v.toLowerCase().includes(n.toLowerCase());
      const rows = state.t.download_records.filter((r) => has(r.full_name, body.p_name) && has(r.email, body.p_email) && has(r.file_name, body.p_file)).reverse();
      return reply(rows.slice(body.p_offset, body.p_offset + body.p_limit).map((r) => ({ ...r, total_count: rows.length })));
    }
    const rows = state.t[path];
    const match = (r) => [...q].every(([k, v]) => !(k in r) || (v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('gt.') ? r[k] > v.slice(3) : true));
    if (method === 'GET') return reply(rows.filter(match).slice(Number(q.get('offset') || 0)));
    if (method === 'DELETE') { state.t[path] = rows.filter((r) => !match(r)); return reply(null, 204); }
    if (path === 'download_records' && state.failInserts) return reply({ message: 'boom' }, 500);
    const conflict = q.get('on_conflict');
    const existing = conflict && rows.find((r) => r[conflict] === body[conflict]);
    if (existing) Object.assign(existing, body);
    else rows.push({ ...(path === 'download_records' || path === 'audit_logs' ? { id: rows.length + 1, created_at: new Date().toISOString() } : {}), ...body });
    return reply(null, 201);
  }
}
