const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const testDbPath = path.resolve(__dirname, '../data/test-ecommerce.db');

try {
  fs.rmSync(testDbPath, { force: true });
  fs.rmSync(`${testDbPath}-journal`, { force: true });
  fs.rmSync(`${testDbPath}-wal`, { force: true });
  fs.rmSync(`${testDbPath}-shm`, { force: true });
} catch {
  // Ignore cleanup errors before the test database is opened.
}

process.env.NODE_ENV = 'test';
process.env.AUTH_SECRET = 'test-secret-for-automated-tests';
process.env.DB_PATH = testDbPath;

const { app } = require('../backend/server');
const { initializeDatabase } = require('../backend/db/init');
const { seedDatabase } = require('../backend/db/seed');
const { db } = require('../backend/db/database');

let server;
let baseUrl;
let firstUser;
let firstToken;
let secondUser;
let secondToken;
let createdOrder;

async function request(pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  const body = await response.json();
  return { response, body };
}

function jsonBody(value) {
  return JSON.stringify(value);
}

test.before(async () => {
  await initializeDatabase();
  await seedDatabase();

  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (err) => {
      if (err) return reject(err);
      return resolve();
    });
  });

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test('health endpoint is available', async () => {
  const { response, body } = await request('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(body, { status: 'ok' });
});

test('products are publicly readable', async () => {
  const { response, body } = await request('/api/products');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body.products));
  assert.equal(body.products.length, 8);
});

test('product management requires authentication', async () => {
  const { response } = await request('/api/products', {
    method: 'POST',
    body: jsonBody({
      name: 'Unauthorized Product',
      description: 'Should not be created',
      price: 10,
      category: 'Test',
      stock: 1,
    }),
  });
  assert.equal(response.status, 401);
});

test('user registration returns a token', async () => {
  const { response, body } = await request('/api/auth/register', {
    method: 'POST',
    body: jsonBody({
      name: 'Test User One',
      email: 'test-one@example.com',
      password: 'password123',
    }),
  });

  assert.equal(response.status, 201);
  assert.ok(body.user.id);
  assert.equal(body.user.email, 'test-one@example.com');
  assert.ok(body.token);

  firstUser = body.user;
  firstToken = body.token;
});

test('duplicate registration is rejected', async () => {
  const { response } = await request('/api/auth/register', {
    method: 'POST',
    body: jsonBody({
      name: 'Duplicate',
      email: 'test-one@example.com',
      password: 'password123',
    }),
  });
  assert.equal(response.status, 409);
});

test('login returns a valid token', async () => {
  const { response, body } = await request('/api/auth/login', {
    method: 'POST',
    body: jsonBody({
      email: 'test-one@example.com',
      password: 'password123',
    }),
  });

  assert.equal(response.status, 200);
  assert.equal(body.user.id, firstUser.id);
  assert.ok(body.token);
  firstToken = body.token;
});

test('authenticated profile endpoint returns the current user', async () => {
  const { response, body } = await request('/api/auth/me', {
    headers: { authorization: `Bearer ${firstToken}` },
  });

  assert.equal(response.status, 200);
  assert.equal(body.user.id, firstUser.id);
});

test('second user can register for ownership checks', async () => {
  const { response, body } = await request('/api/auth/register', {
    method: 'POST',
    body: jsonBody({
      name: 'Test User Two',
      email: 'test-two@example.com',
      password: 'password123',
    }),
  });

  assert.equal(response.status, 201);
  secondUser = body.user;
  secondToken = body.token;
});

test('authenticated user can create an order', async () => {
  const { response, body } = await request('/api/orders', {
    method: 'POST',
    headers: { authorization: `Bearer ${firstToken}` },
    body: jsonBody({
      customerName: firstUser.name,
      customerEmail: firstUser.email,
      shippingAddress: '123 Test Street, Rajshahi',
      items: [{ productId: 1, quantity: 1 }],
    }),
  });

  assert.equal(response.status, 201);
  assert.equal(body.order.user_id, firstUser.id);
  assert.equal(body.order.items.length, 1);
  createdOrder = body.order;
});

test('authenticated user can view their own orders', async () => {
  const { response, body } = await request('/api/orders/my', {
    headers: { authorization: `Bearer ${firstToken}` },
  });

  assert.equal(response.status, 200);
  assert.equal(body.orders.length, 1);
  assert.equal(body.orders[0].id, createdOrder.id);
});

test('another authenticated user cannot view someone else\'s order', async () => {
  const { response } = await request(`/api/orders/${createdOrder.id}`, {
    headers: { authorization: `Bearer ${secondToken}` },
  });

  assert.equal(response.status, 403);
});

test('order details require authentication', async () => {
  const { response } = await request(`/api/orders/${createdOrder.id}`);
  assert.equal(response.status, 401);
});

test('public all-orders endpoint is no longer available', async () => {
  const { response } = await request('/api/orders');
  assert.equal(response.status, 404);
});

test('orders reject quantities larger than available stock', async () => {
  const { response } = await request('/api/orders', {
    method: 'POST',
    headers: { authorization: `Bearer ${firstToken}` },
    body: jsonBody({
      customerName: firstUser.name,
      customerEmail: firstUser.email,
      shippingAddress: '123 Test Street, Rajshahi',
      items: [{ productId: 2, quantity: 9999 }],
    }),
  });

  assert.equal(response.status, 400);
});

test('authenticated user can create a product', async () => {
  const { response, body } = await request('/api/products', {
    method: 'POST',
    headers: { authorization: `Bearer ${firstToken}` },
    body: jsonBody({
      name: 'Test Product',
      description: 'Created by the automated test suite',
      price: 19.99,
      category: 'Test',
      stock: 3,
    }),
  });

  assert.equal(response.status, 201);
  assert.equal(body.product.name, 'Test Product');
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => db.close(() => resolve()));
  fs.rmSync(testDbPath, { force: true });
  fs.rmSync(`${testDbPath}-journal`, { force: true });
  fs.rmSync(`${testDbPath}-wal`, { force: true });
  fs.rmSync(`${testDbPath}-shm`, { force: true });
});
