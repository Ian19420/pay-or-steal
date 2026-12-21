export async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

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

export function fetchProducts({ category = 'ALL', q = '', sort = '' } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  if (q && q.trim()) params.set('q', q.trim());
  if (sort) params.set('sort', sort);

  const query = params.toString();
  return request(`/api/products${query ? `?${query}` : ''}`);
}

export function submitCheckout({ nickname, action, items }) {
  return request('/api/checkout', {
    method: 'POST',
    body: JSON.stringify({ nickname, action, items }),
  });
}
