import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { chatLimiter } from '../middleware/rateLimiter.js';
import {
  chatSchema,
  conversationIdParamSchema,
  createConversationSchema,
  updateConversationSchema,
  validateBody,
  validateParams,
} from '../middleware/validate.js';
import { inspectPrompt } from '../security/promptGuard.js';
import { toSafeErrorMessage } from '../security/outputSanitizer.js';
import { streamGrokCompletion } from '../services/grokService.js';
import {
  addMessageForUser,
  clearAllConversationsForUser,
  createConversationForUser,
  deleteConversationForUser,
  generateTitleFromPrompt,
  getConversationForUser,
  listConversationsForUser,
  truncateMessagesFromForUser,
  updateConversationForUser,
} from '../services/conversationStore.js';

const router = Router();

// Every conversation & chat route requires authentication
router.use(requireAuth);

// List only the authenticated user's conversations
router.get('/conversations', async (req, res, next) => {
  try {
    const conversations = await listConversationsForUser(req.user.id);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

// Create a new conversation owned by req.user.id
router.post('/conversations', validateBody(createConversationSchema), async (req, res, next) => {
  try {
    const { title, model } = req.validatedBody;
    const conversation = await createConversationForUser(req.user.id, {
      ownerName: req.user.name,
      title: title || 'New chat',
      model: model || config.xaiModel,
    });
    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
});

// Clear only the authenticated user's conversations
router.delete('/conversations', async (req, res, next) => {
  try {
    const deletedCount = await clearAllConversationsForUser(req.user.id);
    res.json({ ok: true, deletedCount });
  } catch (err) {
    next(err);
  }
});

// Get a single conversation (IDOR protected: returns 404 if not owned by req.user.id)
router.get(
  '/conversations/:id',
  validateParams(conversationIdParamSchema),
  async (req, res, next) => {
    try {
      const conversation = await getConversationForUser(req.validatedParams.id, req.user.id);
      if (!conversation) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      res.json({ conversation });
    } catch (err) {
      next(err);
    }
  }
);

// Update title or model (IDOR protected)
router.patch(
  '/conversations/:id',
  validateParams(conversationIdParamSchema),
  validateBody(updateConversationSchema),
  async (req, res, next) => {
    try {
      const updated = await updateConversationForUser(
        req.validatedParams.id,
        req.user.id,
        req.validatedBody
      );
      if (!updated) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      res.json({ conversation: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Delete a conversation (IDOR protected)
router.delete(
  '/conversations/:id',
  validateParams(conversationIdParamSchema),
  async (req, res, next) => {
    try {
      const deleted = await deleteConversationForUser(req.validatedParams.id, req.user.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

function writeSseEvent(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// Stream chat completion over Server-Sent Events (rate-limited, validated, prompt-guarded, owner-scoped)
router.post('/chat', chatLimiter, validateBody(chatSchema), async (req, res) => {
  const {
    conversationId,
    message,
    model,
    systemPrompt,
    temperature = 0.7,
    regenerate = false,
    editMessageId = null,
  } = req.validatedBody;

  const ownerId = req.user.id;
  const selectedModel = model || config.xaiModel;

  // Validate custom system prompt strictly against injection/exfiltration rules
  let safeSystemPrompt;
  if (systemPrompt) {
    const systemCheck = inspectPrompt(systemPrompt, { strict: true });
    if (systemCheck.blocked) {
      console.warn(
        `[${req.id}] Blocked unsafe custom systemPrompt for user=${ownerId} rules=${systemCheck.matches.map((m) => m.id).join(',')}`
      );
      return res.status(400).json({
        error: 'Custom system prompt was rejected because it contains unsafe override or secret-extraction instructions.',
        code: 'PROMPT_INJECTION_DETECTED',
      });
    }
    safeSystemPrompt = systemCheck.sanitized;
  }

  // Validate user message against prompt injection rules
  let sanitizedMessage = '';
  if (!regenerate) {
    const promptCheck = inspectPrompt(message, { strict: false });
    if (promptCheck.blocked) {
      console.warn(
        `[${req.id}] Blocked prompt injection attempt for user=${ownerId} score=${promptCheck.riskScore} rules=${promptCheck.matches.map((m) => m.id).join(',')}`
      );
      return res.status(400).json({
        error:
          'Message blocked by security policy: detected potential prompt injection or secret-extraction attempt. Please rephrase your request.',
        code: 'PROMPT_INJECTION_DETECTED',
      });
    }
    if (promptCheck.level === 'medium') {
      console.info(
        `[${req.id}] Medium-risk prompt sanitized for user=${ownerId} rules=${promptCheck.matches.map((m) => m.id).join(',')}`
      );
    }
    sanitizedMessage = promptCheck.sanitized;
  }

  let conversation;
  try {
    if (conversationId) {
      conversation = await getConversationForUser(conversationId, ownerId);
      if (!conversation) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
    }

    if (!conversation) {
      if (regenerate) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      conversation = await createConversationForUser(ownerId, {
        ownerName: req.user.name,
        title: generateTitleFromPrompt(sanitizedMessage),
        model: selectedModel,
      });
    } else if (selectedModel !== conversation.model) {
      conversation = await updateConversationForUser(conversation.id, ownerId, {
        model: selectedModel,
      });
    }

    let userMessage = null;
    if (regenerate) {
      const last = conversation.messages[conversation.messages.length - 1];
      if (last && last.role === 'assistant') {
        conversation = await truncateMessagesFromForUser(conversation.id, ownerId, last.id);
      }
      const lastUser = [...conversation.messages].reverse().find((m) => m.role === 'user');
      if (!lastUser) {
        return res.status(400).json({ error: 'No user message available to regenerate from.' });
      }
    } else {
      if (editMessageId) {
        const exists = conversation.messages.some(
          (m) => m.id === editMessageId && m.role === 'user'
        );
        if (!exists) {
          return res.status(404).json({ error: 'Message to edit not found.' });
        }
        conversation = await truncateMessagesFromForUser(conversation.id, ownerId, editMessageId);
      }
      if (conversation.messages.length === 0 && conversation.title === 'New chat') {
        conversation = await updateConversationForUser(conversation.id, ownerId, {
          title: generateTitleFromPrompt(sanitizedMessage),
        });
      }
      userMessage = await addMessageForUser(conversation.id, ownerId, {
        ownerName: req.user.name,
        role: 'user',
        content: sanitizedMessage,
        model: selectedModel,
      });
    }

    // Re-read fresh history for the owner before sending upstream
    const latestConversation = await getConversationForUser(conversation.id, ownerId);

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const assistantMessageId = crypto.randomUUID();
    const abortController = new AbortController();

    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    writeSseEvent(res, 'meta', {
      conversationId: latestConversation.id,
      title: latestConversation.title,
      model: selectedModel,
      userMessage,
      assistantMessageId,
    });

    let streamedContent = '';
    let streamedReasoning = '';

    try {
      const result = await streamGrokCompletion({
        messages: latestConversation.messages,
        model: selectedModel,
        systemPrompt: safeSystemPrompt,
        temperature,
        signal: abortController.signal,
        onReasoning: (chunk) => {
          streamedReasoning += chunk;
          writeSseEvent(res, 'reasoning', { content: chunk });
        },
        onDelta: (chunk) => {
          streamedContent += chunk;
          writeSseEvent(res, 'delta', { content: chunk });
        },
      });

      const finalContent = result.content || streamedContent;
      const finalReasoning = result.reasoning || streamedReasoning;

      const assistantMessage = await addMessageForUser(latestConversation.id, ownerId, {
        id: assistantMessageId,
        role: 'assistant',
        content: finalContent,
        reasoning: finalReasoning,
        model: result.model,
      });

      writeSseEvent(res, 'done', {
        conversationId: latestConversation.id,
        title: latestConversation.title,
        assistantMessage,
        usage: result.usage,
      });
    } catch (err) {
      if (err.name === 'AbortError' || abortController.signal.aborted) {
        if (streamedContent.trim() || streamedReasoning.trim()) {
          await addMessageForUser(latestConversation.id, ownerId, {
            id: assistantMessageId,
            role: 'assistant',
            content: streamedContent,
            reasoning: streamedReasoning,
            model: selectedModel,
          });
        }
      } else {
        writeSseEvent(res, 'error', {
          message: toSafeErrorMessage(err, 'Failed to generate response.'),
          code: err.code || 'UPSTREAM_ERROR',
          status: err.status || 500,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: toSafeErrorMessage(err, 'Internal server error') });
    } else if (!res.writableEnded) {
      writeSseEvent(res, 'error', {
        message: toSafeErrorMessage(err, 'Internal server error'),
      });
      res.end();
    }
  }
});

export default router;
