const express = require('express');
const { get, run } = require('../db/database');
const { AppError } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const { hashPassword, verifyPassword, signToken } = require('../utils/auth');

const router = express.Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const errors = [];

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    errors.push('name is required');
  } else if (name.length > 120) {
    errors.push('name must be 120 characters or fewer');
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_PATTERN.test(email)) {
    errors.push('A valid email is required');
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6) {
    errors.push('password must be at least 6 characters');
  } else if (password.length > 128) {
    errors.push('password must be 128 characters or fewer');
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Registration validation failed', errors);
  }

  return { name, email, password };
}

function validateLoginPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const errors = [];
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !EMAIL_PATTERN.test(email)) {
    errors.push('A valid email is required');
  }
  if (!password) {
    errors.push('password is required');
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Login validation failed', errors);
  }

  return { email, password };
}

// POST /api/auth/register - Register a new user with hashed password
router.post('/register', async (req, res) => {
  const { name, email, password } = validateRegisterPayload(req.body);

  const existing = await get(
    'SELECT id FROM users WHERE LOWER(email) = LOWER(?)',
    [email]
  );
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const result = await run(
    `INSERT INTO users (name, email, password_hash)
     VALUES (?, ?, ?)`,
    [name, email, passwordHash]
  );

  const user = await get(
    'SELECT id, name, email, created_at FROM users WHERE id = ?',
    [result.lastID]
  );
  const token = signToken(user);

  res.status(201).json({ user, token });
});

// POST /api/auth/login - Authenticate an existing user
router.post('/login', async (req, res) => {
  const { email, password } = validateLoginPayload(req.body);

  const userRow = await get(
    'SELECT id, name, email, password_hash, created_at FROM users WHERE LOWER(email) = LOWER(?)',
    [email]
  );

  if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
    throw new AppError(401, 'Invalid email or password');
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    created_at: userRow.created_at,
  };
  const token = signToken(user);

  res.status(200).json({ user, token });
});

// GET /api/auth/me - Return the currently authenticated user
router.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: req.user });
});

module.exports = router;
