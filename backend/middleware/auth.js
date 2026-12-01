const { get } = require('../db/database');
const { AppError } = require('./errorHandler');
const { verifyToken } = require('../utils/auth');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }

  const [scheme, token] = authHeader.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    throw new AppError(401, 'Invalid Authorization header format');
  }

  return token.trim();
}

async function resolveUserFromToken(token) {
  const payload = verifyToken(token);
  if (!payload) {
    throw new AppError(401, 'Invalid or expired authentication token');
  }

  const user = await get(
    'SELECT id, name, email, created_at FROM users WHERE id = ?',
    [payload.sub]
  );

  if (!user) {
    throw new AppError(401, 'Authenticated user no longer exists');
  }

  return user;
}

/**
 * Attach req.user when a valid Bearer token is provided; allow guest requests when omitted.
 */
async function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  req.user = await resolveUserFromToken(token);
  return next();
}

/**
 * Require a valid Bearer token and attach req.user.
 */
async function requireAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    throw new AppError(401, 'Authentication required');
  }

  req.user = await resolveUserFromToken(token);
  return next();
}

module.exports = {
  optionalAuth,
  requireAuth,
};
