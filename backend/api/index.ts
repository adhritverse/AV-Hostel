import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { app } from '../src/app';
import { dbConnectionManager } from '../src/database/connection';

export default async function handler(req: Request, res: Response) {
  const incomingId = (req.headers['x-request-id'] as string) || (req.headers['x-correlation-id'] as string);
  const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim() : randomUUID();
  req.id = requestId;
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  try {
    await dbConnectionManager.connect();
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown database error';
    console.error(`[Vercel Serverless] [${requestId}] Database connection error: ${errorMsg}`);

    return res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database service is temporarily unavailable. Please retry shortly.',
      },
      meta: {
        requestId,
      },
    });
  }

  return app(req, res);
}


