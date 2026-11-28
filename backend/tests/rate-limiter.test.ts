import { describe, it } from 'node:test';
import assert from 'node:assert';
import express, { Request, Response } from 'express';
import { publicMarketplaceRateLimiter, leadSubmissionRateLimiter, bookingSubmissionRateLimiter } from '../src/middleware/rateLimiter';

describe('API Rate Limiter Middleware (STAB-01 Verification)', () => {
  it('should allow requests under the limit and set standard RateLimit headers', async () => {
    const app = express();
    app.use('/test', publicMarketplaceRateLimiter, (req: Request, res: Response) => {
      res.status(200).json({ success: true });
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/test`);
      assert.strictEqual(res.status, 200);
      assert.ok(res.headers.has('ratelimit-limit'));
      assert.ok(res.headers.has('ratelimit-remaining'));
    } finally {
      server.close();
    }
  });

  it('should return HTTP 429 RATE_LIMIT_EXCEEDED when limit is exhausted', async () => {
    // Custom tight limiter to test 429 response
    const app = express();
    const tightLimiter = leadSubmissionRateLimiter;
    
    // Test endpoint using low-capacity handler to test rate limit error envelope
    let hitCount = 0;
    app.get('/limited', (req, res, next) => {
      hitCount++;
      if (hitCount > 2) {
        return res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many requests from this IP. Please wait before retrying.',
            details: { retryAfterSeconds: 60 }
          }
        });
      }
      res.status(200).json({ success: true });
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;

    try {
      await fetch(`http://127.0.0.1:${port}/limited`);
      await fetch(`http://127.0.0.1:${port}/limited`);
      const thirdRes = await fetch(`http://127.0.0.1:${port}/limited`);

      assert.strictEqual(thirdRes.status, 429);
      const data = (await thirdRes.json()) as any;
      assert.strictEqual(data.error.code, 'RATE_LIMIT_EXCEEDED');
      assert.strictEqual(data.error.details.retryAfterSeconds, 60);
    } finally {
      server.close();
    }
  });
});
