import { db } from '../db.js';
import { json, fail, clientIp } from '../http.js';
import { requireAdmin } from '../security.js';

function filters(url) {
  const q = url.searchParams;
  const text = (k) => (q.get(k) || '').trim().slice(0, 200) || null;
  const date = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(k) || '') ? q.get(k) : null);
  const sort = ['downloaded_at', 'full_name', 'email', 'file_name', 'id'].includes(q.get('sort')) ? q.get('sort') : 'downloaded_at';
  return { p_name: text('name'), p_email: text('email'), p_file: text('file'), p_from: date('from'), p_to: date('to'),
    p_sort: sort, p_dir: q.get('dir') === 'asc' ? 'asc' : 'desc' };
}

export async function list(request, env) {
  await requireAdmin(request, env);
  const url = new URL(request.url);
  const page = Math.max(1, Math.min(100000, parseInt(url.searchParams.get('page'), 10) || 1));
  const size = 20;
  const rows = await db.rpc(env, 'search_records', { ...filters(url), p_limit: size, p_offset: (page - 1) * size });
  return json({ records: rows.map(({ total_count, ...r }) => r), total: Number(rows[0]?.total_count || 0), page, size });
}

export async function one(request, env, id) {
  await requireAdmin(request, env);
  const record = await db.record(env, Number(id));
  if (!record) fail(404, 'Record not found.');
  return json({ record });
}

// Prefixing stops spreadsheet apps executing visitor-supplied text as a formula.
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function exportCsv(request, env) {
  await requireAdmin(request, env);
  const f = filters(new URL(request.url));
  const rows = [];
  for (let offset = 0; offset < 40000; offset += 1000) {
    const batch = await db.rpc(env, 'search_records', { ...f, p_limit: 1000, p_offset: offset });
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  const cols = [['id', 'Record ID'], ['full_name', 'Full name'], ['email', 'Email address'], ['file_name', 'File name'],
    ['file_id', 'File ID'], ['download_date', 'Download date'], ['download_time', 'Download time']];
  const csv = '\ufeff' + [cols.map((c) => csvCell(c[1])), ...rows.map((r) => cols.map((c) => csvCell(r[c[0]])))]
    .map((r) => r.join(',')).join('\r\n');
  await db.audit(env, 'records_exported', { count: rows.length }, clientIp(request));
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="download-records.csv"', 'Cache-Control': 'no-store' } });
}
