import { typeOf } from './file-icons.js';

const archives = ['zip', 'rar', 'sevenzip', 'archive'];
export const CATEGORIES = [
  { id: 'documents', label: 'Documents', kinds: ['pdf', 'word', 'excel', 'powerpoint', 'text'] },
  { id: 'pdf', label: 'PDF', kinds: ['pdf'] },
  { id: 'word', label: 'Word', kinds: ['word'] },
  { id: 'excel', label: 'Excel', kinds: ['excel'] },
  { id: 'powerpoint', label: 'PowerPoint', kinds: ['powerpoint'] },
  { id: 'images', label: 'Images', kinds: ['image', 'vector'] },
  { id: 'videos', label: 'Videos', kinds: ['video'] },
  { id: 'audio', label: 'Audio', kinds: ['audio'] },
  { id: 'archives', label: 'Archives', kinds: archives },
  { id: 'zip', label: 'ZIP', kinds: ['zip'] },
  { id: 'rar', label: 'RAR', kinds: ['rar'] },
  { id: '7z', label: '7Z', kinds: ['sevenzip'] },
  { id: 'text', label: 'Text files', kinds: ['text'] },
  { id: 'code', label: 'Code', kinds: ['code'] },
  { id: 'apps', label: 'Applications', kinds: ['app'] },
  { id: 'other', label: 'Other', kinds: ['other'] },
];
export const CHIPS = ['documents', 'images', 'videos', 'audio', 'archives', 'code'];
export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || id;

/** Types are OR'ed together, visibility is OR'ed, and the two groups are AND'ed. */
export function applyFilters(files, { types, visibility }) {
  if (!types.size && !visibility.size) return files;
  const kinds = new Set(CATEGORIES.filter((c) => types.has(c.id)).flatMap((c) => c.kinds));
  return files.filter((f) =>
    (!types.size || (!f.isFolder && kinds.has(typeOf(f).kind))) &&
    (!visibility.size || visibility.has(f.visibility)));
}
