import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config, isApiKeyConfigured } from './config.js';
import { connectMongo, getDbStatus } from './db/mongo.js';
import {
  globalErrorHandler,
  jsonErrorHandler,
  noCacheHeaders,
  requestIdMiddleware,
  securityHeaders,
} from './middleware/security.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import modelsRouter from './routes/models.js';
import conversationsRouter from './routes/conversations.js';

const app = express();

app.disable('x-powered-by');
if (config.trustProxy) {
  app.set('trust proxy', config.trustProxy);
}

// Security headers & request correlation
app.use(requestIdMiddleware);
app.use(securityHeaders);

// Explicit CORS allowlist (never allows wildcard '*' with credentials)
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    maxAge: 600,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: config.limits.jsonBodyLimit, strict: true }));
app.use(jsonErrorHandler);

// Public root metadata
app.get('/', (_req, res) => {
  res.json({
    name: `${config.appName} API`,
    status: 'running',
    endpoints: [
      '/api/health',
      '/api/auth/register',
      '/api/auth/login',
      '/api/auth/logout',
      '/api/auth/me',
      '/api/models',
      '/api/conversations',
      '/api/chat',
    ],
  });
});

// Apply no-cache & rate limit to all /api endpoints
app.use('/api', noCacheHeaders, apiLimiter);
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/models', modelsRouter);
app.use('/api', conversationsRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.path}`,
    requestId: req.id,
  });
});

// Centralized secret-redacting error handler
app.use(globalErrorHandler);

async function start() {
  try {
    const dbResult = await connectMongo();
    app.listen(config.port, () => {
      const dbStatus = getDbStatus();
      console.log(`${config.appName} backend listening on http://localhost:${config.port}`);
      console.log(`  Environment: ${config.isProduction ? 'production' : 'development'}`);
      console.log(`  Trust proxy: ${config.trustProxy}`);
      console.log(`  Allowed CORS origins: ${config.corsOrigins.join(', ')}`);
      console.log(`  Default model: ${config.xaiModel}`);
      console.log(`  XAI_API_KEY: ${isApiKeyConfigured() ? 'configured' : 'NOT configured'}`);
      console.log(
        `  Database: ${dbStatus.engine}${dbResult.dbName ? ` (${dbResult.dbName})` : ''}`
      );
      if (config.jwtSecretGenerated) {
        console.warn(
          '  JWT_SECRET: using ephemeral dev secret (set a 32+ char JWT_SECRET in backend/.env for persistent sessions)'
        );
      }
    });
  } catch (err) {
    console.error('Failed to start backend (database connection error):', err.message);
    process.exit(1);
  }
}

start();
