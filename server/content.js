// Streams file bytes from Drive to the browser without buffering them.
import { API, EXPORTS, gfetch, googleError, canDownload } from './google.js';
import { fail } from './http.js';

const TEXT_EXT = /\.(txt|csv|md|json|js|mjs|ts|css|html?|xml|php|py|java|c|cpp|h|sh|sql|yml|yaml|log|ini)$/i;

function disposition(type, name) {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16))}`;
}
export function previewKind(file) {
  const m = file.mimeType;
  if (/^application\/vnd\.google-apps\.(document|spreadsheet|presentation|drawing)$/.test(m)) return 'pdf';
  if (m.startsWith('application/vnd.google-apps.')) return null;
  if (m === 'application/pdf') return 'pdf';
  if (/^image\/(png|jpeg|gif|webp|svg\+xml|bmp|avif)$/.test(m)) return 'image';
  if (/^video\/(mp4|webm|ogg|quicktime)$/.test(m)) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('text/') || m === 'application/json' || TEXT_EXT.test(file.name)) return 'text';
  return null;
}

export async function serveFile(env, request, file, { inline = false } = {}) {
  if (file.trashed || !canDownload(file)) fail(403, 'This item cannot be downloaded.');
  const google = file.mimeType.startsWith('application/vnd.google-apps.');
  let url, type = file.mimeType, name = file.name, kind = null;
  if (inline) {
    kind = previewKind(file);
    if (!kind) fail(415, 'Preview unavailable. Please download this file.');
  }
  if (google) {
    const [mime, ext] = inline ? ['application/pdf', 'pdf'] : EXPORTS[file.mimeType];
    url = `${API}/files/${file.id}/export?mimeType=${encodeURIComponent(mime)}`;
    type = mime;
    if (!name.toLowerCase().endsWith(`.${ext}`)) name += `.${ext}`;
  } else {
    url = `${API}/files/${file.id}?alt=media&supportsAllDrives=true`;
  }
  const headers = {};
  const range = request.headers.get('Range');
  if (range && !google) headers.Range = range;
  const res = await gfetch(env, url, { headers });
  if (!res.ok) await googleError(res);

  const out = new Headers({
    'Content-Type': inline && kind === 'text' ? 'text/plain; charset=utf-8' : type || 'application/octet-stream',
    'Content-Disposition': disposition(inline ? 'inline' : 'attachment', name),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer',
  });
  // Uploaded content must never run scripts on this origin. (The PDF viewer cannot run sandboxed.)
  if (kind !== 'pdf') out.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  for (const h of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers: out });
}
