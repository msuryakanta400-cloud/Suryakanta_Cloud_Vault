import { db } from '../db.js';
import { json, body, fail, str, driveId, clientIp } from '../http.js';
import { sign, verify } from '../crypto.js';
import { limitIp, checkOrigin } from '../security.js';
import { getFile, canDownload } from '../google.js';
import { serveFile } from '../content.js';

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;
const TOKEN_SECONDS = 120;

function localStamp(date, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return { download_date: `${p.year}-${p.month}-${p.day}`, download_time: `${p.hour}:${p.minute}:${p.second}` };
}

export async function requestDownload(request, env) {
  checkOrigin(request, env);
  await limitIp(env, request, 'download', 20, 10 * 60);
  const data = await body(request);
  const fileId = driveId(data.fileId);
  const fullName = str(data.fullName, 'Full name', 100);
  const email = str(data.email, 'Email address', 254).toLowerCase();
  if (fullName.length < 2) fail(400, 'Please enter your full name.');
  if (!EMAIL.test(email)) fail(400, 'Please enter a valid email address.');
  if (!(await db.isPublic(env, fileId))) fail(404, 'This file is not available.');
  const file = await getFile(env, fileId);
  if (file.trashed || !canDownload(file)) fail(404, 'This file is not available.');

  // If the record cannot be saved this throws, and no token is issued.
  const now = new Date();
  await db.insertDownload(env, { full_name: fullName, email, file_name: file.name, file_id: fileId,
    ip: clientIp(request), downloaded_at: now.toISOString(), ...localStamp(now, env.APP_TIMEZONE || 'Asia/Kolkata') });
  const token = await sign(env.SESSION_SECRET, 'download', { f: fileId }, TOKEN_SECONDS);
  return json({ url: `/api/downloads/file?token=${encodeURIComponent(token)}`, expiresIn: TOKEN_SECONDS });
}

export async function downloadFile(request, env) {
  const claim = await verify(env.SESSION_SECRET, 'download', new URL(request.url).searchParams.get('token'));
  if (!claim) fail(403, 'This download link has expired. Please request it again.');
  if (!(await db.isPublic(env, claim.f))) fail(404, 'This file is no longer available.');
  return serveFile(env, request, await getFile(env, claim.f));
}
