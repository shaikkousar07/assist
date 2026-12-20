import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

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

function toPublicConversation(conv) {
  if (!conv) return null;
  return {
    id: conv.id,
    title: conv.title,
    model: conv.model,
    messages: conv.messages,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
  };
}

export function generateTitleFromPrompt(prompt = '') {
  const cleaned = String(prompt).replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New chat';
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trimEnd()}...` : cleaned;
}

export async function listConversationsForUser(ownerId) {
  const list = await ensureStoreLoaded();
  return list
    .filter((c) => c.ownerId === ownerId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .map((c) => ({
      id: c.id,
      title: c.title,
      model: c.model,
      messageCount: c.messages.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
}

export async function getConversationForUser(id, ownerId) {
  const list = await ensureStoreLoaded();
  const found = list.find((c) => c.id === id && c.ownerId === ownerId);
  return found ? toPublicConversation(found) : null;
}

export async function createConversationForUser(
  ownerId,
  { title = 'New chat', model = config.xaiModel } = {}
) {
  const list = await ensureStoreLoaded();
  const now = new Date().toISOString();
  const conversation = {
    id: crypto.randomUUID(),
    ownerId,
    title: String(title).slice(0, config.limits.maxTitleLength),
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
  const list = await ensureStoreLoaded();
  const conversation = list.find((c) => c.id === id && c.ownerId === ownerId);
  if (!conversation) return null;

  if (typeof updates.title === 'string') {
    const trimmed = updates.title.trim();
    if (trimmed) conversation.title = trimmed.slice(0, config.limits.maxTitleLength);
  }
  if (typeof updates.model === 'string' && updates.model.trim()) {
    conversation.model = updates.model.trim();
  }
  conversation.updatedAt = new Date().toISOString();
  await persist();
  return toPublicConversation(conversation);
}

export async function deleteConversationForUser(id, ownerId) {
  const list = await ensureStoreLoaded();
  const index = list.findIndex((c) => c.id === id && c.ownerId === ownerId);
  if (index === -1) return false;
  list.splice(index, 1);
  await persist();
  return true;
}

export async function clearAllConversationsForUser(ownerId) {
  const list = await ensureStoreLoaded();
  const before = list.length;
  conversationsCache = list.filter((c) => c.ownerId !== ownerId);
  const removed = before - conversationsCache.length;
  await persist();
  return removed;
}

export async function addMessageForUser(conversationId, ownerId, message) {
  const list = await ensureStoreLoaded();
  const conversation = list.find((c) => c.id === conversationId && c.ownerId === ownerId);
  if (!conversation) return null;

  // Strictly permit only 'user' or 'assistant' roles to prevent role injection in storage
  const role = message.role === 'assistant' ? 'assistant' : 'user';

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
