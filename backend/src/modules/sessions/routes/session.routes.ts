import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware } from '../../../authorization/middleware';
import { SessionService } from '../services/session.service';
import { sendSuccess, sendError } from '../../../shared/response';

export const sessionRouter = Router();

sessionRouter.use(requireAuth);
sessionRouter.use(loadUserContextMiddleware);

/**
 * GET /api/v1/sessions/me
 * Retrieve the current active sessions for the calling user.
 */
sessionRouter.get('/me', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.auth?.userId) {
      sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
      return;
    }

    const sessions = await SessionService.listUserSessions(req.auth.userId);
    sendSuccess(res, {
      currentSessionId: req.auth.sessionId,
      sessions,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/sessions/touch
 * Register device metadata and establish/renew the single active session for the calling device.
 */
sessionRouter.post('/touch', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.auth?.userId || !req.auth.sessionId) {
      sendError(res, 'UNAUTHORIZED', 'Authentication session required.', 401);
      return;
    }

    const { deviceLabel, browser, operatingSystem } = req.body || {};
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;

    const session = await SessionService.registerOrTouchSession(
      req.auth.userId,
      req.auth.sessionId,
      {
        deviceLabel,
        browser,
        operatingSystem,
        ipAddress,
      }
    );

    sendSuccess(res, {
      message: 'Session registered successfully.',
      session,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/sessions/revoke-current
 * Revoke the current calling device session (logout).
 */
sessionRouter.post(
  '/revoke-current',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth?.sessionId) {
        sendError(res, 'UNAUTHORIZED', 'No active session found.', 401);
        return;
      }

      await SessionService.revokeSession(req.auth.sessionId, 'USER_LOGOUT');
      sendSuccess(res, { message: 'Current session has been securely logged out.' });
    } catch (error) {
      next(error);
    }
  }
);
