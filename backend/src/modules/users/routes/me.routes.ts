import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware } from '../../../authorization/middleware';
import { authSensitiveRateLimiter } from '../../../middleware/rateLimiter';
import { validate } from '../../../middleware/validate';
import { MeController } from '../controllers/me.controller';
import { updateProfileSchema, setActiveWorkspaceSchema } from '../validation/me.validation';

export const meRouter = Router();

// Apply auth-sensitive rate limiter
meRouter.use(authSensitiveRateLimiter);

// All /me endpoints require verified Clerk authentication
meRouter.use(requireAuth);
meRouter.use(loadUserContextMiddleware);


/**
 * GET /api/v1/me
 * Retrieve current user profile and active workspace context
 */
meRouter.get('/', MeController.getProfile);

/**
 * PATCH /api/v1/me
 * Update editable application-managed profile fields
 */
meRouter.patch('/', validate({ body: updateProfileSchema }), MeController.updateProfile);

/**
 * GET /api/v1/me/workspaces
 * List available roles and property workspaces for workspace selection
 */
meRouter.get('/workspaces', MeController.getWorkspaces);

/**
 * POST /api/v1/me/active-workspace
 * Select and validate active workspace
 */
meRouter.post('/active-workspace', validate({ body: setActiveWorkspaceSchema }), MeController.setActiveWorkspace);

/**
 * POST /api/v1/me/reconcile-invitation
 * Retry/reconcile pending or failed delegation invitation for verified user
 */
meRouter.post('/reconcile-invitation', MeController.reconcileInvitation);
