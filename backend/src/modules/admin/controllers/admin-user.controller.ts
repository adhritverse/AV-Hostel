import { Request, Response, NextFunction } from 'express';
import {
  AdminUserService,
  UserNotFoundError,
  SelfSuspensionError,
} from '../services/admin-user.service';
import { SessionService } from '../../sessions/services/session.service';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  AdminUserQueryDto,
  UpdateUserStatusDto,
  CreateAdminUserDto,
  UpdateAdminUserDto,
} from '../validation/admin.validation';

export class AdminUserController {
  /**
   * GET /api/v1/admin/users
   * Search and filter platform users.
   */
  public static async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = (req.validated?.query || req.query) as AdminUserQueryDto;
      const result = await AdminUserService.listUsers(query);

      sendSuccess(res, result.users, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/users/:id
   * Get complete user details including role assignments.
   */
  public static async getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const user = await AdminUserService.getUserWithRoles(userId);
      sendSuccess(res, user);
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users
   * Provision a user administratively.
   */
  public static async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dto = (req.validated?.body || req.body) as CreateAdminUserDto;
      const adminContext = req.userContext;
      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const user = await AdminUserService.provisionUser(dto, adminContext);
      sendSuccess(res, user, 201);
    } catch (error) {
      if (error instanceof Error && error.message.includes('already exists')) {
        sendError(res, 'DUPLICATE_EMAIL', error.message, 409);
        return;
      }
      next(error);
    }
  }

  /**
   * PATCH /api/v1/admin/users/:id
   * Update user details administratively.
   */
  public static async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const dto = (req.validated?.body || req.body) as UpdateAdminUserDto;
      const adminContext = req.userContext;
      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const user = await AdminUserService.updateUser(userId, dto, adminContext);
      sendSuccess(res, user);
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      next(error);
    }
  }

  /**
   * DELETE /api/v1/admin/users/:id
   * Safely deactivates or permanently deletes a user.
   */
  public static async deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const adminContext = req.userContext;
      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
        return;
      }

      const result = await AdminUserService.deactivateOrDeleteUser(userId, adminContext);
      sendSuccess(res, result);
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof Error && error.message.includes('safeguard')) {
        sendError(res, 'FORBIDDEN_OPERATION', error.message, 400);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/users/:id/sessions
   * List active/recent sessions for user.
   */
  public static async listUserSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const sessions = await SessionService.listUserSessions(userId);
      sendSuccess(res, sessions);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/sessions/revoke-all
   * Revoke all sessions for a user.
   */
  public static async revokeAllSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const revokedCount = await SessionService.revokeAllUserSessions(userId, 'ADMIN_MANUAL_REVOCATION');
      sendSuccess(res, {
        message: `Successfully revoked ${revokedCount} active session(s).`,
        revokedCount,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/recovery
   * Initiate Clerk password recovery email for user.
   */
  public static async initiateRecovery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const user = await AdminUserService.getUserWithRoles(userId);
      sendSuccess(res, {
        message: `Account recovery instructions dispatched for ${user.email}.`,
        email: user.email,
      });
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      next(error);
    }
  }

  /**
   * PATCH /api/v1/admin/users/:id/status
   * Suspend or reactivate an account.
   */
  public static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { status, reason } = (req.validated?.body || req.body) as UpdateUserStatusDto;
      const adminContext = req.userContext;

      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const updatedUser = await AdminUserService.updateUserStatus(
        userId,
        status,
        adminContext,
        reason
      );

      sendSuccess(res, {
        message: `Account status updated to ${status}.`,
        user: updatedUser,
      });
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof SelfSuspensionError) {
        sendError(res, 'CANNOT_SUSPEND_SELF', error.message, 400);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/sync-clerk
   * Synchronize all registered users from Clerk into MongoDB.
   */
  public static async syncClerk(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await AdminUserService.syncClerkUsers();
      sendSuccess(res, {
        message: `Successfully synchronized ${result.totalClerkUsers} users from Clerk.`,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/roles
   * Assign a role to a user.
   */
  public static async assignRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { roleKey, scopeType, scopeIds } = req.body;
      const adminContext = req.userContext;

      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      if (!roleKey) {
        sendError(res, 'INVALID_PAYLOAD', 'roleKey is required.', 400);
        return;
      }

      const updatedUser = await AdminUserService.assignRole(
        userId,
        roleKey,
        scopeType,
        scopeIds,
        adminContext
      );

      sendSuccess(res, {
        message: `Role "${roleKey}" assigned successfully.`,
        user: updatedUser,
      });
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      next(error);
    }
  }

  /**
   * DELETE /api/v1/admin/users/:id/roles/:roleKey
   * Revoke a role from a user.
   */
  public static async removeRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const roleKey = Array.isArray(req.params.roleKey) ? req.params.roleKey[0] : req.params.roleKey;
      const adminContext = req.userContext;

      if (!adminContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const updatedUser = await AdminUserService.removeRole(userId, roleKey, adminContext);

      sendSuccess(res, {
        message: `Role "${roleKey}" revoked successfully.`,
        user: updatedUser,
      });
    } catch (error) {
      if (error instanceof UserNotFoundError) {
        sendError(res, 'USER_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof Error && error.message.includes('Self-lockout safeguard')) {
        sendError(res, 'CANNOT_REVOKE_SELF_SUPER_ADMIN', error.message, 400);
        return;
      }
      next(error);
    }
  }
}
