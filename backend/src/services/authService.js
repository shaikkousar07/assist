import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import {
  clearFailedLogins,
  createUser,
  findUserByEmail,
  recordFailedLogin,
  toPublicUser,
} from './userStore.js';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scryptAsync(password, salt);
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scryptAsync(password, salt);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// Pre-computed dummy hash to equalize timing when email does not exist
const DUMMY_HASH =
  '0123456789abcdef0123456789abcdef:' + '0'.repeat(SCRYPT_KEYLEN * 2);

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role || 'user',
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.jwtExpiresIn,
      issuer: 'assist-api',
      audience: 'assist-web',
    }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, config.jwtSecret, {
    algorithms: ['HS256'], // Prevents alg:none / algorithm confusion attacks
    issuer: 'assist-api',
    audience: 'assist-web',
  });
}

function getAuthCookieOptions() {
  const options = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
  };
  if (config.cookieSameSite === 'none' && config.cookieSecure) {
    options.partitioned = true;
  }
  return options;
}

export function setAuthCookie(res, token) {
  res.cookie(config.authCookieName, token, {
    ...getAuthCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(config.authCookieName, getAuthCookieOptions());
}

export async function registerUser({ name, email, password }) {
  const passwordHash = await hashPassword(password);
  const user = await createUser({ name, email, passwordHash });
  const token = signAuthToken(user);
  return { user, token };
}

export async function authenticateUser({ email, password }) {
  const userRecord = await findUserByEmail(email);

  if (!userRecord) {
    // Run scrypt anyway to reduce email enumeration via response timing
    await verifyPassword(password, DUMMY_HASH);
    const err = new Error('Invalid email or password.');
    err.status = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  if (userRecord.lockedUntil && new Date(userRecord.lockedUntil).getTime() > Date.now()) {
    const err = new Error(
      'Account temporarily locked due to too many failed attempts. Please try again later.'
    );
    err.status = 423;
    err.code = 'ACCOUNT_LOCKED';
    throw err;
  }

  const valid = await verifyPassword(password, userRecord.passwordHash);
  if (!valid) {
    await recordFailedLogin(
      userRecord.id,
      config.limits.maxLoginFailures,
      config.limits.lockoutMs
    );
    const err = new Error('Invalid email or password.');
    err.status = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  await clearFailedLogins(userRecord.id);
  const user = toPublicUser(userRecord);
  const token = signAuthToken(user);
  return { user, token };
}
