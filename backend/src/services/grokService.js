import {
  config,
  DEFAULT_MODELS,
  isApiKeyConfigured,
  SECURITY_SYSTEM_GUARD,
} from '../config.js';
import { redactSecrets, toSafeErrorMessage } from '../security/outputSanitizer.js';
import { neutralizeRoleDelimiters } from '../security/promptGuard.js';

function formatUpstreamError(status, bodyText) {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText);
    detail =
      parsed?.error?.message ||
      parsed?.error ||
      parsed?.message ||
      '';
  } catch {
    detail = '';
  }

  const safeDetail = redactSecrets(String(detail || '')).slice(0, 240);

  if (status === 401 || status === 403) {
    return `Upstream API authentication failed (${status}). Check your XAI_API_KEY configuration. ${safeDetail}`.trim();
  }
  if (status === 404) {
    return `Selected model or endpoint was not found (${status}). ${safeDetail}`.trim();
  }
  if (status === 429) {
    return `Upstream rate limit or quota exceeded (429). Please wait and try again. ${safeDetail}`.trim();
  }
  return `AI provider error (${status}): ${safeDetail || 'Unexpected upstream response.'}`;
}

function formatModelLabel(id) {
  return id
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export async function fetchAvailableModels() {
  if (!isApiKeyConfigured()) {
    return { source: 'default', models: DEFAULT_MODELS };
  }

  try {
    const res = await fetch(`${config.xaiBaseUrl}/models`, {
      headers: {
        Authorization: `Bearer ${config.xaiApiKey}`,
      },
      redirect: 'error', // Prevent SSRF via unexpected upstream redirects
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { source: 'default', models: DEFAULT_MODELS };
    }

    const data = await res.json();
    const apiModels = Array.isArray(data?.data) ? data.data : [];
    const defaultMeta = new Map(DEFAULT_MODELS.map((m) => [m.id, m]));

    const chatModels = apiModels
      .map((m) => m.id)
      .filter(
        (id) =>
          typeof id === 'string' &&
          /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/.test(id) &&
          (config.xaiBaseUrl.includes('api.x.ai') ? id.startsWith('grok') : true) &&
          !id.toLowerCase().includes('whisper') &&
          !id.toLowerCase().includes('orpheus') &&
          !id.toLowerCase().includes('prompt-guard') &&
          !id.toLowerCase().includes('safeguard') &&
          !id.toLowerCase().includes('tts') &&
          !id.toLowerCase().includes('audio') &&

          !id.includes('image') &&
          !id.includes('video') &&
          !id.includes('embed')
      )
      .map((id) => ({
        id,
        label: defaultMeta.get(id)?.label || formatModelLabel(id.split('/').pop()),
        description: defaultMeta.get(id)?.description || 'Assist AI model',
      }));

    if (chatModels.length === 0) {
      return { source: 'default', models: DEFAULT_MODELS };
    }

    const sorted = chatModels.sort((a, b) => {
      if (a.id === config.xaiModel) return -1;
      if (b.id === config.xaiModel) return 1;
      return b.id.localeCompare(a.id);
    });

    return { source: 'live', models: sorted };
  } catch {
    return { source: 'default', models: DEFAULT_MODELS };
  }
}

function buildEffectiveSystemPrompt(userSystemPrompt) {
  const personaPrompt = (userSystemPrompt || config.systemPrompt || '').trim();
  if (!personaPrompt) return SECURITY_SYSTEM_GUARD;
  return `${SECURITY_SYSTEM_GUARD}\n\nASSISTANT PERSONA:\n${personaPrompt}`;
}

function mergeAbortSignals(clientSignal, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort(new Error('Upstream request timed out.'));
  }, timeoutMs);

  const onClientAbort = () => controller.abort(clientSignal.reason);
  if (clientSignal) {
    if (clientSignal.aborted) {
      controller.abort(clientSignal.reason);
    } else {
      clientSignal.addEventListener('abort', onClientAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timeout);
      if (clientSignal) {
        clientSignal.removeEventListener('abort', onClientAbort);
      }
    },
  };
}

/**
 * Streams a chat completion from the configured Grok-compatible endpoint.
 * Enforces immutable security system prompt, strict role filtering, history cap,
 * secret redaction, redirect blocking, and timeouts.
 */
export async function streamGrokCompletion({
  messages,
  model,
  systemPrompt,
  temperature = 0.7,
  signal,
  onDelta,
  onReasoning,
}) {
  if (!isApiKeyConfigured()) {
    const err = new Error(
      'XAI_API_KEY is not configured. Add a valid key to backend/.env and restart the backend server.'
    );
    err.status = 400;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const resolvedModel = model || config.xaiModel;
  const effectiveSystemPrompt = buildEffectiveSystemPrompt(systemPrompt);

  // Enforce strict role allowlist and cap context history window to limit token DoS
  const safeHistory = (Array.isArray(messages) ? messages : [])
    .filter((msg) => msg && (msg.role === 'user' || msg.role === 'assistant') && typeof msg.content === 'string')
    .slice(-config.limits.maxHistoryMessages)
    .map((msg) => ({
      role: msg.role,
      content: msg.role === 'user' ? neutralizeRoleDelimiters(msg.content) : msg.content,
    }));

  const apiMessages = [
    { role: 'system', content: effectiveSystemPrompt },
    ...safeHistory,
  ];

  const payload = {
    model: resolvedModel,
    messages: apiMessages,
    stream: true,
    temperature: Number.isFinite(Number(temperature))
      ? Math.min(2, Math.max(0, Number(temperature)))
      : 0.7,
  };

  const merged = mergeAbortSignals(signal, config.limits.upstreamTimeoutMs);

  let response;
  try {
    response = await fetch(`${config.xaiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.xaiApiKey}`,
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: merged.signal,
    });
  } catch (err) {
    merged.cleanup();
    if (err.name === 'AbortError' || signal?.aborted) throw err;
    const wrapped = new Error(toSafeErrorMessage(err, 'Failed to connect to the AI provider.'));
    wrapped.status = 502;
    throw wrapped;
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    merged.cleanup();
    const err = new Error(formatUpstreamError(response.status, errorText));
    err.status = response.status;
    throw err;
  }

  if (!response.body) {
    merged.cleanup();
    throw new Error('AI provider returned an empty response stream.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullContent = '';
  let fullReasoning = '';
  let usage = null;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':') || !trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        let parsed;
        try {
          parsed = JSON.parse(dataStr);
        } catch {
          continue;
        }

        if (parsed.usage) usage = parsed.usage;

        const choice = parsed.choices?.[0];
        if (!choice) continue;

        const delta = choice.delta || {};
        const reasoningChunk =
          typeof delta.reasoning_content === 'string'
            ? delta.reasoning_content
            : typeof delta.reasoning === 'string'
              ? delta.reasoning
              : '';
        if (reasoningChunk.length > 0) {
          const safeChunk = redactSecrets(reasoningChunk);
          fullReasoning += safeChunk;
          onReasoning?.(safeChunk);
        }

        if (typeof delta.content === 'string' && delta.content.length > 0) {
          const safeChunk = redactSecrets(delta.content);
          fullContent += safeChunk;
          onDelta?.(safeChunk);
        }
      }
    }
  } finally {
    reader.releaseLock();
    merged.cleanup();
  }

  return {
    content: fullContent,
    reasoning: fullReasoning,
    model: resolvedModel,
    usage,
  };
}
