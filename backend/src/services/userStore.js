import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isMongoEnabled } from '../db/mongo.js';
import { UserModel } from '../models/User.js';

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

function normalizeUserRecord(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role || 'user',
    failedLoginAttempts: doc.failedLoginAttempts || 0,
    lockedUntil: doc.lockedUntil ? new Date(doc.lockedUntil).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : undefined,
  };
}

export async function findUserByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (isMongoEnabled()) {
    const doc = await UserModel.findOne({ email: normalized }).lean();
    return normalizeUserRecord(doc);
  }
  const users = await ensureUsersLoaded();
  return users.find((u) => u.email === normalized) || null;
}

export async function findUserById(id) {
  if (isMongoEnabled()) {
    const doc = await UserModel.findOne({ id }).lean();
    return normalizeUserRecord(doc);
  }
  const users = await ensureUsersLoaded();
  return users.find((u) => u.id === id) || null;
}

export async function createUser({ name, email, passwordHash }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const trimmedName = String(name).trim();

  if (isMongoEnabled()) {
    try {
      const created = await UserModel.create({
        id: crypto.randomUUID(),
        name: trimmedName,
        email: normalizedEmail,
        passwordHash,
        role: 'user',
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      return toPublicUser(created.toObject());
    } catch (err) {
      if (err?.code === 11000) {
        const dup = new Error('An account with this email already exists.');
        dup.status = 409;
        dup.code = 'EMAIL_EXISTS';
        throw dup;
      }
      throw err;
    }
  }

  const users = await ensureUsersLoaded();
  if (users.some((u) => u.email === normalizedEmail)) {
    const err = new Error('An account with this email already exists.');
    err.status = 409;
    err.code = 'EMAIL_EXISTS';
    throw err;
  }

  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    name: trimmedName,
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
  if (isMongoEnabled()) {
    const doc = await UserModel.findOne({ id: userId });
    if (!doc) return;
    doc.failedLoginAttempts = (doc.failedLoginAttempts || 0) + 1;
    if (doc.failedLoginAttempts >= maxFailures) {
      doc.lockedUntil = new Date(Date.now() + lockoutMs);
      doc.failedLoginAttempts = 0;
    }
    await doc.save();
    return;
  }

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
  if (isMongoEnabled()) {
    await UserModel.updateOne(
      { id: userId, $or: [{ failedLoginAttempts: { $gt: 0 } }, { lockedUntil: { $ne: null } }] },
      { $set: { failedLoginAttempts: 0, lockedUntil: null } }
    );
    return;
  }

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
