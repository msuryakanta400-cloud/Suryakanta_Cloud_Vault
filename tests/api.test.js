import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle, routes } from '../server/router.js';
import { env, reset, install } from './fakes.js';
import { csvCell } from '../server/routes/records.js';
import { clearTokenCache } from '../server/google.js';

const state = reset();
install(state);
console.error = () => {};
beforeEach(() => { Object.assign(state, reset()); clearTokenCache(); });
const SITE = 'https://vault.test';
async function call(method, path, { body, cookie, csrf, headers = {} } = {}) {
  const res = await handle(new Request(`${SITE}/api/${path}`, { method, body: body && JSON.stringify(body),
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...headers } }), env);
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
async function admin() {
  const r = await call('POST', 'auth/login', { body: { password: env.ADMIN_PASSWORD } });
  assert.equal(r.status, 200);
  const auth = { cookie: r.headers.get('Set-Cookie').split(';')[0], csrf: r.data.csrf };
  const c = await call('POST', 'drive/connect', auth);
  const stateParam = new URL(c.data.url).searchParams.get('state');
  const cb = await call('GET', `drive/callback?code=x&state=${stateParam}`, { cookie: c.headers.get('Set-Cookie').split(';')[0] });
  assert.match(cb.headers.get('Location'), /drive=connected/);
  return auth;
}
const publish = (auth, id) => call('POST', 'files/visibility', { ...auth, body: { id, visibility: 'public' } });
const visitor = { fullName: 'Test Visitor', email: 'visitor@example.com' };

test('every admin route rejects anonymous callers', async () => {
  const open = ['auth/login', 'auth/session', 'drive/callback', 'public/files', 'files/preview', 'downloads/request', 'downloads/file'];
  for (const key of Object.keys(routes)) {
    const [method, path] = key.split(' ');
    if (open.includes(path)) continue;
    const r = await call(method, path, method === 'POST' ? { body: {} } : {});
    assert.equal(r.status, 401, key);
  }
  assert.equal((await call('GET', 'records/1')).status, 401);
});
test('wrong password fails and attempts are rate limited', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'auth/login', { body: { password: 'nope' } })).status, 401);
  assert.equal((await call('POST', 'auth/login', { body: { password: env.ADMIN_PASSWORD } })).status, 429);
});
test('session cookie is HttpOnly, Secure, SameSite=Strict; CSRF is required; logout revokes', async () => {
  const r = await call('POST', 'auth/login', { body: { password: env.ADMIN_PASSWORD } });
  assert.match(r.headers.get('Set-Cookie'), /HttpOnly; SameSite=Strict; Max-Age=7200; Secure/);
  const auth = { cookie: r.headers.get('Set-Cookie').split(';')[0], csrf: r.data.csrf };
  assert.equal((await call('POST', 'drive/connect', { cookie: auth.cookie })).status, 403);
  assert.equal((await call('POST', 'drive/connect', { ...auth, headers: { Origin: 'https://evil.test' } })).status, 403);
  assert.equal((await call('POST', 'auth/logout', auth)).status, 200);
  assert.equal((await call('GET', 'files?folder=all', auth)).status, 401);
});
test('refresh token is stored encrypted', async () => {
  await admin();
  const saved = state.t.app_settings.find((r) => r.key === 'google_connection').value;
  assert.notEqual(saved.refresh_token, 'rt');
  assert.equal(saved.email, 'owner@example.com');
});
test('OAuth callback without the matching state cookie is rejected', async () => {
  assert.equal((await call('GET', 'drive/callback?code=x&state=forged')).status, 403);
});
test('files are private by default and only published ones are listed', async () => {
  const auth = await admin();
  assert.equal((await call('GET', 'public/files')).data.files.length, 0);
  await publish(auth, 'pdf001'); await publish(auth, 'js0001');
  const files = (await call('GET', 'public/files')).data.files;
  assert.deepEqual(files.map((f) => f.id).sort(), ['js0001', 'pdf001']);
  assert.equal(files.find((f) => f.id === 'js0001').parent, null, 'private parent ID not leaked');
  const all = (await call('GET', 'files?folder=all', auth)).data.files;
  assert.equal(all.find((f) => f.id === 'zip001').visibility, 'private');
});
test('private files cannot be downloaded or previewed by ID', async () => {
  await admin();
  assert.equal((await call('POST', 'downloads/request', { body: { fileId: 'zip001', ...visitor } })).status, 404);
  assert.equal((await call('GET', 'files/preview?id=pdf001')).status, 404);
  assert.equal((await call('GET', 'files/download?id=pdf001')).status, 401);
});
test('download: record saved, link works, and stops when unpublished', async () => {
  const auth = await admin();
  await publish(auth, 'zip001');
  const r = await call('POST', 'downloads/request', { body: { fileId: 'zip001', ...visitor } });
  assert.equal(r.status, 200);
  const rec = state.t.download_records[0];
  assert.equal(rec.file_name, 'Project_Archive.zip');
  assert.match(rec.download_date, /^\d{4}-\d\d-\d\d$/); assert.match(rec.download_time, /^\d\d:\d\d:\d\d$/);
  const file = await call('GET', r.data.url.replace('/api/', ''));
  assert.equal(file.data, 'bytes of Project_Archive.zip');
  assert.match(file.headers.get('Content-Disposition'), /^attachment; filename="Project_Archive.zip"/);
  await call('POST', 'files/visibility', { ...auth, body: { id: 'zip001', visibility: 'private' } });
  assert.equal((await call('GET', r.data.url.replace('/api/', ''))).status, 404);
  assert.equal((await call('GET', 'downloads/file?token=abc.def')).status, 403);
});
test('no download link when the record cannot be saved, or input is invalid', async () => {
  const auth = await admin();
  await publish(auth, 'zip001');
  assert.equal((await call('POST', 'downloads/request', { body: { fileId: 'zip001', fullName: 'A B', email: 'bad' } })).status, 400);
  state.failInserts = true;
  const r = await call('POST', 'downloads/request', { body: { fileId: 'zip001', ...visitor } });
  assert.equal(r.status, 502); assert.equal(r.data.url, undefined);
});
test('folder, rename, move, delete and upload session', async () => {
  const auth = await admin();
  const made = await call('POST', 'files/folder', { ...auth, body: { name: 'New', parent: 'root' } });
  assert.equal(made.data.file.isFolder, true);
  assert.equal((await call('POST', 'files/rename', { ...auth, body: { id: 'pdf001', name: 'Renamed.pdf' } })).data.file.name, 'Renamed.pdf');
  assert.equal((await call('POST', 'files/move', { ...auth, body: { id: 'pdf001', target: 'dir001' } })).data.file.parent, 'dir001');
  await publish(auth, 'pdf001');
  assert.equal((await call('POST', 'files/delete', { ...auth, body: { id: 'pdf001' } })).status, 200);
  assert.equal(state.files.find((f) => f.id === 'pdf001').trashed, true);
  assert.equal(state.t.file_visibility.length, 0);
  const up = await call('POST', 'files/upload-session', { ...auth, body: { name: 'a.bin', size: 10, parent: 'root' } });
  assert.match(up.data.uploadUrl, /^https:\/\/www\.googleapis\.com/);
});
test('disconnected Drive gives a clear error', async () => {
  const auth = await admin();
  await call('POST', 'drive/disconnect', auth);
  const r = await call('GET', 'files?folder=all', auth);
  assert.equal(r.status, 409); assert.equal(r.data.code, 'drive_disconnected');
});
test('records, export and overview', async () => {
  const auth = await admin();
  await publish(auth, 'zip001');
  await call('POST', 'downloads/request', { body: { fileId: 'zip001', fullName: '=cmd()', email: 'x@example.com' } });
  assert.equal((await call('GET', 'records', auth)).data.total, 1);
  assert.match((await call('GET', 'records/export', auth)).data, /"'=cmd\(\)"/);
  assert.equal((await call('GET', 'admin/overview', auth)).data.totalDownloads, 1);
  assert.equal(csvCell('a"b'), '"a""b"');
});
