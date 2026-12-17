// Public file browser (home page and library page).
import { api } from './api.js';
import { $, el, modal, initTheme, formatSize, formatDate } from './ui.js';
import { initAccountButton } from './auth.js';
import { createFileManager } from './file-manager.js';
import { typeOf, fileIcon } from './file-icons.js';
import { openDownloadForm } from './download.js';
import { openPreview } from './file-preview.js';

function details(file) {
  const rows = [['Type', file.isFolder ? 'Folder' : typeOf(file).label], ['Size', formatSize(file.size)], ['Modified', formatDate(file.modifiedTime)]];
  modal('File details', [el('div', { class: 'file-summary' }, fileIcon(file), el('strong', {}, file.name)),
    el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]))]);
}

initTheme();
initAccountButton();
const root = $('#files');
if (root) {
  const manager = createFileManager(root, {
    emptyText: 'No public files have been shared yet.',
    load: async () => (await api('public/files')).files,
    onDownload: openDownloadForm,
    onOpen: (f) => (f.preview ? openPreview(f) : details(f)),
    actions: (f) => [
      f.preview && { label: 'Preview', icon: 'eye', run: () => openPreview(f) },
      f.downloadable && { label: 'Download', icon: 'download', run: () => openDownloadForm(f) },
      { label: 'Details', icon: 'info', run: () => details(f) },
    ].filter(Boolean),
  });
  manager.reload();
}
