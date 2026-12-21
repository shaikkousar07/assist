import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { isMongoEnabled } from '../db/mongo.js';
import { ConversationModel } from '../models/Conversation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'conversations.json');

let conversationsCache = null;
let writeQueue = Promise.resolve();

async function ensureStoreLoaded() {
  if (conversationsCache !== null) return conversationsCache;

  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    conversationsCache = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') {
      conversationsCache = [];
      await persist();
    } else {
      console.error('Failed to read conversation store, starting fresh:', err.message);
      conversationsCache = [];
    }
  }
  return conversationsCache;
}

function persist() {
  const snapshot = JSON.stringify(conversationsCache ?? [], null, 2);
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = `${STORE_FILE}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(tmpFile, snapshot, { encoding: 'utf-8', mode: 0o600 });
      await fs.rename(tmpFile, STORE_FILE);
    })
    .catch((err) => {
      console.error('Failed to persist conversations:', err.message);
    });
  return writeQueue;
}

function toIso(value) {
  if (!value) return undefined;
  return new Date(value).toISOString();
}

function toPublicConversation(conv) {
  if (!conv) return null;
  return {
    id: conv.id,
    ownerName: conv.ownerName || 'User',
    title: conv.title,
    model: conv.model,
    messages: Array.isArray(conv.messages) ? conv.messages : [],
    createdAt: toIso(conv.createdAt),
    updatedAt: toIso(conv.updatedAt),
  };
}

export function generateTitleFromPrompt(prompt = '') {
  const cleaned = String(prompt).replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New chat';
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trimEnd()}...` : cleaned;
}

export async function listConversationsForUser(ownerId) {
  if (isMongoEnabled()) {
    const docs = await ConversationModel.find({ ownerId })
      .sort({ updatedAt: -1 })
      .lean();
    return docs.map((c) => ({
      id: c.id,
      ownerName: c.ownerName || 'User',
      title: c.title,
      model: c.model,
      messageCount: Array.isArray(c.messages) ? c.messages.length : 0,
      createdAt: toIso(c.createdAt),
      updatedAt: toIso(c.updatedAt),
    }));
  }

  const list = await ensureStoreLoaded();
  return list
    .filter((c) => c.ownerId === ownerId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .map((c) => ({
      id: c.id,
      ownerName: c.ownerName || 'User',
      title: c.title,
      model: c.model,
      messageCount: c.messages.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
}

export async function getConversationForUser(id, ownerId) {
  if (isMongoEnabled()) {
    const doc = await ConversationModel.findOne({ id, ownerId }).lean();
    return doc ? toPublicConversation(doc) : null;
  }

  const list = await ensureStoreLoaded();
  const found = list.find((c) => c.id === id && c.ownerId === ownerId);
  return found ? toPublicConversation(found) : null;
}

export async function createConversationForUser(
  ownerId,
  { ownerName = 'User', title = 'New chat', model = config.xaiModel } = {}
) {
  const safeOwnerName = String(ownerName || 'User').trim().slice(0, 80) || 'User';
  const safeTitle = String(title).slice(0, config.limits.maxTitleLength);

  if (isMongoEnabled()) {
    const created = await ConversationModel.create({
      id: crypto.randomUUID(),
      ownerId,
      ownerName: safeOwnerName,
      title: safeTitle,
      model,
      messages: [],
    });
    return toPublicConversation(created.toObject());
  }

  const list = await ensureStoreLoaded();
  const now = new Date().toISOString();
  const conversation = {
    id: crypto.randomUUID(),
    ownerId,
    ownerName: safeOwnerName,
    title: safeTitle,
    model,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  list.unshift(conversation);
  await persist();
  return toPublicConversation(conversation);
}

export async function updateConversationForUser(id, ownerId, updates = {}) {
  const set = {};
  if (typeof updates.title === 'string') {
    const trimmed = updates.title.trim();
    if (trimmed) set.title = trimmed.slice(0, config.limits.maxTitleLength);
  }
  if (typeof updates.model === 'string' && updates.model.trim()) {
    set.model = updates.model.trim();
  }
  if (typeof updates.ownerName === 'string' && updates.ownerName.trim()) {
    set.ownerName = updates.ownerName.trim().slice(0, 80);
  }

  if (isMongoEnabled()) {
    const doc = await ConversationModel.findOneAndUpdate(
      { id, ownerId },
      { $set: set },
      { new: true }
    ).lean();
    return doc ? toPublicConversation(doc) : null;
  }

  const list = await ensureStoreLoaded();
  const conversation = list.find((c) => c.id === id && c.ownerId === ownerId);
  if (!conversation) return null;

  if (set.title) conversation.title = set.title;
  if (set.model) conversation.model = set.model;
  if (set.ownerName) conversation.ownerName = set.ownerName;
  conversation.updatedAt = new Date().toISOString();
  await persist();
  return toPublicConversation(conversation);
}

export async function deleteConversationForUser(id, ownerId) {
  if (isMongoEnabled()) {
    const res = await ConversationModel.deleteOne({ id, ownerId });
    return res.deletedCount > 0;
  }

  const list = await ensureStoreLoaded();
  const index = list.findIndex((c) => c.id === id && c.ownerId === ownerId);
  if (index === -1) return false;
  list.splice(index, 1);
  await persist();
  return true;
}

export async function clearAllConversationsForUser(ownerId) {
  if (isMongoEnabled()) {
    const res = await ConversationModel.deleteMany({ ownerId });
    return res.deletedCount || 0;
  }

  const list = await ensureStoreLoaded();
  const before = list.length;
  conversationsCache = list.filter((c) => c.ownerId !== ownerId);
  const removed = before - conversationsCache.length;
  await persist();
  return removed;
}

export async function addMessageForUser(conversationId, ownerId, message) {
  // Strictly permit only 'user' or 'assistant' roles to prevent role injection in storage
  const role = message.role === 'assistant' ? 'assistant' : 'user';

  if (isMongoEnabled()) {
    const existing = await ConversationModel.findOne({ id: conversationId, ownerId });
    if (!existing) return null;

    const entry = {
      id: message.id || crypto.randomUUID(),
      role,
      content: typeof message.content === 'string' ? message.content : '',
      reasoning: typeof message.reasoning === 'string' ? message.reasoning : '',
      model: message.model || existing.model,
      createdAt: message.createdAt || new Date().toISOString(),
    };

    existing.messages.push(entry);
    if (message.ownerName && !existing.ownerName) {
      existing.ownerName = String(message.ownerName).trim().slice(0, 80);
    }
    await existing.save();
    return entry;
  }

  const list = await ensureStoreLoaded();
  const conversation = list.find((c) => c.id === conversationId && c.ownerId === ownerId);
  if (!conversation) return null;

  const entry = {
    id: message.id || crypto.randomUUID(),
    role,
    content: typeof message.content === 'string' ? message.content : '',
    reasoning: typeof message.reasoning === 'string' ? message.reasoning : '',
    model: message.model || conversation.model,
    createdAt: message.createdAt || new Date().toISOString(),
  };

  conversation.messages.push(entry);
  conversation.updatedAt = new Date().toISOString();
  await persist();
  return entry;
}

export async function truncateMessagesFromForUser(conversationId, ownerId, fromMessageId) {
  if (isMongoEnabled()) {
    const conversation = await ConversationModel.findOne({ id: conversationId, ownerId });
    if (!conversation) return null;
    const idx = conversation.messages.findIndex((m) => m.id === fromMessageId);
    if (idx !== -1) {
      conversation.messages = conversation.messages.slice(0, idx);
      await conversation.save();
    }
    return toPublicConversation(conversation.toObject());
  }

  const list = await ensureStoreLoaded();
  const conversation = list.find((c) => c.id === conversationId && c.ownerId === ownerId);
  if (!conversation) return null;

  const idx = conversation.messages.findIndex((m) => m.id === fromMessageId);
  if (idx !== -1) {
    conversation.messages = conversation.messages.slice(0, idx);
    conversation.updatedAt = new Date().toISOString();
    await persist();
  }
  return toPublicConversation(conversation);
}
