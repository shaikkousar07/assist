import crypto from 'node:crypto';
import helmet from 'helmet';
import { config } from '../config.js';
import { toSafeErrorMessage } from '../security/outputSanitizer.js';

/**
 * Security headers via Helmet (CSP, HSTS in prod, X-Frame-Options: DENY, nosniff, etc.).
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  hsts: config.isProduction
    ? { maxAge: 31536000, includeSubDomains: true, preload: true }
    : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
});

/**
 * Attaches a unique request ID for audit logs and debugging.
 */
export function requestIdMiddleware(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

/**
 * Prevents browsers and shared proxies from caching authenticated API responses.
 */
export function noCacheHeaders(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

/**
 * Handles malformed JSON syntax errors thrown by express.json() cleanly.
 */
export function jsonErrorHandler(err, _req, res, next) {
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }
  return next(err);
}

/**
 * Global error handler that redacts secrets and hides stack traces in production.
 */
export function globalErrorHandler(err, req, res, _next) {
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
    ? err.status
    : 500;

  if (status >= 500) {
    console.error(`[${req.id || 'no-id'}] Unhandled error (${status}):`, toSafeErrorMessage(err));
  }

  if (res.headersSent) {
    if (!res.writableEnded) res.end();
    return;
  }

  res.status(status).json({
    error:
      status >= 500 && config.isProduction
        ? 'Internal server error'
        : toSafeErrorMessage(err, 'Internal server error'),
    requestId: req.id,
  });
}
