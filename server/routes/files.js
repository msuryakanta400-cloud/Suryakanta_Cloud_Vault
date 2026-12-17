import { db } from '../db.js';
import { json, body, fail, str, driveId, clientIp, appUrl } from '../http.js';
import { requireAdmin, getSession, limitIp } from '../security.js';
import { API, UPLOAD_API, FIELDS, FOLDER, gjson, gfetch, googleError, getFile, getFiles, canDownload } from '../google.js';
import { serveFile, previewKind } from '../content.js';

export function shape(f, isPublic) {
  return {
    id: f.id, name: f.name, mimeType: f.mimeType, isFolder: f.mimeType === FOLDER,
    size: f.size === undefined ? null : Number(f.size), modifiedTime: f.modifiedTime, createdTime: f.createdTime,
    parent: f.parents?.[0] || null, visibility: isPublic ? 'public' : 'private',
    downloadable: canDownload(f), preview: previewKind(f),
  };
}
const audit = (env, request, action, detail) => db.audit(env, action, detail, clientIp(request));

/** Admin listing. folder=<id>|root lists one folder; folder=all walks the whole Drive page by page. */
export async function list(request, env) {
  await requireAdmin(request, env);
  const q = new URL(request.url).searchParams;
  const folder = q.get('folder') || 'root';
  if (folder !== 'all' && folder !== 'root') driveId(folder, 'Folder ID');
  const params = new URLSearchParams({
    q: folder === 'all' ? 'trashed = false' : `'${folder}' in parents and trashed = false`,
    fields: `nextPageToken,files(${FIELDS})`, pageSize: '1000',
    supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
  });
  if (q.get('pageToken')) params.set('pageToken', q.get('pageToken').slice(0, 2000));
  const [data, ids] = await Promise.all([gjson(env, `${API}/files?${params}`), db.publicIds(env)]);
  const pub = new Set(ids);
  return json({ files: data.files.map((f) => shape(f, pub.has(f.id))), nextPageToken: data.nextPageToken || null });
}

/** Public listing: only rows marked public, with live metadata from Drive. */
export async function publicList(request, env) {
  await limitIp(env, request, 'list', 120, 60);
  const ids = await db.publicIds(env);
  const [files, preview] = await Promise.all([
    ids.length ? getFiles(env, ids) : [], db.getSetting(env, 'public_preview'),
  ]);
  const live = files.filter((f) => !f.trashed);
  const folders = new Set(live.filter((f) => f.mimeType === FOLDER).map((f) => f.id));
  return json({
    publicPreview: Boolean(preview?.enabled),
    files: live.map((f) => {
      const s = shape(f, true);
      if (!folders.has(s.parent)) s.parent = null; // never reveal private folder IDs
      if (!preview?.enabled) s.preview = null;
      return s;
    }),
  });
}

export async function createFolder(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const parent = data.parent && data.parent !== 'root' ? driveId(data.parent, 'Folder ID') : 'root';
  const file = await gjson(env, `${API}/files?fields=${FIELDS}&supportsAllDrives=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: str(data.name, 'Folder name'), mimeType: FOLDER, parents: [parent] }) });
  await audit(env, request, 'folder_created', { id: file.id, name: file.name });
  return json({ file: shape(file, false) });
}

export async function rename(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const id = driveId(data.id), name = str(data.name, 'Name');
  const file = await gjson(env, `${API}/files/${id}?fields=${FIELDS}&supportsAllDrives=true`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  await audit(env, request, 'renamed', { id, name });
  return json({ file: shape(file, await db.isPublic(env, id)) });
}

export async function move(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const id = driveId(data.id);
  const target = data.target === 'root' ? 'root' : driveId(data.target, 'Destination');
  if (id === target) fail(400, 'A folder cannot be moved into itself.');
  const current = await getFile(env, id);
  const params = new URLSearchParams({ addParents: target, removeParents: (current.parents || []).join(','),
    fields: FIELDS, supportsAllDrives: 'true' });
  const file = await gjson(env, `${API}/files/${id}?${params}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  await audit(env, request, 'moved', { id, name: file.name, target });
  return json({ file: shape(file, await db.isPublic(env, id)) });
}

export async function remove(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const id = driveId(data.id);
  const url = `${API}/files/${id}?supportsAllDrives=true`;
  await db.removeVisibility(env, id); // hide first, so a failure never leaves it public
  const res = data.permanent === true
    ? await gfetch(env, url, { method: 'DELETE' })
    : await gfetch(env, url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
  if (!res.ok) await googleError(res);
  await audit(env, request, data.permanent === true ? 'deleted_permanently' : 'trashed', { id });
  return json({ ok: true });
}

export async function visibility(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const id = driveId(data.id);
  if (!['public', 'private'].includes(data.visibility)) fail(400, 'Visibility must be public or private.');
  const file = await getFile(env, id);
  await db.setVisibility(env, id, data.visibility);
  await audit(env, request, 'visibility_changed', { id, name: file.name, visibility: data.visibility });
  return json({ file: shape(file, data.visibility === 'public') });
}

/** Creates a Drive resumable-upload session. The browser sends the bytes straight to Google. */
export async function uploadSession(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  const name = str(data.name, 'File name');
  const size = Number(data.size);
  if (!Number.isSafeInteger(size) || size < 0 || size > 5120 * 1024 ** 3) fail(400, 'Invalid file size.');
  const type = typeof data.mimeType === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(data.mimeType) ? data.mimeType : 'application/octet-stream';
  const parent = data.parent && data.parent !== 'root' ? driveId(data.parent, 'Folder ID') : 'root';
  const res = await gfetch(env, `${UPLOAD_API}/files?uploadType=resumable&supportsAllDrives=true&fields=${FIELDS}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type,
      'X-Upload-Content-Length': String(size), Origin: request.headers.get('Origin') || appUrl(request, env) },
    body: JSON.stringify({ name, mimeType: type, parents: [parent] }) });
  if (!res.ok) await googleError(res);
  await audit(env, request, 'upload_started', { name, size });
  return json({ uploadUrl: res.headers.get('Location') });
}

export async function adminDownload(request, env) {
  await requireAdmin(request, env);
  const id = driveId(new URL(request.url).searchParams.get('id'));
  return serveFile(env, request, await getFile(env, id));
}

export async function preview(request, env) {
  const id = driveId(new URL(request.url).searchParams.get('id'));
  if (!(await getSession(request, env))) {
    const setting = await db.getSetting(env, 'public_preview');
    // Same answer for private, missing and disabled, so IDs cannot be probed.
    if (!setting?.enabled || !(await db.isPublic(env, id))) fail(404, 'File not available.');
  }
  return serveFile(env, request, await getFile(env, id), { inline: true });
}
