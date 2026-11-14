let csrf;
export async function refreshCsrf() {
  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error('Cannot connect to the server.');
  csrf = await response.json();
}
export async function api(path, options = {}, retryCsrf = true) {
  const mutating = !['GET', 'HEAD'].includes(options.method || 'GET');
  if (mutating && !csrf) await refreshCsrf();
  const response = await fetch('/api' + path, { ...options, credentials: 'same-origin', cache: 'no-store',
    headers: { ...options.headers, ...(mutating ? { [csrf.headerName]: csrf.token } : {}) } });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (data.code === 'CSRF_EXPIRED' && retryCsrf) {
      await refreshCsrf(); return api(path, options, false);
    }
    if (response.status === 401 && !['/auth/login', '/auth/me'].includes(path))
      window.dispatchEvent(new Event('naapit-session-expired'));
    if (data.code === 'SHOP_SUSPENDED') window.dispatchEvent(new Event('naapit-shop-suspended'));
    const error = new Error(data.message || data.code || 'Request failed');
    error.status = response.status; error.code = data.code; error.fields = data.fields || {};
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
export async function login(email, password) {
  await refreshCsrf();
  await api('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString() });
  await refreshCsrf();
  return api('/auth/me');
}
export async function logout() { await api('/auth/logout', { method: 'POST' }); csrf = undefined; }
export const jsonWrite = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
