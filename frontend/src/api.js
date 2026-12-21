const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const AUTH_TOKEN_KEY = 'assist_auth_token';

function apiUrl(path) {
  return `${API_BASE}${path}`;
}

function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setAuthToken(token) {
  try {
    if (typeof token === 'string' && token.length > 0) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function apiFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(apiUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  });
}

async function handleJsonResponse(res, { notifyUnauthorized = true } = {}) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 401) {
      clearAuthToken();
      if (notifyUnauthorized && unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    const message = data?.error || data?.message || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

export async function fetchHealth() {
  const res = await apiFetch('/api/health');
  return handleJsonResponse(res, { notifyUnauthorized: false });
}

export async function fetchMe() {
  const res = await apiFetch('/api/auth/me');
  return handleJsonResponse(res, { notifyUnauthorized: false });
}

export async function registerAccount({ name, email, password }) {
  const res = await apiFetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await handleJsonResponse(res, { notifyUnauthorized: false });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function loginAccount({ email, password }) {
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await handleJsonResponse(res, { notifyUnauthorized: false });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function logoutAccount() {
  try {
    const res = await apiFetch('/api/auth/logout', { method: 'POST' });
    return await handleJsonResponse(res, { notifyUnauthorized: false });
  } finally {
    clearAuthToken();
  }
}

export async function fetchModels() {
  const res = await apiFetch('/api/models');
  return handleJsonResponse(res);
}

export async function fetchConversations() {
  const res = await apiFetch('/api/conversations');
  return handleJsonResponse(res);
}

export async function fetchConversation(id) {
  const res = await apiFetch(`/api/conversations/${encodeURIComponent(id)}`);
  return handleJsonResponse(res);
}

export async function createConversation({ title, model } = {}) {
  const res = await apiFetch('/api/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, model }),
  });
  return handleJsonResponse(res);
}

export async function updateConversation(id, updates) {
  const res = await apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  return handleJsonResponse(res);
}

export async function deleteConversation(id) {
  const res = await apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJsonResponse(res);
}

export async function clearAllConversations() {
  const res = await apiFetch('/api/conversations', {
    method: 'DELETE',
  });
  return handleJsonResponse(res);
}

/**
 * Streams a chat completion over Server-Sent Events (POST /api/chat).
 * Supports meta, reasoning, delta, done, and error events.
 */
export async function streamChat({
  conversationId,
  message,
  model,
  systemPrompt,
  temperature,
  regenerate = false,
  editMessageId = null,
  signal,
  onEvent,
}) {
  const payload = {
    model,
    temperature,
    regenerate,
  };
  if (conversationId) payload.conversationId = conversationId;
  if (!regenerate && typeof message === 'string') payload.message = message;
  if (systemPrompt) payload.systemPrompt = systemPrompt;
  if (editMessageId) payload.editMessageId = editMessageId;

  const res = await apiFetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearAuthToken();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    let messageText = `Chat request failed (${res.status})`;
    let code = null;
    try {
      const data = await res.json();
      messageText = data?.error || data?.message || messageText;
      code = data?.code || null;
    } catch {
      // ignore non-JSON body
    }
    const err = new Error(messageText);
    err.status = res.status;
    err.code = code;
    throw err;
  }

  if (!res.body) {
    throw new Error('Server returned an empty response stream.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processBlock = (block) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    try {
      const data = JSON.parse(rawData);
      onEvent?.(eventName, data);
    } catch {
      onEvent?.(eventName, { raw: rawData });
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        if (block.trim()) processBlock(block);
      }
    }

    if (buffer.trim()) {
      processBlock(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}
