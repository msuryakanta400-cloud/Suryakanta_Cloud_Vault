import { $, el, icon, modal, formatSize, formatDate, skeleton, empty } from './ui.js';
import { fileIcon, typeOf } from './file-icons.js';
import { matches, sortFiles, SORTS } from './file-search.js';
import { applyFilters, CATEGORIES, CHIPS, categoryLabel } from './file-filters.js';

const PAGE = 25;

/**
 * The file list used by the home page, library and admin.
 * load() resolves to every visible item; actions(file) returns [{label, icon, run, danger}].
 */
export function createFileManager(root, { load, actions, onDownload, onOpen, emptyText }) {
  const state = { files: [], folder: null, query: '', types: new Set(), visibility: new Set(), sort: 'newest', page: 1, admin: false, status: 'loading', error: null };

  const search = el('input', { type: 'search', placeholder: 'Search files...', 'aria-label': 'Search files', autocomplete: 'off',
    oninput: () => { state.query = search.value; update(); } });
  const clear = el('button', { class: 'icon-btn clear', type: 'button', 'aria-label': 'Clear search', hidden: true,
    onclick: () => { search.value = ''; state.query = ''; update(); search.focus(); } }, icon('close'));
  const filterButton = el('button', { class: 'filter-btn', type: 'button', 'aria-label': 'Filter files', onclick: openFilters }, icon('sliders'), el('span', { class: 'badge', hidden: true }));
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'File type' });
  const tags = el('div', { class: 'tags' });
  const crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Folder path' });
  const heading = el('h2');
  const count = el('span', { class: 'muted count', 'aria-live': 'polite' });
  const sort = el('select', { 'aria-label': 'Sort files', onchange: () => { state.sort = sort.value; update(); } },
    Object.entries(SORTS).map(([value, [label]]) => el('option', { value }, label)));
  const list = el('div', { class: 'file-list' });
  const pager = el('div', { class: 'pager' });

  root.classList.add('fm');
  root.replaceChildren(
    el('div', { class: 'toolbar' }, el('div', { class: 'search' }, icon('search'), search, clear), filterButton),
    chips, tags,
    el('div', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('div', {}, heading, crumbs), el('div', { class: 'panel-tools' }, count, sort)),
      list, pager));

  const searching = () => Boolean(state.query.trim() || state.types.size || state.visibility.size);
  function visible() {
    const folders = new Set(state.files.filter((f) => f.isFolder).map((f) => f.id));
    // While searching or filtering, look through everything; otherwise show the current folder.
    let items = searching() && !state.folder ? state.files
      : state.files.filter((f) => (folders.has(f.parent) ? f.parent : null) === state.folder);
    items = items.filter((f) => matches(f, state.query));
    return sortFiles(applyFilters(items, state), state.sort);
  }
  function path() {
    const out = [];
    for (let id = state.folder; id && out.length < 30;) {
      const f = state.files.find((x) => x.id === id);
      if (!f) break;
      out.unshift(f); id = f.parent;
    }
    return out;
  }
  function openFolder(id) { state.folder = id; update(); }

  function renderChips() {
    const chip = (label, on, click) => el('button', { class: `chip${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), onclick: click }, label);
    chips.replaceChildren(
      chip('All files', !state.types.size && !state.visibility.size, () => { state.types.clear(); state.visibility.clear(); update(); }),
      ...CHIPS.map((id) => chip(categoryLabel(id), state.types.has(id), () => {
        const only = state.types.has(id) && state.types.size === 1;
        state.types.clear();
        if (!only) state.types.add(id);
        update();
      })));
    const active = [...[...state.types].map((v) => [state.types, v, categoryLabel(v)]),
      ...[...state.visibility].map((v) => [state.visibility, v, v === 'public' ? 'Public' : 'Private'])];
    tags.replaceChildren(...active.map(([set, value, label]) =>
      el('button', { class: 'tag', type: 'button', 'aria-label': `Remove filter ${label}`, onclick: () => { set.delete(value); update(); } }, label, icon('close'))));
    const badge = $('.badge', filterButton);
    badge.hidden = !active.length;
    badge.textContent = active.length;
  }

  function openFilters() {
    const types = new Set(state.types), vis = new Set(state.visibility);
    const preview = el('p', { class: 'muted small', 'aria-live': 'polite' });
    const recount = () => {
      const base = state.folder ? visibleIn(state.folder) : state.files;
      const n = applyFilters(base.filter((f) => matches(f, state.query)), { types, visibility: vis }).length;
      preview.textContent = n ? `${n} matching item${n === 1 ? '' : 's'}` : 'No files match these filters.';
    };
    const box = (set, value, label) => el('label', { class: 'check pill' },
      el('input', { type: 'checkbox', checked: set.has(value), onchange: (e) => { e.target.checked ? set.add(value) : set.delete(value); recount(); } }), label);
    const m = modal('Filters', [
      el('h4', {}, 'File type'), el('div', { class: 'checks' }, CATEGORIES.map((c) => box(types, c.id, c.label))),
      state.admin ? [el('h4', {}, 'Visibility'), el('div', { class: 'checks' }, box(vis, 'public', 'Public files'), box(vis, 'private', 'Private files'))] : null,
      preview,
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.types.clear(); state.visibility.clear(); m.close(); update(); } }, 'Clear all filters'),
        el('button', { class: 'btn primary', type: 'button', onclick: () => { state.types = types; state.visibility = vis; m.close(); update(); } }, 'Apply filters')),
    ].flat());
    recount();
  }
  const visibleIn = (folder) => state.files.filter((f) => f.parent === folder);

  function openMenu(anchor, file) {
    const menu = el('dialog', { class: 'menu', 'aria-label': `Actions for ${file.name}` },
      el('strong', {}, file.name),
      actions(file).map((a) => el('button', { type: 'button', class: a.danger ? 'danger-text' : '',
        onclick: () => { menu.close(); a.run(); } }, icon(a.icon), a.label)));
    menu.addEventListener('click', (e) => { if (e.target === menu) menu.close(); });
    menu.addEventListener('close', () => menu.remove());
    document.body.append(menu);
    menu.showModal();
    if (matchMedia('(min-width: 721px)').matches) {
      const r = anchor.getBoundingClientRect();
      menu.style.left = `${Math.max(8, r.right - menu.offsetWidth)}px`;
      menu.style.top = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8))}px`;
    }
  }

  function row(file) {
    const type = file.isFolder ? 'Folder' : typeOf(file).label;
    const open = () => (file.isFolder ? (state.query = search.value = '', state.types.clear(), state.visibility.clear(), openFolder(file.id)) : onOpen(file));
    const vis = el('span', { class: `vis ${file.visibility}` }, icon(file.visibility === 'public' ? 'globe' : 'lock'), file.visibility === 'public' ? 'Public' : 'Private');
    const download = onDownload && file.downloadable
      ? el('button', { class: 'icon-btn dl', type: 'button', 'aria-label': `Download ${file.name}`, onclick: () => onDownload(file) }, icon('download'))
      : el('span', { class: 'dl' });
    return el('div', { class: 'row', role: 'row' },
      fileIcon(file),
      el('button', { class: 'name', type: 'button', onclick: open, title: file.name },
        el('strong', {}, file.name),
        el('span', { class: 'sub' }, [type, file.isFolder ? null : formatSize(file.size)].filter(Boolean).join(' · '),
          state.admin ? el('em', { class: file.visibility }, ` · ${file.visibility}`) : null)),
      el('span', { class: 'col type', role: 'cell' }, type),
      el('span', { class: 'col size', role: 'cell' }, file.isFolder ? '—' : formatSize(file.size)),
      el('span', { class: 'col date', role: 'cell' }, formatDate(file.modifiedTime)),
      el('span', { class: 'col visibility', role: 'cell' }, vis),
      download,
      el('button', { class: 'icon-btn more', type: 'button', 'aria-label': `More options for ${file.name}`,
        onclick: (e) => openMenu(e.currentTarget, file) }, icon('more')));
  }

  function update(keepPage) {
    if (!keepPage) state.page = 1;
    clear.hidden = !state.query;
    renderChips();
    const trail = path();
    heading.textContent = state.folder ? trail.at(-1)?.name || 'Folder' : searching() ? 'Results' : 'All files';
    crumbs.replaceChildren(...(state.folder ? [el('button', { type: 'button', onclick: () => openFolder(null) }, 'All files'),
      ...trail.slice(0, -1).flatMap((f) => [icon('chevron'), el('button', { type: 'button', onclick: () => openFolder(f.id) }, f.name)])] : []));
    pager.replaceChildren();
    if (state.status === 'loading') { count.textContent = ''; list.replaceChildren(skeleton()); return; }
    if (state.status === 'error') {
      count.textContent = '';
      list.replaceChildren(empty('Could not load files', state.error, el('button', { class: 'btn primary', type: 'button', onclick: () => reload() }, 'Try again')));
      return;
    }
    const items = visible();
    const files = items.filter((f) => !f.isFolder).length, folders = items.length - files;
    count.textContent = [folders ? `${folders} folder${folders > 1 ? 's' : ''}` : '', `${files} file${files === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    if (!items.length) {
      list.replaceChildren(searching() ? empty('No files found', 'Try another search or clear the filters.',
        el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.query = search.value = ''; state.types.clear(); state.visibility.clear(); update(); } }, 'Clear search and filters'))
        : empty('Nothing here yet', emptyText));
      return;
    }
    const pages = Math.ceil(items.length / PAGE);
    state.page = Math.min(state.page, pages);
    const head = el('div', { class: 'row head', role: 'row' }, el('span'), el('span', {}, 'File name'),
      ...['Type', 'Size', 'Modified', 'Visibility'].map((t, i) => el('span', { class: `col ${['type', 'size', 'date', 'visibility'][i]}` }, t)), el('span'), el('span'));
    list.replaceChildren(head, ...items.slice((state.page - 1) * PAGE, state.page * PAGE).map(row));
    if (pages > 1) {
      const step = (label, to, off) => el('button', { class: 'btn ghost', type: 'button', disabled: off, onclick: () => { state.page = to; update(true); } }, label);
      pager.replaceChildren(step('Previous', state.page - 1, state.page === 1), el('span', { class: 'muted' }, `Page ${state.page} of ${pages}`), step('Next', state.page + 1, state.page === pages));
    }
  }

  async function reload() {
    state.status = 'loading'; update(true);
    try {
      state.files = await load((partial) => { count.textContent = `Loading… ${partial} items`; });
      state.status = 'ready';
      if (state.folder && !state.files.some((f) => f.id === state.folder)) state.folder = null;
    } catch (e) { state.status = 'error'; state.error = e.message; }
    update(true);
  }

  update();
  return {
    reload,
    setAdmin: (v) => { state.admin = v; root.classList.toggle('is-admin', v); },
    get folder() { return state.folder; },
    get files() { return state.files; },
  };
}
