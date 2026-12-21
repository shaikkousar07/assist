import { Router } from 'express';
import { config, isApiKeyConfigured } from '../config.js';
import { getDbStatus } from '../db/mongo.js';

const router = Router();

// Intentionally minimal public health response (does not leak internal base URLs, secrets, or prompts)
router.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'assist-api',
    apiKeyConfigured: isApiKeyConfigured(),
    defaultModel: config.xaiModel,
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

export default router;
