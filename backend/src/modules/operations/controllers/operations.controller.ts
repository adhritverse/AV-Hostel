import { Request, Response, NextFunction } from 'express';
import {
  VerificationOperationsService,
  PropertyNotFoundError,
  UnauthorizedReviewerError,
  InvalidPropertyWorkflowStateError,
} from '../services/operations.service';
import { OwnerKycNotVerifiedError } from '../../properties/services/property.service';
import { TransactionRequiredError } from '../../../database/transaction';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  VerificationQueueQueryDto,
  VerificationDecisionDto,
} from '../validation/operations.validation';

export class OperationsController {
  /**
   * GET /api/v1/operations/verifications
   * Retrieve verification queue visible within reviewer scope (SRS §4.3, §7.3).
   */
  public static async getVerificationQueue(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const query = (req.validated?.query || req.query) as VerificationQueueQueryDto;
      const result = await VerificationOperationsService.getVerificationQueue(userContext, query);

      sendSuccess(res, result.queue, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      if (error instanceof UnauthorizedReviewerError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/operations/verifications/:id
   * Retrieve property details, owner profile, and signed documents for verification review (SRS §4.3, §7.3).
   */
  public static async getVerificationReviewDetail(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const propertyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const detail = await VerificationOperationsService.getVerificationReviewDetail(
        propertyId,
        userContext
      );

      sendSuccess(res, detail, 200);
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedReviewerError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof OwnerKycNotVerifiedError) {
        sendError(res, 'OWNER_KYC_NOT_VERIFIED', error.message, 403, {
          kycStatus: error.kycStatus,
        });
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      if (error instanceof InvalidPropertyWorkflowStateError) {
        sendError(res, 'INVALID_WORKFLOW_STATE', error.message, 400);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/operations/verifications/:id/decision
   * Issue an authoritative verification decision on a property (SRS §4.3, §4.7, §7.3).
   */
  public static async makeVerificationDecision(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication and authorization context required.', 401);
        return;
      }

      const propertyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const dto = (req.validated?.body || req.body) as VerificationDecisionDto;

      const updated = await VerificationOperationsService.makeVerificationDecision(
        propertyId,
        dto,
        userContext
      );

      sendSuccess(
        res,
        {
          message: `Verification decision recorded: ${dto.decision}.`,
          reviewDetail: updated,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedReviewerError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof OwnerKycNotVerifiedError) {
        sendError(res, 'OWNER_KYC_NOT_VERIFIED', error.message, 403, {
          kycStatus: error.kycStatus,
        });
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      if (error instanceof InvalidPropertyWorkflowStateError) {
        sendError(res, 'INVALID_WORKFLOW_STATE', error.message, 400);
        return;
      }

      next(error);
    }
  }
}
