import { Request, Response, NextFunction } from 'express';
import {
  ListingService,
  PropertyNotReadyError,
  InvalidListingStateError,
} from '../services/listing.service';
import {
  PropertyNotFoundError,
  UnauthorizedPropertyAccessError,
  InvalidPropertyWorkflowStateError,
  OwnerKycNotVerifiedError,
} from '../services/property.service';
import { sendSuccess, sendError } from '../../../shared/response';
import { TransactionRequiredError } from '../../../database/transaction';

export class ListingController {
  /**
   * GET /api/v1/properties/:propertyId/readiness
   * Evaluates and returns listing readiness checklist and publishing eligibility (SRS §4.4, §6.4, §7.4).
   */
  public static async getReadiness(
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

      const propertyId = Array.isArray(req.params.propertyId)
        ? req.params.propertyId[0]
        : req.params.propertyId;

      const readiness = await ListingService.evaluateReadiness(propertyId, userContext);
      sendSuccess(res, readiness, 200);
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedPropertyAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/properties/:propertyId/preview
   * Returns a sanitized listing preview for the authenticated Owner (SRS §4.4, §6.4, §7.4).
   * Strips all private KYC documents and sensitive internal tokens.
   */
  public static async getPreview(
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

      const propertyId = Array.isArray(req.params.propertyId)
        ? req.params.propertyId[0]
        : req.params.propertyId;

      const preview = await ListingService.getListingPreview(propertyId, userContext);
      sendSuccess(res, preview, 200);
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedPropertyAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:propertyId/publish
   * Publishes an eligible verified property, transitioning draft -> active atomically (SRS §4.4, §4.7, §7.4).
   * Does NOT alter verification status.
   */
  public static async publishProperty(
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

      const propertyId = Array.isArray(req.params.propertyId)
        ? req.params.propertyId[0]
        : req.params.propertyId;

      const property = await ListingService.publishListing(propertyId, userContext);
      sendSuccess(
        res,
        {
          message: 'Property published successfully.',
          property,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedPropertyAccessError) {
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

      if (error instanceof InvalidListingStateError) {
        sendError(res, 'INVALID_LISTING_STATE', error.message, 400);
        return;
      }

      if (error instanceof PropertyNotReadyError) {
        sendError(res, 'PROPERTY_NOT_READY', error.message, 400);
        return;
      }

      next(error);
    }
  }
}
