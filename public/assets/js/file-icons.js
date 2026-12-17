// One place that maps MIME type + extension to a category, label, colour class and glyph.
const EXT = {
  pdf: ['pdf', 'PDF'], doc: ['word', 'DOC'], docx: ['word', 'DOCX'], odt: ['word', 'ODT'], rtf: ['word', 'RTF'],
  xls: ['excel', 'XLS'], xlsx: ['excel', 'XLSX'], ods: ['excel', 'ODS'], csv: ['excel', 'CSV'],
  ppt: ['powerpoint', 'PPT'], pptx: ['powerpoint', 'PPTX'], odp: ['powerpoint', 'ODP'],
  jpg: ['image', 'JPG'], jpeg: ['image', 'JPEG'], png: ['image', 'PNG'], gif: ['image', 'GIF'], webp: ['image', 'WEBP'], bmp: ['image', 'BMP'], heic: ['image', 'HEIC'], svg: ['vector', 'SVG'],
  mp4: ['video', 'MP4'], mkv: ['video', 'MKV'], avi: ['video', 'AVI'], mov: ['video', 'MOV'], webm: ['video', 'WEBM'],
  mp3: ['audio', 'MP3'], wav: ['audio', 'WAV'], ogg: ['audio', 'OGG'], m4a: ['audio', 'M4A'], flac: ['audio', 'FLAC'], aac: ['audio', 'AAC'],
  zip: ['zip', 'ZIP'], rar: ['rar', 'RAR'], '7z': ['sevenzip', '7Z'], tar: ['archive', 'TAR'], gz: ['archive', 'GZ'], bz2: ['archive', 'BZ2'], xz: ['archive', 'XZ'],
  txt: ['text', 'TXT'], md: ['text', 'MD'], log: ['text', 'LOG'],
  html: ['code', 'HTML'], htm: ['code', 'HTML'], css: ['code', 'CSS'], js: ['code', 'JS'], mjs: ['code', 'JS'], ts: ['code', 'TS'], json: ['code', 'JSON'], php: ['code', 'PHP'], py: ['code', 'PY'],
  java: ['code', 'JAVA'], c: ['code', 'C'], cpp: ['code', 'CPP'], sh: ['code', 'SH'], sql: ['code', 'SQL'], xml: ['code', 'XML'], yml: ['code', 'YAML'], yaml: ['code', 'YAML'],
  apk: ['app', 'APK'], exe: ['app', 'EXE'], msi: ['app', 'MSI'], dmg: ['app', 'DMG'], deb: ['app', 'DEB'], ipa: ['app', 'IPA'],
};
const MIME = [
  [/^application\/vnd\.google-apps\.folder$/, 'folder', 'Folder'],
  [/google-apps\.document$/, 'word', 'GDOC'], [/google-apps\.spreadsheet$/, 'excel', 'GSHEET'], [/google-apps\.presentation$/, 'powerpoint', 'GSLIDE'],
  [/^application\/pdf$/, 'pdf', 'PDF'], [/msword|wordprocessingml/, 'word', 'DOC'], [/ms-excel|spreadsheetml|^text\/csv$/, 'excel', 'XLS'],
  [/ms-powerpoint|presentationml/, 'powerpoint', 'PPT'], [/svg/, 'vector', 'SVG'], [/^image\//, 'image', 'IMG'], [/^video\//, 'video', 'VID'], [/^audio\//, 'audio', 'AUD'],
  [/zip-compressed$|^application\/zip$/, 'zip', 'ZIP'], [/rar/, 'rar', 'RAR'], [/7z/, 'sevenzip', '7Z'], [/tar|gzip/, 'archive', 'TAR'],
  [/android\.package|msdownload/, 'app', 'APP'], [/json|javascript|^text\/(html|css|x-)/, 'code', 'CODE'], [/^text\//, 'text', 'TXT'],
];
export function extensionOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}
export function typeOf(file) {
  const ext = extensionOf(file.name);
  const m = file.mimeType || '';
  // Folders and native Google files are defined by MIME type, whatever their name says.
  const native = m.startsWith('application/vnd.google-apps.');
  const hit = !native && Object.hasOwn(EXT, ext) ? EXT[ext] : null;
  if (hit) return { kind: hit[0], label: hit[1], ext };
  const byMime = MIME.find(([re]) => re.test(m));
  if (byMime) return { kind: byMime[1], label: byMime[2], ext };
  return { kind: 'other', label: ext ? ext.slice(0, 4).toUpperCase() : 'FILE', ext };
}

const GLYPHS = {
  pdf: '<path d="M9 13h6M9 16.5h6M9 9.5h2.5"/>',
  word: '<path d="m8.5 9.5 1.7 7 1.8-5 1.8 5 1.7-7"/>',
  excel: '<path d="m9 10 6 7M15 10l-6 7"/>',
  powerpoint: '<path d="M10 17V9.5h3a2.3 2.3 0 0 1 0 4.6h-3"/>',
  image: '<circle cx="9.5" cy="10" r="1.4"/><path d="m7.5 17 3.5-3.5 2 2 2-2.5 2 4Z"/>',
  vector: '<path d="M8 16c0-5 8-1 8-7"/><circle cx="8" cy="16" r="1.4"/><circle cx="16" cy="9" r="1.4"/>',
  video: '<path d="m10 9.5 6 3.5-6 3.5Z"/>',
  audio: '<path d="M10.5 16V9.5l5-1V15"/><circle cx="9" cy="16" r="1.5"/><circle cx="14" cy="15" r="1.5"/>',
  archive: '<path d="M11 5h1.5M12.5 7H11M11 9h1.5M12.5 11H11"/><rect x="10" y="13" width="3.5" height="4" rx="1"/>',
  text: '<path d="M9 10h6M9 13h6M9 16h4"/>',
  code: '<path d="m10 10-3 3 3 3M14 10l3 3-3 3"/>',
  app: '<rect x="8" y="9" width="8" height="8" rx="2"/><path d="M8 11.500h8"/>',
  other: '<path d="M10 11a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.4M12 17h.01"/>',
};
GLYPHS.zip = GLYPHS.rar = GLYPHS.sevenzip = GLYPHS.archive;

/** Reusable file icon component. Unknown types fall back to a neutral document. */
export function fileIcon(file) {
  const { kind, label } = typeOf(file);
  const t = document.createElement('template');
  const art = kind === 'folder'
    ? '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>'
    : `<path d="M6 2.500h8.500L20 8v12a1.500 1.500 0 0 1-1.500 1.500h-12A1.500 1.500 0 0 1 5 20V4a1.500 1.500 0 0 1 1-1.500ZM14 3v5h5.500"/>${GLYPHS[kind]}`;
  t.innerHTML = `<span class="ficon k-${kind}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${art}</svg></span>`;
  const node = t.content.firstChild;
  if (kind !== 'folder') {
    const tag = document.createElement('small');
    tag.textContent = label;
    node.append(tag);
  }
  return node;
}
