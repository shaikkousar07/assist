import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

let usersCache = null;
let writeQueue = Promise.resolve();

async function ensureUsersLoaded() {
  if (usersCache !== null) return usersCache;

  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    usersCache = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') {
      usersCache = [];
      await persist();
    } else {
      console.error('Failed to read user store, starting fresh:', err.message);
      usersCache = [];
    }
  }
  return usersCache;
}

function persist() {
  const snapshot = JSON.stringify(usersCache ?? [], null, 2);
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = `${USERS_FILE}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(tmpFile, snapshot, { encoding: 'utf-8', mode: 0o600 });
      await fs.rename(tmpFile, USERS_FILE);
    })
    .catch((err) => {
      console.error('Failed to persist users:', err.message);
    });
  return writeQueue;
}

export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    createdAt: user.createdAt,
  };
}

export async function findUserByEmail(email) {
  const users = await ensureUsersLoaded();
  const normalized = String(email || '').trim().toLowerCase();
  return users.find((u) => u.email === normalized) || null;
}

export async function findUserById(id) {
  const users = await ensureUsersLoaded();
  return users.find((u) => u.id === id) || null;
}

export async function createUser({ name, email, passwordHash }) {
  const users = await ensureUsersLoaded();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (users.some((u) => u.email === normalizedEmail)) {
    const err = new Error('An account with this email already exists.');
    err.status = 409;
    err.code = 'EMAIL_EXISTS';
    throw err;
  }

  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'user',
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: now,
    updatedAt: now,
  };

  users.push(user);
  await persist();
  return toPublicUser(user);
}

export async function recordFailedLogin(userId, maxFailures, lockoutMs) {
  const users = await ensureUsersLoaded();
  const user = users.find((u) => u.id === userId);
  if (!user) return;

  user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
  if (user.failedLoginAttempts >= maxFailures) {
    user.lockedUntil = new Date(Date.now() + lockoutMs).toISOString();
    user.failedLoginAttempts = 0;
  }
  user.updatedAt = new Date().toISOString();
  await persist();
}

export async function clearFailedLogins(userId) {
  const users = await ensureUsersLoaded();
  const user = users.find((u) => u.id === userId);
  if (!user) return;

  if (user.failedLoginAttempts || user.lockedUntil) {
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.updatedAt = new Date().toISOString();
    await persist();
  }
}
