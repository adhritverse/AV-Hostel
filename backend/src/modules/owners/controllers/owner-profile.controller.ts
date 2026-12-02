import { Request, Response, NextFunction } from 'express';
import {
  OwnerProfileService,
  OwnerProfileNotFoundError,
  OwnerProfileAlreadyExistsError,
  UnauthorizedOwnerRoleError,
  OwnerKycValidationError,
  OwnerDocumentOwnershipError,
  OwnerScopeForbiddenError,
  OwnerKycConflictError,
} from '../services/owner-profile.service';
import { sendSuccess, sendError } from '../../../shared/response';
import { TransactionRequiredError } from '../../../database/transaction';
import { generateUploadSignature } from '../../../services/cloudinary.service';
import { CreateOwnerProfileDto, UpdateOwnerProfileDto } from '../validation/owner.validation';

export class OwnerProfileController {
  /**
   * GET /api/v1/owner/profile
   * Retrieve current Owner's profile and onboarding state.
   */
  public static async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.userContext?.internalUserId;
      if (!userId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const profile = await OwnerProfileService.getProfile(userId);
      sendSuccess(res, profile);
    } catch (error) {
      if (error instanceof OwnerProfileNotFoundError) {
        sendError(res, 'OWNER_PROFILE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof OwnerKycValidationError) {
        sendError(res, 'KYC_VALIDATION_ERROR', error.message, error.statusCode, {
          issues: error.issues,
        });
        return;
      }
      if (error instanceof OwnerDocumentOwnershipError) {
        sendError(res, 'DOCUMENT_OWNERSHIP_ERROR', error.message, error.statusCode);
        return;
      }
      if (error instanceof OwnerScopeForbiddenError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      if (error instanceof OwnerKycConflictError) {
        sendError(res, 'OWNER_KYC_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/v1/owner/profile
   * Initialize Owner profile for authenticated user.
   */
  public static async initializeProfile(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext || !userContext.internalUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const dto = (req.validated?.body || req.body) as CreateOwnerProfileDto;
      const profile = await OwnerProfileService.initializeProfile(
        userContext.internalUserId,
        dto,
        userContext
      );

      sendSuccess(
        res,
        {
          message: 'Owner profile initialized successfully.',
          profile,
        },
        201
      );
    } catch (error) {
      if (error instanceof OwnerProfileAlreadyExistsError) {
        sendError(res, 'OWNER_PROFILE_EXISTS', error.message, 409);
        return;
      }

      if (error instanceof UnauthorizedOwnerRoleError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof OwnerKycValidationError) {
        sendError(res, 'KYC_VALIDATION_ERROR', error.message, error.statusCode, {
          issues: error.issues,
        });
        return;
      }

      if (error instanceof OwnerDocumentOwnershipError) {
        sendError(res, 'DOCUMENT_OWNERSHIP_ERROR', error.message, error.statusCode);
        return;
      }
      if (error instanceof OwnerScopeForbiddenError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * PATCH /api/v1/owner/profile
   * Update permitted fields of the authenticated Owner's profile.
   */
  public static async updateProfile(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userId = req.userContext?.internalUserId;
      if (!userId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const dto = (req.validated?.body || req.body) as UpdateOwnerProfileDto;
      const profile = await OwnerProfileService.updateProfile(userId, dto);

      sendSuccess(res, {
        message: 'Owner profile updated successfully.',
        profile,
      });
    } catch (error) {
      if (error instanceof OwnerProfileNotFoundError) {
        sendError(res, 'OWNER_PROFILE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof OwnerKycValidationError) {
        sendError(res, 'KYC_VALIDATION_ERROR', error.message, error.statusCode, {
          issues: error.issues,
        });
        return;
      }
      if (error instanceof OwnerDocumentOwnershipError) {
        sendError(res, 'DOCUMENT_OWNERSHIP_ERROR', error.message, error.statusCode);
        return;
      }
      if (error instanceof OwnerScopeForbiddenError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      if (error instanceof OwnerKycConflictError) {
        sendError(res, 'OWNER_KYC_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/owner/onboarding/status
   * Retrieve the current onboarding state of the authenticated Owner.
   */
  public static async getOnboardingStatus(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userId = req.userContext?.internalUserId;
      if (!userId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const status = await OwnerProfileService.getOnboardingStatus(userId);
      sendSuccess(res, status);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/owner/onboarding/queue
   * List owner profiles in the onboarding & KYC review queue (SRS §4.2, §4.3).
   * Accessible by Super Admin and Platform Manager within authorized scope.
   */
  public static async listOnboardingQueue(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const query = {
        status: req.query.status as string | undefined,
        search: req.query.search as string | undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      };

      const result = await OwnerProfileService.listOnboardingQueue(userContext, query);
      sendSuccess(res, result.items, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/owner/onboarding/:ownerProfileId/review
   * Issue an authoritative verification decision on an owner's KYC profile.
   */
  public static async reviewOwnerKyc(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const profileId = Array.isArray(req.params.ownerProfileId)
        ? req.params.ownerProfileId[0]
        : req.params.ownerProfileId;

      const { status, reason } = req.body || {};
      if (!status || !['verified', 'rejected', 'pending'].includes(status)) {
        sendError(res, 'VALIDATION_ERROR', 'Valid status ("verified", "rejected", "pending") is required.', 400);
        return;
      }

      const updated = await OwnerProfileService.reviewOwnerKyc(
        profileId,
        status as 'verified' | 'rejected' | 'pending',
        reason,
        userContext
      );

      sendSuccess(res, {
        message: `Owner KYC status updated to ${status}.`,
        profile: updated,
      });
    } catch (error) {
      if (error instanceof OwnerProfileNotFoundError) {
        sendError(res, 'OWNER_PROFILE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof OwnerKycValidationError) {
        sendError(res, 'KYC_VALIDATION_ERROR', error.message, error.statusCode, {
          issues: error.issues,
        });
        return;
      }
      if (error instanceof OwnerDocumentOwnershipError) {
        sendError(res, 'DOCUMENT_OWNERSHIP_ERROR', error.message, error.statusCode);
        return;
      }
      if (error instanceof OwnerScopeForbiddenError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      if (error instanceof OwnerKycConflictError) {
        sendError(res, 'OWNER_KYC_CONFLICT', error.message, 409);
        return;
      }
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/v1/owner/kyc/upload-signature
   * Issue signed Cloudinary upload parameters with server-derived ownership metadata.
   */
  public static async getKycUploadSignature(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const ownerUserId = req.userContext?.internalUserId;
      if (!ownerUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const resourceType = mimeType === 'application/pdf' ? 'raw' : 'image';

      const uploadAuth = generateUploadSignature({
        folder: `av-hostel/owners/${ownerUserId}/kyc`,
        resourceType,
        accessMode: 'authenticated',
        context: `ownerUserId=${ownerUserId}`,
        tags: ['owner_kyc', `owner:${ownerUserId}`],
        allowedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
      });

      sendSuccess(res, { uploadAuth });
    } catch (error) {
      next(error);
    }
  }
}
