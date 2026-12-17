import { api, setCsrf } from './api.js';
import { $, el, icon, modal, form, field, toast } from './ui.js';

export async function getSession() {
  try {
    const s = await api('auth/session');
    if (s.admin) setCsrf(s.csrf);
    return s;
  } catch { return { admin: false }; }
}
export async function logout() {
  try { await api('auth/logout', { method: 'POST' }); } catch (e) { if (e.status !== 401) { toast(e.message, 'error'); return; } }
  location.href = '/';
}

export function passwordModal() {
  const input = el('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password', autofocus: true });
  const toggle = el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Show password',
    onclick: () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      toggle.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password');
      toggle.classList.toggle('on', input.type === 'text');
    } }, icon('eye'));
  modal('Administrator access', form(field('Password', el('div', { class: 'input-row' }, input, toggle)), 'Submit', async () => {
    const s = await api('auth/login', { method: 'POST', body: { password: input.value } });
    setCsrf(s.csrf);
    location.href = '/admin.html';
  }));
}

/** Five clicks on the Account button opens the password prompt. The server does the real check. */
export function initAccountButton() {
  const button = $('#account');
  if (!button) return;
  let clicks = 0, admin = false;
  getSession().then((s) => {
    admin = s.admin;
    if (admin) $('#mode')?.removeAttribute('hidden');
  });
  button.addEventListener('click', () => {
    if (admin) { location.href = '/admin.html'; return; }
    if (++clicks === 5) { clicks = 0; passwordModal(); }
  });
}
