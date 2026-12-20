import { Router } from 'express';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { fetchAvailableModels } from '../services/grokService.js';

const router = Router();

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const result = await fetchAvailableModels();
    res.json({
      defaultModel: config.xaiModel,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
