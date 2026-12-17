import { api } from './api.js';
import { el, modal, form, field, toast, formatSize } from './ui.js';
import { fileIcon } from './file-icons.js';

export function startDownload(url) {
  const a = el('a', { href: url, download: '' });
  document.body.append(a); a.click(); a.remove();
}
/** Public visitors leave name + email; the server records them before issuing a short-lived link. */
export function openDownloadForm(file) {
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem('scv-visitor')) || {}; } catch {}
  const name = el('input', { name: 'fullName', required: true, minlength: 2, maxlength: 100, autocomplete: 'name', value: saved.fullName });
  const email = el('input', { name: 'email', type: 'email', required: true, maxlength: 254, autocomplete: 'email', value: saved.email });
  const m = modal('Download file', [
    el('div', { class: 'file-summary' }, fileIcon(file), el('div', {}, el('strong', {}, file.name), el('span', { class: 'muted' }, formatSize(file.size)))),
    form([field('Full name', name), field('Email address', email),
      el('p', { class: 'muted small' }, 'Your name, email address, the file and the time of download are recorded and visible to the site administrator.')],
    'Submit and download', async () => {
      const visitor = { fullName: name.value, email: email.value };
      const data = await api('downloads/request', { method: 'POST', body: { fileId: file.id, ...visitor } });
      try { sessionStorage.setItem('scv-visitor', JSON.stringify(visitor)); } catch {}
      startDownload(data.url);
      m.close();
      toast('Your download is starting.');
    }),
  ]);
}
