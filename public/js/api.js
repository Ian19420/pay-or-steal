const TOKEN_KEY = 'payorsteal_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function request(url, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, { ...options, headers });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `請求失敗 (HTTP ${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function register({ username, password }) {
  return request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function login({ username, password }) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function fetchMe() {
  return request('/api/auth/me');
}

export function fetchProducts({ category = 'ALL', q = '', sort = '' } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  if (q && q.trim()) params.set('q', q.trim());
  if (sort) params.set('sort', sort);

  const query = params.toString();
  return request(`/api/products${query ? `?${query}` : ''}`);
}

export function createProduct(payload) {
  return request('/api/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProduct(id, payload) {
  return request(`/api/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteProduct(id) {
  return request(`/api/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function submitCheckout({ action, items }) {
  return request('/api/checkout', {
    method: 'POST',
    body: JSON.stringify({ action, items }),
  });
}

export function fetchLeaderboard(by = 'stolen') {
  const params = new URLSearchParams({ by: by === 'caught' ? 'caught' : 'stolen' });
  return request(`/api/logs/leaderboard?${params.toString()}`);
}

export function fetchLogs({ outcome = 'ALL', q = '' } = {}) {
  const params = new URLSearchParams();
  if (['PAID', 'STOLEN', 'CAUGHT'].includes(outcome)) params.set('outcome', outcome);
  if (q && q.trim()) params.set('q', q.trim());

  const query = params.toString();
  return request(`/api/logs${query ? `?${query}` : ''}`);
}

export function updateLogNote(id, note) {
  return request(`/api/logs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ note }),
  });
}

export function deleteLog(id) {
  return request(`/api/logs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}