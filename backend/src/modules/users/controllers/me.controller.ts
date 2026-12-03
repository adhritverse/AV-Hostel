import { Request, Response, NextFunction } from 'express';
import { UserService } from '../services/user.service';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  RoleNotAssignedError,
  UserAccountInactiveError,
  UserNotProvisionedError,
} from '../../access-control/services/access-control.service';
import { RoleKey } from '../../../authorization/types';
import { UpdateProfileDto, SetActiveWorkspaceDto } from '../validation/me.validation';

export class MeController {
  /**
   * GET /api/v1/me
   * Retrieve current authenticated user profile and active role/workspace context.
   */
  public static async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clerkUserId = req.auth?.userId;
      if (!clerkUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const requestedRole = (req.headers['x-active-role'] as string | undefined)?.trim();

      let profile;
      try {
        profile = await UserService.getUserProfile(clerkUserId, requestedRole);
      } catch (error) {
        if (error instanceof UserNotProvisionedError) {
          // Reconcile or create user on first sign-in (SRS §10.1)
          await UserService.reconcileOrCreateUser(clerkUserId, req.auth?.claims);
          profile = await UserService.getUserProfile(clerkUserId, requestedRole);
        } else {
          throw error;
        }
      }

      sendSuccess(res, profile);
    } catch (error: any) {
      if (error?.code === 'IDENTITY_CONFLICT' || error?.name === 'IdentityConflictError') {
        sendError(res, 'IDENTITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof UserNotProvisionedError) {
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
      if (error instanceof UserAccountInactiveError) {
        sendError(res, 'USER_INACTIVE', error.message, 403);
        return;
      }
      if (error instanceof RoleNotAssignedError) {
        sendError(res, 'ROLE_NOT_ASSIGNED', error.message, 403);
        return;
      }
      next(error);
    }

  }

  /**
   * PATCH /api/v1/me
   * Update permitted application-managed profile fields (displayName, phone, avatarAssetId).
   */
  public static async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clerkUserId = req.auth?.userId;
      if (!clerkUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const updateData = req.body as UpdateProfileDto;
      const updatedUser = await UserService.updateUserProfile(clerkUserId, updateData);

      sendSuccess(res, {
        message: 'Profile updated successfully.',
        user: updatedUser,
      });
    } catch (error) {
      if (error instanceof UserNotProvisionedError) {
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
      if (error instanceof UserAccountInactiveError) {
        sendError(res, 'USER_INACTIVE', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/me/workspaces
   * Retrieve all available role and property workspace assignments for workspace selection.
   */
  public static async getWorkspaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clerkUserId = req.auth?.userId;
      if (!clerkUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const requestedRole = (req.headers['x-active-role'] as string | undefined)?.trim();
      const workspaces = await UserService.getUserWorkspaces(clerkUserId, requestedRole);

      sendSuccess(res, workspaces);
    } catch (error) {
      if (error instanceof UserNotProvisionedError) {
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
      if (error instanceof UserAccountInactiveError) {
        sendError(res, 'USER_INACTIVE', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/v1/me/active-workspace
   * Set and validate the active workspace context (SRS §7.2).
   */
  public static async setActiveWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clerkUserId = req.auth?.userId;
      if (!clerkUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const { roleKey } = req.body as SetActiveWorkspaceDto;
      const result = await UserService.setActiveWorkspace(clerkUserId, roleKey as RoleKey);

      sendSuccess(res, result);
    } catch (error: any) {
      if (error?.code === 'IDENTITY_CONFLICT' || error?.name === 'IdentityConflictError') {
        sendError(res, 'IDENTITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof UserNotProvisionedError) {
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
      if (error instanceof UserAccountInactiveError) {
        sendError(res, 'USER_INACTIVE', error.message, 403);
        return;
      }
      if (error instanceof RoleNotAssignedError) {
        sendError(res, 'ROLE_NOT_ASSIGNED', error.message, 403);
        return;
      }
      next(error);
    }

  }

  /**
   * POST /api/v1/me/reconcile-invitation
   * Retry/reconcile pending or failed delegation invitation for the authenticated verified user.
   */
  public static async reconcileInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clerkUserId = req.auth?.userId;
      if (!clerkUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const result = await UserService.retryPendingInvitation(clerkUserId, req.auth?.claims);
      sendSuccess(res, result);
    } catch (error: any) {
      if (error?.code === 'IDENTITY_CONFLICT' || error?.name === 'IdentityConflictError') {
        sendError(res, 'IDENTITY_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof UserNotProvisionedError) {
        sendError(res, 'USER_NOT_PROVISIONED', error.message, 403);
        return;
      }
      if (error instanceof UserAccountInactiveError) {
        sendError(res, 'USER_INACTIVE', error.message, 403);
        return;
      }
      if (error?.name === 'DelegationForbiddenError' || error?.name === 'DelegationScopeError') {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }
}
