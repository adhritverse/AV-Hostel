import { Request, Response, NextFunction } from 'express';
import {
  DelegationService,
  DelegationConflictError,
  DelegationForbiddenError,
  DelegationNotFoundError,
  DelegationScopeError,
  DelegationValidationError,
} from '../services/delegation.service';
import { ClerkConfigurationError } from '../services/clerk-invitation.service';
import { TransactionRequiredError } from '../../../database/transaction';
import { DelegationAuditMetadata } from '../types';
import {
  AssignHostelOwnerDto,
  AssignWardenDto,
  CandidateSearchQueryDto,
  DelegationListQueryDto,
  EmailLookupQueryDto,
  InvitationListQueryDto,
  InviteHostelOwnerDto,
  InviteWardenDto,
  UpdateWardenPropertiesDto,
} from '../validation/delegation.validation';
import { sendError, sendSuccess } from '../../../shared/response';

function extractAuditMeta(req: Request): DelegationAuditMetadata {
  return {
    ip: req.ip,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
    requestId: typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'] : undefined,
  };
}

function handleDelegationError(res: Response, error: unknown, next: NextFunction): void {
  if (error instanceof DelegationValidationError) {
    sendError(res, 'VALIDATION_ERROR', error.message, 400);
    return;
  }
  if (error instanceof DelegationNotFoundError) {
    sendError(res, 'NOT_FOUND', error.message, 404);
    return;
  }
  if (error instanceof DelegationScopeError) {
    sendError(res, 'SCOPE_MISMATCH', error.message, 403);
    return;
  }
  if (error instanceof DelegationForbiddenError) {
    sendError(res, 'FORBIDDEN', error.message, 403);
    return;
  }
  if (error instanceof DelegationConflictError) {
    sendError(res, 'CONFLICT', error.message, 409);
    return;
  }
  if (error instanceof ClerkConfigurationError) {
    sendError(res, 'SERVICE_UNAVAILABLE', error.message, 503);
    return;
  }
  if (error instanceof TransactionRequiredError) {
    sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
    return;
  }
  next(error);
}

export class DelegationController {
  /**
   * GET /api/v1/delegation/owners/candidates
   */
  public static async searchOwnerCandidates(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as CandidateSearchQueryDto;
      const candidates = await DelegationService.searchCandidates({
        actorContext: req.userContext,
        targetType: 'owner',
        query,
      });
      sendSuccess(res, candidates);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/owners
   */
  public static async listCityOwners(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as DelegationListQueryDto;
      const result = await DelegationService.listCityHostelOwners(req.userContext, query);
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * POST /api/v1/delegation/owners
   */
  public static async assignHostelOwner(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as AssignHostelOwnerDto;
      const owner = await DelegationService.assignHostelOwner(
        req.userContext,
        dto,
        extractAuditMeta(req)
      );
      sendSuccess(
        res,
        {
          message: `Hostel Owner role assigned to ${owner.displayName}.`,
          owner,
        },
        201
      );
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/wardens/candidates
   */
  public static async searchWardenCandidates(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as CandidateSearchQueryDto;
      const candidates = await DelegationService.searchCandidates({
        actorContext: req.userContext,
        targetType: 'warden',
        query,
      });
      sendSuccess(res, candidates);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/wardens
   */
  public static async listOwnerWardens(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as DelegationListQueryDto;
      const result = await DelegationService.listOwnerWardens(req.userContext, query);
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * POST /api/v1/delegation/wardens
   */
  public static async assignWarden(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as AssignWardenDto;
      const warden = await DelegationService.assignWarden(
        req.userContext,
        dto,
        extractAuditMeta(req)
      );
      sendSuccess(
        res,
        {
          message: `Hostel Warden role assigned to ${warden.displayName}.`,
          warden,
        },
        201
      );
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * PATCH /api/v1/delegation/wardens/:userId
   */
  public static async updateWardenProperties(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const userId = Array.isArray(req.params.userId)
        ? req.params.userId[0]
        : req.params.userId;
      const dto = (req.validated?.body || req.body) as UpdateWardenPropertiesDto;
      const warden = await DelegationService.updateWardenProperties(
        req.userContext,
        userId,
        dto,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: `Updated hostel assignments for ${warden.displayName}.`,
        warden,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * DELETE /api/v1/delegation/wardens/:userId
   */
  public static async removeWarden(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const userId = Array.isArray(req.params.userId)
        ? req.params.userId[0]
        : req.params.userId;
      const result = await DelegationService.removeWarden(
        req.userContext,
        userId,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: 'Hostel Warden assignment revoked.',
        ...result,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/owners/lookup?email=...
   */
  public static async lookupOwnerCandidate(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as EmailLookupQueryDto;
      const result = await DelegationService.lookupCandidateByEmail({
        actorContext: req.userContext,
        targetType: 'owner',
        email: query.email,
      });
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * DELETE /api/v1/delegation/owners/:userId
   */
  public static async revokeHostelOwner(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const userId = Array.isArray(req.params.userId)
        ? req.params.userId[0]
        : req.params.userId;
      const result = await DelegationService.revokeHostelOwner(
        req.userContext,
        userId,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: 'Hostel Owner delegation revoked.',
        ...result,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * POST /api/v1/delegation/owners/invitations
   */
  public static async inviteHostelOwner(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as InviteHostelOwnerDto;
      const invitation = await DelegationService.inviteHostelOwner(
        req.userContext,
        dto,
        extractAuditMeta(req)
      );
      sendSuccess(
        res,
        {
          message: `Clerk invitation sent to ${invitation.email}.`,
          invitation,
        },
        201
      );
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/owners/invitations
   */
  public static async listOwnerInvitations(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as InvitationListQueryDto;
      const result = await DelegationService.listOwnerInvitations(req.userContext, query);
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * POST /api/v1/delegation/owners/invitations/:invitationId/resend
   */
  public static async resendOwnerInvitation(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const invitationId = Array.isArray(req.params.invitationId)
        ? req.params.invitationId[0]
        : req.params.invitationId;
      const invitation = await DelegationService.resendOwnerInvitation(
        req.userContext,
        invitationId,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: `Invitation resent to ${invitation.email}.`,
        invitation,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * DELETE /api/v1/delegation/owners/invitations/:invitationId
   */
  public static async revokeOwnerInvitation(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const invitationId = Array.isArray(req.params.invitationId)
        ? req.params.invitationId[0]
        : req.params.invitationId;
      const invitation = await DelegationService.revokeOwnerInvitation(
        req.userContext,
        invitationId,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: 'Hostel Owner invitation revoked.',
        invitation,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/wardens/lookup?email=...
   */
  public static async lookupWardenCandidate(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as EmailLookupQueryDto;
      const result = await DelegationService.lookupCandidateByEmail({
        actorContext: req.userContext,
        targetType: 'warden',
        email: query.email,
      });
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * POST /api/v1/delegation/wardens/invitations
   */
  public static async inviteWarden(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const dto = (req.validated?.body || req.body) as InviteWardenDto;
      const invitation = await DelegationService.inviteWarden(
        req.userContext,
        dto,
        extractAuditMeta(req)
      );
      sendSuccess(
        res,
        {
          message: `Warden invitation sent to ${invitation.email}.`,
          invitation,
        },
        201
      );
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * GET /api/v1/delegation/wardens/invitations
   */
  public static async listWardenInvitations(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const query = (req.validated?.query || req.query) as InvitationListQueryDto;
      const result = await DelegationService.listWardenInvitations(req.userContext, query);
      sendSuccess(res, result);
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }

  /**
   * DELETE /api/v1/delegation/wardens/invitations/:invitationId
   */
  public static async revokeWardenInvitation(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }
      const invitationId = Array.isArray(req.params.invitationId)
        ? req.params.invitationId[0]
        : req.params.invitationId;
      const invitation = await DelegationService.revokeWardenInvitation(
        req.userContext,
        invitationId,
        extractAuditMeta(req)
      );
      sendSuccess(res, {
        message: 'Warden invitation revoked.',
        invitation,
      });
    } catch (error) {
      handleDelegationError(res, error, next);
    }
  }
}
