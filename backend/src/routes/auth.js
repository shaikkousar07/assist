import { Router } from 'express';
import {
  authenticateUser,
  clearAuthCookie,
  registerUser,
  setAuthCookie,
} from '../services/authService.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { requireAuth } from '../middleware/auth.js';
import { loginSchema, registerSchema, validateBody } from '../middleware/validate.js';
import { config } from '../config.js';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password } = req.validatedBody;
    const { user, token } = await registerUser({ name, email, password });
    setAuthCookie(res, token);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === 'EMAIL_EXISTS') {
      return res.status(409).json({ error: err.message, code: err.code });
    }
    return next(err);
  }
});

router.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;
    const { user, token } = await authenticateUser({ email, password });
    setAuthCookie(res, token);
    res.json({ user, token });
  } catch (err) {
    if (err.code === 'INVALID_CREDENTIALS' || err.code === 'ACCOUNT_LOCKED') {
      return res.status(err.status || 401).json({ error: err.message, code: err.code });
    }
    return next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    defaultSystemPrompt: config.systemPrompt,
    defaultModel: config.xaiModel,
  });
});

export default router;
