import { typeOf } from './file-icons.js';
import { CATEGORIES } from './file-filters.js';

/** Case-insensitive match on name, extension or type. Every word typed must match. */
export function matches(file, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const t = typeOf(file);
  const groups = CATEGORIES.filter((c) => c.kinds.includes(t.kind)).map((c) => c.label).join(' ');
  const hay = `${file.name} ${t.ext} .${t.ext} ${t.label} ${t.kind} ${groups}`.toLowerCase();
  return q.split(/\s+/).every((word) => hay.includes(word));
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
const time = (f) => Date.parse(f.modifiedTime) || 0;
export const SORTS = {
  newest: ['Newest first', (a, b) => time(b) - time(a)],
  oldest: ['Oldest first', (a, b) => time(a) - time(b)],
  az: ['Name A–Z', byName],
  za: ['Name Z–A', (a, b) => byName(b, a)],
  largest: ['Largest first', (a, b) => (b.size ?? -1) - (a.size ?? -1)],
  smallest: ['Smallest first', (a, b) => (a.size ?? Infinity) - (b.size ?? Infinity)],
  type: ['File type', (a, b) => typeOf(a).label.localeCompare(typeOf(b).label) || byName(a, b)],
};
/** Folders always come first. */
export const sortFiles = (files, key) =>
  [...files].sort((a, b) => (b.isFolder - a.isFolder) || (SORTS[key] || SORTS.newest)[1](a, b) || byName(a, b));
