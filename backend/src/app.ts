import express, { Request, Response, Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { clerkMiddleware } from '@clerk/express';
import { config } from './config';
import { requestIdMiddleware } from './middleware/requestId';
import { requestLogger } from './middleware/logger';
import { errorHandler } from './middleware/errorHandler';
import { standardApiRateLimiter } from './middleware/rateLimiter';
import { getDatabaseHealth } from './database';
import { sendSuccess, sendError } from './shared/response';
import { apiRouter } from './routes';
import { ClerkWebhookController } from './modules/delegation/controllers/clerk-webhook.controller';

export const app: Application = express();

// Security and utility middleware
// 1. CORS middleware registered first so all preflight (OPTIONS) and cross-origin requests are handled immediately
const corsOptions: cors.CorsOptions = {
  origin: (requestOrigin, callback) => {
    // Allow non-browser requests (e.g. curl, server-to-server, health check probes)
    if (!requestOrigin) {
      return callback(null, true);
    }
    const normalized = requestOrigin.replace(/\/+$/, '');
    if (config.allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    // Reject unknown origin by returning false (standard CORS rejection without 500 server crash)
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Request-Id',
    'X-Active-Role',
    'X-Idempotency-Key',
  ],
  exposedHeaders: ['X-Request-Id'],
  credentials: true,
  optionsSuccessStatus: 204,
  maxAge: 86400,
};

app.use(cors(corsOptions));

// 2. Helmet security headers with explicit cross-origin resource policy
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Correlation ID and request logging (attached before all endpoints for full coverage)
app.set('trust proxy', 1);
app.use(requestIdMiddleware);
app.use(requestLogger);

// Clerk Webhook endpoint (must receive raw JSON body BEFORE express.json() for Svix signature verification)
app.post(
  '/api/v1/webhooks/clerk',
  express.raw({ type: 'application/json', limit: '1mb' }),
  ClerkWebhookController.handleWebhook
);

// JSON body parsing with 1mb limit
app.use(express.json({ limit: '1mb' }));

// Public Health check endpoint (SRS §7.2 /api/v1/health) - always public and independent of Clerk
app.get('/api/v1/health', (req: Request, res: Response) => {
  const dbHealth = getDatabaseHealth();
  const isDbConnected = dbHealth.status === 'connected';
  const overallStatus = isDbConnected ? 'operational' : 'degraded';
  const httpStatusCode = isDbConnected ? 200 : 503;

  sendSuccess(
    res,
    {
      appName: config.appName,
      environment: config.nodeEnv,
      status: overallStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      services: {
        process: {
          status: 'up' as const,
        },
        database: {
          status: dbHealth.status,
          readyState: dbHealth.readyState,
        },
      },
    },
    httpStatusCode
  );
});

// Clerk authentication middleware (verifies Bearer token if secret key is configured)
if (config.clerkSecretKey) {
  app.use(
    clerkMiddleware({
      publishableKey: config.clerkPublishableKey,
      secretKey: config.clerkSecretKey,
    })
  );
}

// Standard API rate limiter applied to all application routes (SRS §7.2)
app.use('/api', standardApiRateLimiter);

// Centralized API v1 routes composition
app.use('/api/v1', apiRouter);

// Standardized 404 handler for unmatched routes
app.use((req: Request, res: Response) => {
  sendError(res, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl || req.url}`, 404);
});

// Centralized error handler
app.use(errorHandler);
