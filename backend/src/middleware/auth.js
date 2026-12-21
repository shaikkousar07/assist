import { config } from '../config.js';
import { verifyAuthToken } from '../services/authService.js';
import { findUserById, toPublicUser } from '../services/userStore.js';

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieToken = req.cookies?.[config.authCookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  return null;
}

/**
 * Requires a valid signed JWT session (via HttpOnly cookie or Bearer header)
 * and verifies that the backing user account still exists.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in.',
        code: 'UNAUTHORIZED',
      });
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch {
      return res.status(401).json({
        error: 'Your session has expired or is invalid. Please sign in again.',
        code: 'INVALID_TOKEN',
      });
    }

    const userRecord = await findUserById(payload.sub);
    if (!userRecord) {
      return res.status(401).json({
        error: 'Account not found. Please sign in again.',
        code: 'USER_NOT_FOUND',
      });
    }

    req.user = toPublicUser(userRecord);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Simple role-based authorization helper for future admin routes.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'You do not have permission to perform this action.',
        code: 'FORBIDDEN',
      });
    }
    return next();
  };
}
