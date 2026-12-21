import { config } from '../config.js';

const SECRET_PATTERNS = [
  /\bxai-[A-Za-z0-9_-]{8,}\b/g,
  /\bgsk_[A-Za-z0-9_-]{12,}\b/g,
  /\bgrok_[A-Za-z0-9_-]{12,}\b/g,
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\bmongodb(?:\+srv)?:\/\/[^\s'"]+/gi,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, // JWT
];

/**
 * Redacts API keys, JWTs, bearer tokens, and exact configured secrets from text.
 */
export function redactSecrets(input) {
  if (typeof input !== 'string' || !input) return '';
  let text = input;

  if (config.xaiApiKey && config.xaiApiKey.length >= 6) {
    text = text.split(config.xaiApiKey).join('[REDACTED_API_KEY]');
  }
  if (config.jwtSecret && config.jwtSecret.length >= 12) {
    text = text.split(config.jwtSecret).join('[REDACTED_SECRET]');
  }
  if (config.mongodbUri && config.mongodbUri.length >= 10) {
    text = text.split(config.mongodbUri).join('[REDACTED_DB_URI]');
  }

  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, '[REDACTED]');
  }

  return text;
}

/**
 * Produces a safe error message suitable for returning to API clients.
 */
export function toSafeErrorMessage(err, fallback = 'An unexpected error occurred.') {
  if (!err) return fallback;
  const raw = typeof err === 'string' ? err : err.message || fallback;
  const redacted = redactSecrets(raw).slice(0, 400);
  // Avoid leaking Windows/POSIX filesystem paths in client responses
  return redacted.replace(/[A-Za-z]:\\[^\s'"]+/g, '[path]').replace(/\/(?:Users|home|var|etc)\/[^\s'"]+/g, '[path]');
}
