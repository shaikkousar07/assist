import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { config } from '../config.js';

function jsonRateLimitHandler(message) {
  return (_req, res) => {
    res.status(429).json({
      error: message,
      code: 'RATE_LIMITED',
    });
  };
}

export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.apiWindowMs,
  limit: config.rateLimit.apiMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: jsonRateLimitHandler('Too many requests. Please slow down and try again shortly.'),
});

export const authLimiter = rateLimit({
  windowMs: config.rateLimit.authWindowMs,
  limit: config.rateLimit.authMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: jsonRateLimitHandler('Too many authentication attempts. Please try again in 15 minutes.'),
});

export const chatLimiter = rateLimit({
  windowMs: config.rateLimit.chatWindowMs,
  limit: config.rateLimit.chatMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  handler: jsonRateLimitHandler('Message rate limit exceeded. Please wait a moment before sending another message.'),
});
