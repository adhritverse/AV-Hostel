import { Request, Response, NextFunction } from 'express';
import { verifyWebhook } from '@clerk/express/webhooks';
import { config } from '../../../config';
import {
  DelegationService,
  DelegationForbiddenError,
  DelegationScopeError,
} from '../services/delegation.service';
import { sendError, sendSuccess } from '../../../shared/response';

export class ClerkWebhookController {
  /**
   * POST /api/v1/webhooks/clerk
   * Verifies Svix webhook signature and processes Clerk invitation/user events idempotently.
   */
  public static async handleWebhook(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    if (!config.clerkWebhookSigningSecret) {
      sendError(
        res,
        'WEBHOOK_NOT_CONFIGURED',
        'Clerk webhook signing secret is not configured.',
        503
      );
      return;
    }

    let evt: {
      type: string;
      data: Record<string, any>;
    };

    try {
      evt = (await verifyWebhook(req, {
        signingSecret: config.clerkWebhookSigningSecret,
      })) as unknown as { type: string; data: Record<string, any> };
    } catch {
      sendError(res, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Clerk webhook signature.', 400);
      return;
    }

    try {
      const svixId =
        typeof req.headers['svix-id'] === 'string' ? req.headers['svix-id'] : undefined;
      const result = await DelegationService.processClerkWebhookEvent({
        eventType: evt.type,
        eventId: svixId,
        data: evt.data,
        meta: {
          ip: req.ip,
          userAgent:
            typeof req.headers['user-agent'] === 'string'
              ? req.headers['user-agent']
              : undefined,
          requestId:
            typeof req.headers['x-request-id'] === 'string'
              ? req.headers['x-request-id']
              : undefined,
        },
      });

      sendSuccess(res, result, 200);
    } catch (error) {
      if (error instanceof DelegationForbiddenError || error instanceof DelegationScopeError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }
}
