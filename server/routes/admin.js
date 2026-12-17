import { db } from '../db.js';
import { json, body, fail, clientIp } from '../http.js';
import { requireAdmin } from '../security.js';

export async function overview(request, env) {
  await requireAdmin(request, env);
  const [stats, recent, ids, preview] = await Promise.all([
    db.rpc(env, 'dashboard_stats', {}),
    db.rpc(env, 'search_records', { p_name: null, p_email: null, p_file: null, p_from: null, p_to: null,
      p_sort: 'downloaded_at', p_dir: 'desc', p_limit: 6, p_offset: 0 }),
    db.publicIds(env),
    db.getSetting(env, 'public_preview'),
  ]);
  return json({ totalDownloads: stats.downloads, totalVisitors: stats.visitors, publicItems: ids.length,
    recentDownloads: recent.map(({ total_count, ip, ...r }) => r), publicPreview: Boolean(preview?.enabled) });
}
export async function audit(request, env) {
  await requireAdmin(request, env);
  return json({ logs: await db.auditList(env, 100) });
}
export async function settings(request, env) {
  await requireAdmin(request, env);
  const data = await body(request);
  if (typeof data.publicPreview !== 'boolean') fail(400, 'Invalid setting.');
  await db.setSetting(env, 'public_preview', { enabled: data.publicPreview });
  await db.audit(env, 'settings_changed', { publicPreview: data.publicPreview }, clientIp(request));
  return json({ publicPreview: data.publicPreview });
}
