export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
export const fail = (status, message, code) => { throw new HttpError(status, message, code); };

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...headers },
  });
}
export async function body(request) {
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) fail(415, 'JSON body required.');
  const text = await request.text();
  if (text.length > 20000) fail(413, 'Request too large.');
  let data;
  try { data = JSON.parse(text); } catch { fail(400, 'Invalid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Invalid request body.');
  return data;
}
export function str(value, label, max = 255) {
  if (typeof value !== 'string') fail(400, `${label} is required.`);
  const v = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!v) fail(400, `${label} is required.`);
  if (v.length > max) fail(400, `${label} is too long.`);
  return v;
}
export function driveId(value, label = 'File ID') {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{3,200}$/.test(value)) fail(400, `${label} is invalid.`);
  return value;
}
export const clientIp = (request) => request.headers.get('CF-Connecting-IP') || 'local';
export function cookies(request) {
  const out = {};
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
export function cookie(request, name, value, maxAge, sameSite = 'Strict') {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure}`;
}
/** Public origin of the site. APP_URL wins so OAuth redirects stay stable. */
export const appUrl = (request, env) => (env.APP_URL || new URL(request.url).origin).replace(/\/+$/, '');
