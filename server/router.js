import { json, HttpError } from './http.js';
import * as auth from './routes/auth.js';
import * as drive from './routes/drive.js';
import * as files from './routes/files.js';
import * as downloads from './routes/downloads.js';
import * as records from './routes/records.js';
import * as admin from './routes/admin.js';

export const routes = {
  'POST auth/login': auth.login,
  'POST auth/logout': auth.logout,
  'GET auth/session': auth.session,
  'GET drive/status': drive.status,
  'POST drive/connect': drive.connect,
  'GET drive/callback': drive.callback,
  'POST drive/disconnect': drive.disconnect,
  'GET public/files': files.publicList,
  'GET files': files.list,
  'POST files/folder': files.createFolder,
  'POST files/rename': files.rename,
  'POST files/move': files.move,
  'POST files/delete': files.remove,
  'POST files/visibility': files.visibility,
  'POST files/upload-session': files.uploadSession,
  'GET files/download': files.adminDownload,
  'GET files/preview': files.preview,
  'POST downloads/request': downloads.requestDownload,
  'GET downloads/file': downloads.downloadFile,
  'GET records': records.list,
  'GET records/export': records.exportCsv,
  'GET admin/overview': admin.overview,
  'GET admin/audit': admin.audit,
  'POST admin/settings': admin.settings,
};
const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
  'SESSION_SECRET', 'TOKEN_ENCRYPTION_KEY', 'ADMIN_PASSWORD'];

export async function handle(request, env) {
  try {
    const path = new URL(request.url).pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
    const missing = REQUIRED.filter((k) => !env[k]);
    if (missing.length) {
      console.error('Missing configuration:', missing.join(', '));
      return json({ error: 'The server is not configured yet.', code: 'not_configured' }, 503);
    }
    const record = /^records\/(\d{1,15})$/.exec(path);
    if (record && request.method === 'GET') return await records.one(request, env, record[1]);
    const route = routes[`${request.method} ${path}`];
    if (!route) return json({ error: 'Not found.' }, 404);
    return await route(request, env);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
