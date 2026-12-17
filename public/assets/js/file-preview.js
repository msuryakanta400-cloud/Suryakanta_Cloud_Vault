import { el, modal, empty } from './ui.js';

export function openPreview(file) {
  const src = `/api/files/preview?id=${encodeURIComponent(file.id)}`;
  const box = el('div', { class: 'preview' });
  const unavailable = () => box.replaceChildren(empty('Preview unavailable', 'Preview unavailable. Please download this file.'));
  modal(file.name, box, { wide: true });
  if (file.preview === 'image') box.append(el('img', { src, alt: file.name, onerror: unavailable }));
  else if (file.preview === 'video') box.append(el('video', { src, controls: true, playsinline: true, onerror: unavailable }));
  else if (file.preview === 'audio') box.append(el('audio', { src, controls: true, onerror: unavailable }));
  else if (file.preview === 'pdf') box.append(el('iframe', { src, title: file.name }),
    el('p', { class: 'muted small' }, el('a', { href: src, target: '_blank', rel: 'noopener' }, 'Open in a new tab'), ' if the preview is blank (common on phones).'));
  else if (file.preview === 'text') {
    if (file.size > 1024 * 1024) return unavailable();
    box.textContent = 'Loading…';
    fetch(src).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => box.replaceChildren(el('pre', {}, t))).catch(unavailable);
  } else unavailable();
}
