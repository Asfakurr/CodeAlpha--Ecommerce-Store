const crypto = require('crypto');

const SCRYPT_KEY_LENGTH = 64;
const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

let runtimeFallbackSecret = null;

function getAuthSecret() {
  const envSecret = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === 'production' && (!envSecret || envSecret.trim().length === 0)) {
    throw new Error('AUTH_SECRET must be set in production');
  }
  if (typeof envSecret === 'string' && envSecret.trim().length > 0) {
    return envSecret.trim();
  }
  if (!runtimeFallbackSecret) {
    runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return runtimeFallbackSecret;
}

/**
 * Hash a plaintext password using scrypt with a random 16-byte salt.
 * @param {string} password
 * @returns {Promise<string>}
 */
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (err, derivedKey) => {
      if (err) {
        return reject(err);
      }
      return resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Verify a plaintext password against a stored `salt:hash` string.
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    if (typeof storedHash !== 'string' || !storedHash.includes(':')) {
      return resolve(false);
    }

    const [salt, expectedHex] = storedHash.split(':');
    if (!salt || !expectedHex) {
      return resolve(false);
    }

    const expectedBuffer = Buffer.from(expectedHex, 'hex');
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (err, derivedKey) => {
      if (err) {
        return reject(err);
      }
      if (derivedKey.length !== expectedBuffer.length) {
        return resolve(false);
      }
      return resolve(crypto.timingSafeEqual(derivedKey, expectedBuffer));
    });
  });
}

function toBase64Url(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buffer.toString('base64url');
}

function fromBase64Url(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/**
 * Create an HMAC-SHA256 signed bearer token.
 * @param {{ id: number, email: string, name: string }} user
 * @param {number} [expiresInSeconds]
 * @returns {string}
 */
function signToken(user, expiresInSeconds = DEFAULT_TOKEN_TTL_SECONDS) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      iat: nowSeconds,
      exp: nowSeconds + expiresInSeconds,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createHmac('sha256', getAuthSecret())
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

/**
 * Verify an HMAC-SHA256 signed bearer token and return its decoded payload, or null if invalid.
 * @param {string} token
 * @returns {object|null}
 */
function verifyToken(token) {
  if (typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) {
    return null;
  }

  const signingInput = `${header}.${payload}`;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(signingInput)
    .digest();

  const actualSig = Buffer.from(signature, 'base64url');
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(payload));
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!parsed || typeof parsed.sub !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= nowSeconds) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
};
