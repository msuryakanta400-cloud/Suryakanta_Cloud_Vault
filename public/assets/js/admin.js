import { $, el, icon, modal, form, field, toast, confirmDialog, initTheme, formatSize, formatDate, skeleton, empty } from './ui.js';
import { getSession, logout } from './auth.js';
import { createFileManager } from './file-manager.js';
import { fileIcon, typeOf } from './file-icons.js';
import * as drive from './drive.js';
import * as data from './database.js';
import { openPreview } from './file-preview.js';
import { startDownload } from './download.js';

initTheme();
const session = await getSession();
if (!session.admin) location.replace('/');
else start();

function start() {
  document.body.classList.remove('locked');
  $('#logout').addEventListener('click', logout);
  window.addEventListener('scv:signed-out', () => location.replace('/'));
  const warn = setTimeout(() => toast('Your session expired. Sign in again.', 'error'), Math.max(0, Date.parse(session.expiresAt) - Date.now()) || 7200000);
  window.addEventListener('pagehide', () => clearTimeout(warn));

  const download = (f) => startDownload(`/api/files/download?id=${encodeURIComponent(f.id)}`);
  /** Run an action, report the result, refresh the list. */
  const run = async (work, done) => {
    try { await work(); toast(done); }
    catch (e) { toast(e.message, 'error'); }
    await manager.reload();
  };

  const manager = createFileManager($('#files'), {
    load: drive.allFiles,
    emptyText: 'Upload a file or create a folder to get started.',
    onDownload: download,
    onOpen: (f) => (f.preview ? openPreview(f) : details(f)),
    actions: (f) => [
      f.preview && { label: 'Preview', icon: 'eye', run: () => openPreview(f) },
      f.downloadable && { label: 'Download', icon: 'download', run: () => download(f) },
      { label: 'Details', icon: 'info', run: () => details(f) },
      { label: f.visibility === 'public' ? 'Make private' : 'Make public', icon: f.visibility === 'public' ? 'lock' : 'globe', run: () => toggle(f) },
      { label: 'Rename', icon: 'edit', run: () => rename(f) },
      { label: 'Move', icon: 'move', run: () => move(f) },
      { label: 'Delete', icon: 'trash', danger: true, run: () => remove(f) },
    ].filter(Boolean),
  });
  manager.setAdmin(true);

  function details(f) {
    const rows = [['Type', f.isFolder ? 'Folder' : typeOf(f).label], ['MIME type', f.mimeType], ['Size', formatSize(f.size)],
      ['Created', formatDate(f.createdTime)], ['Modified', formatDate(f.modifiedTime)], ['Visibility', f.visibility], ['File ID', f.id]];
    modal('File details', [el('div', { class: 'file-summary' }, fileIcon(f), el('strong', {}, f.name)),
      el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]))]);
  }
  async function toggle(f) {
    const next = f.visibility === 'public' ? 'private' : 'public';
    if (next === 'public' && !(await confirmDialog('Make public?', `Anyone visiting the site will see “${f.name}”.${f.isFolder ? ' Files inside stay private until you publish each one.' : ''}`, { ok: 'Make public' }))) return;
    await run(() => drive.setVisibility(f.id, next), `Now ${next}.`);
  }
  function rename(f) {
    const input = el('input', { value: f.name, required: true, maxlength: 255, autofocus: true });
    const m = modal('Rename', form(field('New name', input), 'Rename', async () => {
      await drive.renameFile(f.id, input.value); m.close(); toast('Renamed.'); await manager.reload();
    }));
  }
  function move(f) {
    const folders = manager.files.filter((x) => x.isFolder);
    const inside = (x) => { for (let n = 0; x && n < 50; n++, x = folders.find((y) => y.id === x.parent)) if (x.id === f.id) return true; return false; };
    const pathName = (x) => { const parts = []; for (let n = 0; x && n < 20; n++, x = folders.find((y) => y.id === x.parent)) parts.unshift(x.name); return parts.join(' / '); };
    const select = el('select', {}, el('option', { value: 'root' }, 'My Drive (top level)'),
      folders.filter((x) => !inside(x)).map((x) => el('option', { value: x.id }, pathName(x))));
    const m = modal(`Move “${f.name}”`, form(field('Destination folder', select), 'Move', async () => {
      await drive.moveFile(f.id, select.value); m.close(); toast('Moved.'); await manager.reload();
    }));
  }
  async function remove(f) {
    const answer = await confirmDialog('Delete?', `“${f.name}” will move to your Google Drive trash, where it can be restored for 30 days.`,
      { ok: 'Delete', danger: true, check: 'Delete permanently (cannot be undone)' });
    if (answer) await run(() => drive.deleteFile(f.id, answer.checked), answer.checked ? 'Permanently deleted.' : 'Moved to trash.');
  }

  /* Upload: button, multiple selection and drag & drop, three at a time. */
  const input = $('#upload-input'), queue = $('#uploads');
  const jobs = [];
  let active = 0;
  function pump() {
    while (active < 3 && jobs.length) {
      const job = jobs.shift();
      active++;
      job().finally(async () => { active--; pump(); if (!active && !jobs.length) await manager.reload(); });
    }
  }
  function upload(fileList) {
    const parent = manager.folder || 'root';
    for (const file of fileList) {
      const bar = el('i'), status = el('span', { class: 'muted small' }, 'Waiting…');
      const item = el('div', { class: 'upload' }, fileIcon({ name: file.name, mimeType: file.type }),
        el('div', {}, el('strong', {}, file.name), el('div', { class: 'bar' }, bar), status));
      queue.append(item);
      const job = async () => {
        status.textContent = 'Uploading…'; item.classList.remove('failed');
        try {
          await drive.uploadFile(file, parent, (p) => { bar.style.width = `${p * 100}%`; status.textContent = `${Math.round(p * 100)}%`; });
          bar.style.width = '100%'; status.textContent = 'Uploaded (private)';
          setTimeout(() => item.remove(), 4000);
        } catch (e) {
          item.classList.add('failed'); status.textContent = e.message; toast(`${file.name}: ${e.message}`, 'error');
          const retry = el('button', { class: 'btn ghost', type: 'button', onclick: () => { retry.remove(); jobs.push(job); pump(); } }, 'Retry');
          item.append(retry);
        }
      };
      jobs.push(job);
    }
    pump();
  }
  $('#upload').addEventListener('click', () => input.click());
  input.addEventListener('change', () => { upload(input.files); input.value = ''; });
  const zone = $('#view-files');
  for (const type of ['dragenter', 'dragover']) zone.addEventListener(type, (e) => {
    if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); zone.classList.add('dragging'); }
  });
  zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('dragging'); });
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dragging'); upload(e.dataTransfer.files); });
  $('#new-folder').addEventListener('click', () => {
    const name = el('input', { required: true, maxlength: 255, autofocus: true });
    const m = modal('New folder', form(field('Folder name', name), 'Create', async () => {
      await drive.createFolder(name.value, manager.folder || 'root'); m.close(); toast('Folder created.'); await manager.reload();
    }));
  });
  $('#refresh').addEventListener('click', () => manager.reload());

  /* Overview */
  async function overview() {
    const box = $('#view-overview-body');
    box.replaceChildren(skeleton(4));
    const [o, d, files] = await Promise.all([
      data.getOverview().catch((e) => ({ error: e.message })),
      drive.driveStatus().catch((e) => ({ state: 'error', message: e.message })),
      drive.allFiles().catch(() => null),
    ]);
    if (o.error) return box.replaceChildren(empty('Could not load the dashboard', o.error));
    const only = files?.filter((f) => !f.isFolder);
    const stat = (label, value, name) => el('div', { class: 'stat' }, icon(name), el('strong', {}, String(value)), el('span', {}, label));
    const recent = only ? [...only].sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime)).slice(0, 6) : [];
    const line = (left, title, sub) => el('li', {}, left, el('div', {}, el('strong', {}, title), el('span', { class: 'muted small' }, sub)));
    const used = d.quota ? (d.quota.limit ? `${formatSize(d.quota.usage)} of ${formatSize(d.quota.limit)}` : formatSize(d.quota.usage)) : 'Unavailable';
    const meter = el('i');
    if (d.quota?.limit) meter.style.width = `${Math.min(100, (d.quota.usage / d.quota.limit) * 100)}%`;
    box.replaceChildren(
      el('div', { class: 'stats' },
        stat('Total files', only ? only.length : '—', 'folder'),
        stat('Public files', only ? only.filter((f) => f.visibility === 'public').length : '—', 'globe'),
        stat('Private files', only ? only.filter((f) => f.visibility !== 'public').length : '—', 'lock'),
        stat('Total downloads', o.totalDownloads, 'download'),
        stat('Unique visitors', o.totalVisitors, 'users')),
      el('div', { class: 'card' }, el('h3', {}, 'Google Drive'),
        el('p', { class: `status ${d.state}` }, d.connected ? (d.state === 'ok' ? `Connected · ${d.email}` : d.message) : 'Not connected'),
        el('p', { class: 'muted small' }, `Storage used: ${used}`), el('div', { class: 'bar' }, meter)),
      el('div', { class: 'cols' },
        el('div', { class: 'card' }, el('h3', {}, 'Recent uploads'), recent.length ? el('ul', { class: 'activity' },
          recent.map((f) => line(fileIcon(f), f.name, `${formatSize(f.size)} · ${formatDate(f.createdTime)}`))) : el('p', { class: 'muted' }, 'No files to show.')),
        el('div', { class: 'card' }, el('h3', {}, 'Recent downloads'), o.recentDownloads.length ? el('ul', { class: 'activity' },
          o.recentDownloads.map((r) => line(fileIcon({ name: r.file_name, mimeType: '' }), r.file_name, `${r.full_name} · ${r.download_date} ${r.download_time.slice(0, 5)}`))) : el('p', { class: 'muted' }, 'No downloads yet.'))));
  }

  /* Public user records */
  let page = 1;
  const filtersForm = $('#record-filters');
  const params = () => Object.fromEntries([...new FormData(filtersForm)].filter(([, v]) => v));
  async function records() {
    const box = $('#records');
    box.replaceChildren(skeleton(4));
    let r;
    try { r = await data.getRecords({ ...params(), page }); }
    catch (e) { return box.replaceChildren(empty('Could not load records', e.message)); }
    if (!r.records.length) return box.replaceChildren(empty('No records', 'Download records matching your filters appear here.'));
    const cols = [['id', 'Record ID'], ['full_name', 'Full name'], ['email', 'Email address'], ['file_name', 'Downloaded file'], ['file_id', 'File ID'], ['download_date', 'Date'], ['download_time', 'Time']];
    const pages = Math.ceil(r.total / r.size);
    const view = async (id) => {
      try {
        const { record } = await data.getRecord(id);
        modal(`Record #${record.id}`, el('dl', {}, [...cols.slice(1), ['ip', 'IP address']].flatMap(([k, label]) => [el('dt', {}, label), el('dd', {}, String(record[k] ?? '—'))])));
      } catch (e) { toast(e.message, 'error'); }
    };
    const step = (label, to, off) => el('button', { class: 'btn ghost', type: 'button', disabled: off, onclick: () => { page = to; records(); } }, label);
    box.replaceChildren(
      el('p', { class: 'muted small' }, `${r.total} record${r.total === 1 ? '' : 's'}`),
      el('div', { class: 'table-wrap' }, el('table', {},
        el('thead', {}, el('tr', {}, cols.map(([, l]) => el('th', {}, l)), el('th', {}, ''))),
        el('tbody', {}, r.records.map((rec) => el('tr', {},
          cols.map(([k, label]) => el('td', { 'data-label': label, class: k }, String(rec[k]))),
          el('td', {}, el('button', { class: 'btn ghost', type: 'button', onclick: () => view(rec.id) }, 'View'))))))),
      el('div', { class: 'pager' }, step('Previous', page - 1, page <= 1), el('span', { class: 'muted' }, `Page ${page} of ${pages}`), step('Next', page + 1, page >= pages)));
  }
  filtersForm.addEventListener('submit', (e) => { e.preventDefault(); page = 1; records(); });
  filtersForm.addEventListener('reset', () => setTimeout(() => { page = 1; records(); }));
  $('#export').addEventListener('click', () => startDownload(data.exportUrl(params())));

  /* Drive settings */
  async function driveView() {
    const box = $('#drive-body');
    box.replaceChildren(skeleton(2));
    let d, o;
    try { [d, o] = await Promise.all([drive.driveStatus(), data.getOverview()]); }
    catch (e) { return box.replaceChildren(empty('Could not load settings', e.message)); }
    const connect = (label) => el('button', { class: 'btn primary', type: 'button', onclick: () => drive.connectDrive().catch((e) => toast(e.message, 'error')) }, label);
    const disconnect = el('button', { class: 'btn danger', type: 'button', onclick: async () => {
      if (!(await confirmDialog('Disconnect Google Drive?', 'Visitors will not be able to browse or download until you reconnect. Your files stay in Drive.', { ok: 'Disconnect', danger: true }))) return;
      try { await drive.disconnectDrive(); toast('Disconnected.'); } catch (e) { toast(e.message, 'error'); }
      driveView(); manager.reload();
    } }, 'Disconnect');
    const preview = el('input', { type: 'checkbox', checked: o.publicPreview, onchange: async () => {
      try { await data.saveSettings(preview.checked); toast('Setting saved.'); } catch (e) { preview.checked = !preview.checked; toast(e.message, 'error'); }
    } });
    box.replaceChildren(
      el('div', { class: 'card' }, el('h3', {}, 'Connected account'),
        el('p', { class: `status ${d.state}` }, d.connected ? (d.state === 'ok' ? `Connected · ${d.email}` : `${d.email} · ${d.message}`) : 'Not connected'),
        el('div', { class: 'button-row' }, d.connected ? [connect(d.state === 'ok' ? 'Change account' : 'Reconnect'), d.state === 'ok' ? connect('Reauthorize') : null, disconnect] : connect('Connect Google Drive')),
        el('p', { class: 'muted small' }, 'Authorised redirect URI for Google Cloud: ', el('code', {}, d.redirectUri))),
      el('div', { class: 'card' }, el('h3', {}, 'Public previews'),
        el('label', { class: 'check' }, preview, 'Let visitors preview public files without the download form'),
        el('p', { class: 'muted small' }, 'Off by default: a preview delivers the file contents, so visitors could save it without being recorded.')));
  }

  async function activity() {
    const box = $('#activity-body');
    box.replaceChildren(skeleton(4));
    try {
      const { logs } = await data.getAudit();
      box.replaceChildren(logs.length ? el('ul', { class: 'activity card' }, logs.map((l) => el('li', {}, icon('activity'), el('div', {},
        el('strong', {}, l.action.replaceAll('_', ' ')),
        el('span', { class: 'muted small' }, [new Date(l.created_at).toLocaleString(), l.detail?.name || l.detail?.email, l.ip].filter(Boolean).join(' · ')))))) : empty('No activity yet', 'Administrator actions are logged here.'));
    } catch (e) { box.replaceChildren(empty('Could not load activity', e.message)); }
  }

  const views = { overview, files: () => {}, records, drive: driveView, activity };
  function show() {
    const name = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
    for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `view-${name}`;
    for (const a of document.querySelectorAll('.side a[href^="#"]')) a.classList.toggle('on', a.hash === `#${name}`);
    views[name]();
  }
  window.addEventListener('hashchange', show);
  const result = new URLSearchParams(location.search).get('drive');
  if (result) {
    const messages = { connected: 'Google Drive connected.', cancelled: 'Connection cancelled.', failed: 'Google did not complete the connection. Try again.',
      scope: 'Drive permission was not granted. Tick the Drive checkbox and try again.', email: 'That Google account is not allowed.' };
    if (messages[result]) toast(messages[result], result === 'connected' ? 'success' : 'error');
    history.replaceState(null, '', location.pathname + location.hash);
  }
  show();
  manager.reload();
}
