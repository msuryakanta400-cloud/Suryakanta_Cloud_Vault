export const $ = (sel, root = document) => root.querySelector(sel);

/** Safe DOM builder: strings become text nodes, never HTML. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  user: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.5 18.5a7 7 0 0 1 11 0"/>',
  more: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
  download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/>',
  upload: '<path d="M12 20V9m0 0 4 4m-4-4-4 4M5 4h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/>',
  move: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM9 13h6m0 0-2-2m2 2-2 2"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  grid: '<path d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  drive: '<path d="M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5Z"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  home: '<path d="m3 11 9-7 9 7M5 10v10h14V10"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h10"/>',
  shield: '<path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.500-1.5 8-5 8-10V6Zm-3 9 2 2 4-4"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
};
export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
  return t.content.firstChild;
}

export function formatSize(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}
export function formatDate(iso, now = new Date()) {
  if (!iso) return '—';
  const d = new Date(iso);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function toast(message, type = 'success') {
  let box = $('#toasts');
  if (!box) document.body.append(box = el('div', { id: 'toasts', 'aria-live': 'polite' }));
  // Keep toasts visible above an open modal dialog.
  const host = document.querySelector('dialog[open]') || document.body;
  if (box.parentNode !== host) host.append(box);
  const t = el('div', { class: `toast ${type}`, role: type === 'error' ? 'alert' : 'status' }, message);
  box.append(t);
  setTimeout(() => t.remove(), type === 'error' ? 6000 : 3500);
}

export function modal(title, content, { wide = false, onClose } = {}) {
  const dialog = el('dialog', { class: `modal${wide ? ' wide' : ''}`, 'aria-label': title });
  const close = () => dialog.close();
  dialog.append(el('div', { class: 'modal-head' }, el('h3', {}, title),
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: close }, icon('close'))),
    el('div', { class: 'modal-body' }, content));
  dialog.addEventListener('close', () => {
    const t = $('#toasts', dialog);
    if (t) document.body.append(t);
    dialog.remove(); onClose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close };
}

export function confirmDialog(title, message, { ok = 'Confirm', danger = false, check } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const box = check ? el('input', { type: 'checkbox' }) : null;
    const m = modal(title, [
      el('p', { class: 'muted' }, message),
      check ? el('label', { class: 'check' }, box, check) : null,
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn ghost', type: 'button', onclick: () => m.close() }, 'Cancel'),
        el('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'button',
          onclick: () => { result = { checked: Boolean(box?.checked) }; m.close(); } }, ok)),
    ], { onClose: () => resolve(result) });
  });
}

/** Runs an async submit handler with a spinner and an inline error. */
export function form(fields, submitLabel, handler) {
  const error = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { class: 'btn primary block', type: 'submit' }, submitLabel);
  return el('form', { onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = '';
    button.disabled = true; button.classList.add('loading');
    try { await handler(new FormData(e.currentTarget)); }
    catch (err) { error.textContent = err.message; toast(err.message, 'error'); }
    finally { button.disabled = false; button.classList.remove('loading'); }
  } }, fields, error, button);
}
export const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);

export function skeleton(rows = 5) {
  return el('div', { class: 'skeletons', 'aria-label': 'Loading' },
    Array.from({ length: rows }, () => el('div', { class: 'skeleton' }, el('i'), el('b'))));
}
export const empty = (title, text, action) =>
  el('div', { class: 'empty' }, icon('folder'), el('h3', {}, title), el('p', { class: 'muted' }, text), action);

export function initTheme() {
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    const paint = () => button.replaceChildren(icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'));
    paint();
    button.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('scv-theme', next); } catch {}
      paint();
    });
  }
  for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon));
}
