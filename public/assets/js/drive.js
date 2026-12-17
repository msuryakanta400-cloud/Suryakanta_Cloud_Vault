import { api } from './api.js';

export const driveStatus = () => api('drive/status');
export const connectDrive = async () => { location.href = (await api('drive/connect', { method: 'POST' })).url; };
export const disconnectDrive = () => api('drive/disconnect', { method: 'POST' });

export async function allFiles(onProgress) {
  const files = [];
  let token = '';
  do {
    const data = await api(`files?folder=all${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
    files.push(...data.files);
    token = data.nextPageToken;
    if (token) onProgress?.(files.length);
  } while (token);
  return files;
}
const post = (path, body) => api(path, { method: 'POST', body });
export const createFolder = (name, parent) => post('files/folder', { name, parent });
export const renameFile = (id, name) => post('files/rename', { id, name });
export const moveFile = (id, target) => post('files/move', { id, target });
export const deleteFile = (id, permanent) => post('files/delete', { id, permanent });
export const setVisibility = (id, visibility) => post('files/visibility', { id, visibility });

/** Uploads straight to Google's resumable session, so file bytes never pass through the Worker. */
export async function uploadFile(file, parent, onProgress) {
  const { uploadUrl } = await post('files/upload-session', { name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', parent });
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status === 200 || xhr.status === 201 ? resolve() : reject(new Error(`Google rejected the upload (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error('Upload interrupted. Check your connection and retry.'));
    xhr.send(file);
  });
}
