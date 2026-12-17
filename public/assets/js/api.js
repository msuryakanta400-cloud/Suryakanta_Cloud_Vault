let csrf = '';
export const setCsrf = (token) => { csrf = token || ''; };

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, { method, credentials: 'same-origin',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}) },
      body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('Network error. Check your connection and try again.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const error = new Error(data?.error || `The server could not be reached (${res.status}).`);
    error.code = data?.code; error.status = res.status;
    if (data?.code === 'auth_required') window.dispatchEvent(new Event('scv:signed-out'));
    throw error;
  }
  return data;
}
