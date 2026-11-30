import { Request, Response, NextFunction } from 'express';
import { sendError } from '../shared/response';
import {
  AuthorizationService,
  AmbiguousRoleSelectionError,
  NoActiveRolesError,
  RoleNotAssignedError,
  UserAccountInactiveError,
  UserNotProvisionedError,
} from './service';
import { UserService } from '../modules/users/services/user.service';
import {
  SessionService,
  SessionReplacedError,
  SessionRevokedError,
} from '../modules/sessions/services/session.service';
import { evaluateAuthorization } from './evaluator';
import { ResourceContext, ScopeType, RoleKey } from './types';

/**
 * Middleware that loads the authoritative AV-Hostel authorization context from MongoDB.
 * Must be executed after requireAuth has verified Clerk identity.
 */
export async function loadUserContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.auth || !req.auth.userId) {
    sendError(res, 'UNAUTHORIZED', 'Authentication required before loading user context.', 401);
    return;
  }

  // If user context is already attached to request, proceed
  if (req.userContext) {
    if (req.userContext.userStatus !== 'active') {
      sendError(
        res,
        'USER_INACTIVE',
        `User account is ${req.userContext.userStatus}. Access denied.`,
        403
      );
      return;
    }
    next();
    return;
  }

  // Single active session validation (Requirement E)
  if (req.auth.sessionId) {
    try {
      await SessionService.validateActiveSession(req.auth.userId, req.auth.sessionId);
    } catch (sessionErr) {
      if (sessionErr instanceof SessionReplacedError) {
        sendError(
          res,
          'SESSION_REPLACED',
          'Your account was signed in on another device. This session has been securely signed out.',
          401
        );
        return;
      }
      if (sessionErr instanceof SessionRevokedError) {
        sendError(
          res,
          'SESSION_REVOKED',
          sessionErr.message || 'Your session has been revoked. Please sign in again.',
          401
        );
        return;
      }
    }
  }

  // Active role can be explicitly requested via X-Active-Role header (SRS §2.1)
  const requestedRole = req.headers['x-active-role'] as string | undefined;

  try {
    const userContext = await AuthorizationService.resolveUserAuthorizationContext(
      req.auth.userId,
      requestedRole ? requestedRole.trim() : undefined
    );

    req.userContext = userContext;
    next();
  } catch (error) {
    if (error instanceof AmbiguousRoleSelectionError) {
      sendError(
        res,
        'ACTIVE_ROLE_REQUIRED',
        error.message,
        403,
        { availableRoles: error.availableRoles }
      );
      return;
    }

    if (error instanceof RoleNotAssignedError) {
      sendError(res, 'ROLE_NOT_ASSIGNED', error.message, 403);
      return;
    }

    if (error instanceof NoActiveRolesError) {
      sendError(res, 'NO_ACTIVE_ROLES', error.message, 403);
      return;
    }

    if (error instanceof UserAccountInactiveError) {
      sendError(res, 'USER_INACTIVE', error.message, 403);
      return;
    }

    if (error instanceof UserNotProvisionedError) {
      try {
        await UserService.reconcileOrCreateUser(req.auth.userId, req.auth.claims);
        const retryContext = await AuthorizationService.resolveUserAuthorizationContext(
          req.auth.userId,
          requestedRole ? requestedRole.trim() : undefined
        );
        req.userContext = retryContext;
        next();
        return;
      } catch (reconcileErr: any) {
        if (reconcileErr?.code === 'IDENTITY_CONFLICT' || reconcileErr?.name === 'IdentityConflictError') {
          sendError(res, 'IDENTITY_CONFLICT', reconcileErr.message, 409);
          return;
        }
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
    }


    const requestId = req.id || (res.locals.requestId as string) || 'unknown';
    console.error(`[AUTHORIZATION_ERROR] [${requestId}] Error resolving user context:`, error);
    sendError(res, 'AUTHORIZATION_ERROR', 'Failed to resolve user authorization context.', 500);
  }
}

export interface RequirePermissionOptions {
  /**
   * Resolver to extract resource scope context (e.g. propertyId, cityId, ownerId) from request
   */
  getResourceContext?: (req: Request) => ResourceContext | Promise<ResourceContext>;
  /**
   * Specific scope constraint required by the endpoint (e.g. 'platform_all')
   */
  requiredScope?: ScopeType;
  /**
   * If true and the resource does not exist or user has mismatched scope, return 404 instead of 403
   * to prevent attackers from probing or guessing valid record IDs (SRS §5.3).
   */
  hideNotFound?: boolean;
}

/**
 * Reusable authorization enforcement middleware for Express endpoints.
 *
 * Checks permission and evaluates authority scopes strictly.
 */
export function requirePermission(
  permissionKey: string,
  options?: RequirePermissionOptions
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // 1. Ensure user authorization context is attached
    if (!req.userContext) {
      sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
      return;
    }

    // 2. Resolve target resource context if resolver is provided
    let resourceContext: ResourceContext | undefined;
    if (options?.getResourceContext) {
      try {
        resourceContext = await options.getResourceContext(req);
      } catch (err) {
        sendError(res, 'BAD_REQUEST', 'Failed to resolve resource context for authorization.', 400);
        return;
      }
    }

    // 3. Evaluate authorization
    const evalResult = evaluateAuthorization({
      userContext: req.userContext,
      permissionKey,
      resourceContext,
      requiredScope: options?.requiredScope,
    });

    if (!evalResult.allowed) {
      // Mitigation against ID guessing (SRS §5.3):
      // "Server must return 401 for unauthenticated, 403 for authenticated but unauthorized,
      // and 404 where hiding record existence is appropriate."
      if (options?.hideNotFound && resourceContext?.recordExists === false) {
        sendError(res, 'NOT_FOUND', 'The requested resource was not found.', 404);
        return;
      }

      sendError(
        res,
        evalResult.code || 'FORBIDDEN',
        evalResult.reason || 'Access denied: insufficient permission or scope.',
        403
      );
      return;
    }

    next();
  };
}

/**
 * Reusable authorization middleware that enforces active role requirement.
 */
export function requireRole(allowedRoles: RoleKey | RoleKey[]) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.userContext) {
      sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
      return;
    }

    if (req.userContext.userStatus !== 'active') {
      sendError(res, 'USER_INACTIVE', `User account is ${req.userContext.userStatus}. Access denied.`, 403);
      return;
    }

    if (!roles.includes(req.userContext.activeRole)) {
      sendError(
        res,
        'FORBIDDEN',
        `Access denied: requires active role ${roles.join(' or ')}. Current active role: ${req.userContext.activeRole}`,
        403
      );
      return;
    }

    next();
  };
}

/**
 * Reusable authorization middleware that strictly requires active Super Admin role with platform_all scope.
 */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.userContext) {
    sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
    return;
  }

  if (req.userContext.userStatus !== 'active') {
    sendError(res, 'USER_INACTIVE', `User account is ${req.userContext.userStatus}. Access denied.`, 403);
    return;
  }

  if (
    req.userContext.activeRole !== 'super_admin' ||
    req.userContext.activeRoleAssignment.scopeType !== 'platform_all'
  ) {
    sendError(
      res,
      'FORBIDDEN',
      'Access denied: Super Admin authorization with platform_all scope is required.',
      403
    );
    return;
  }

  next();
}

