import { Request, Response, NextFunction } from 'express';
import {
  DelegationService,
  DelegationForbiddenError,
  DelegationNotFoundError,
  DelegationScopeError,
  DelegationValidationError,
} from '../services/delegation.service';
import { DelegationAuditMetadata } from '../types';
import {
  AssignHostelOwnerDto,
  AssignWardenDto,
  CandidateSearchQueryDto,
  DelegationListQueryDto,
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
}
