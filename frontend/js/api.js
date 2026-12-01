const API_BASE = '/api';
const AUTH_TOKEN_KEY = 'codealpha_store_auth_token';

function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setAuthToken(token) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

function getAuthHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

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

async function registerUser({ name, email, password }) {
  return handleResponse(
    await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    })
  );
}

async function loginUser({ email, password }) {
  return handleResponse(
    await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  );
}

async function fetchCurrentUser() {
  const data = await handleResponse(
    await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders(),
    })
  );
  return data.user;
}

async function fetchMyOrders() {
  const data = await handleResponse(
    await fetch(`${API_BASE}/orders/my`, {
      headers: getAuthHeaders(),
    })
  );
  return data.orders;
}

async function createOrder(orderPayload) {
  const data = await handleResponse(
    await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify(orderPayload),
    })
  );
  return data.order;
}

window.StoreAPI = {
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  fetchProducts,
  fetchProductById,
  registerUser,
  loginUser,
  fetchCurrentUser,
  fetchMyOrders,
  createOrder,
};
