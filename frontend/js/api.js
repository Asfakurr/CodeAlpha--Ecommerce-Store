const API_BASE = '/api';

/**
 * Parse API response JSON and throw a descriptive Error on HTTP failures.
 */
async function handleResponse(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const details = data && Array.isArray(data.details) ? ` (${data.details.join(', ')})` : '';
    const message = (data && data.error ? data.error : 'Request failed') + details;
    throw new Error(message);
  }

  return data;
}

async function fetchProducts({ category = 'All', search = '' } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'All') {
    params.set('category', category);
  }
  if (search && search.trim()) {
    params.set('search', search.trim());
  }
  const query = params.toString();
  const url = query ? `${API_BASE}/products?${query}` : `${API_BASE}/products`;
  const data = await handleResponse(await fetch(url));
  return data.products;
}

async function fetchProductById(id) {
  const data = await handleResponse(await fetch(`${API_BASE}/products/${id}`));
  return data.product;
}

async function createOrder(orderPayload) {
  const data = await handleResponse(
    await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderPayload),
    })
  );
  return data.order;
}

window.StoreAPI = {
  fetchProducts,
  fetchProductById,
  createOrder,
};
