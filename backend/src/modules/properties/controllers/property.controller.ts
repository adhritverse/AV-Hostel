import { Request, Response, NextFunction } from 'express';
import {
  PropertyService,
  PropertyNotFoundError,
  UnauthorizedPropertyAccessError,
  InvalidPropertyWorkflowStateError,
  OwnerKycNotVerifiedError,
  MediaNotFoundError,
  InvalidAssetReferenceError,
  PropertyHasActiveDependenciesError,
} from '../services/property.service';
import { sendSuccess, sendError } from '../../../shared/response';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  PropertyUploadAuthDto,
  AddPropertyMediaDto,
} from '../validation/property.validation';

export class PropertyController {
  /**
   * POST /api/v1/properties
   * Create a new property draft under the authenticated Owner (SRS §4.4, §7.4).
   */
  public static async createProperty(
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

      const dto = (req.validated?.body || req.body) as CreatePropertyDto;
      const property = await PropertyService.createProperty(ownerUserId, dto);

      sendSuccess(
        res,
        {
          message: 'Property draft created successfully.',
          property,
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties
   * List properties visible within the caller's authorized scope (SRS §5.3, §7.4).
   */
  public static async listProperties(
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

      const query = (req.validated?.query || req.query) as PropertyQueryDto;
      const result = await PropertyService.listProperties(userContext, query);

      sendSuccess(res, result.properties, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/:propertyId
   * Retrieve property details with ownership and scope enforcement (SRS §5.3, §7.4).
   */
  public static async getProperty(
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

      const property = await PropertyService.getPropertyById(propertyId, userContext);
      sendSuccess(res, property);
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
   * PATCH /api/v1/properties/:propertyId
   * Update editable fields of a property draft (SRS §4.4, §7.4).
   */
  public static async updateProperty(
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

      const dto = (req.validated?.body || req.body) as UpdatePropertyDto;
      const updated = await PropertyService.updateProperty(propertyId, dto, userContext);

      sendSuccess(res, {
        message: 'Property updated successfully.',
        property: updated,
      });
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
   * POST /api/v1/properties/:propertyId/media/upload-auth
   * Generate short-lived signed upload authorization parameters for Cloudinary direct upload (SRS §7.7).
   */
  public static async getMediaUploadAuth(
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

      const body = (req.validated?.body || req.body) as PropertyUploadAuthDto;
      const signatureResult = await PropertyService.generateMediaUploadAuth(
        propertyId,
        body.category,
        userContext
      );

      sendSuccess(
        res,
        {
          message: 'Upload authorization generated successfully.',
          uploadAuth: signatureResult,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:propertyId/media
   * Attach a new media reference to an owned property (SRS §7.4, §9).
   */
  public static async addMedia(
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

      const dto = (req.validated?.body || req.body) as AddPropertyMediaDto;
      const property = await PropertyService.addMediaReference(propertyId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Media reference attached successfully.',
          property,
        },
        201
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidAssetReferenceError) {
        sendError(res, 'INVALID_ASSET_REFERENCE', error.message, 400);
        return;
      }

      next(error);
    }
  }

  /**
   * DELETE /api/v1/properties/:propertyId/media/:mediaId
   * Remove a media reference from an owned property.
   */
  public static async removeMedia(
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
      const mediaId = Array.isArray(req.params.mediaId)
        ? req.params.mediaId[0]
        : req.params.mediaId;

      const property = await PropertyService.removeMediaReference(
        propertyId,
        mediaId,
        userContext
      );

      sendSuccess(
        res,
        {
          message: 'Media reference removed successfully.',
          property,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof MediaNotFoundError) {
        sendError(res, 'MEDIA_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:propertyId/submit
   * Submit an eligible property for verification (SRS §4.4, §4.7, §7.4).
   */
  public static async submitProperty(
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

      const property = await PropertyService.submitPropertyForVerification(
        propertyId,
        userContext
      );

      sendSuccess(
        res,
        {
          message: 'Property submitted for verification successfully.',
          property,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof OwnerKycNotVerifiedError) {
        sendError(res, 'OWNER_KYC_NOT_VERIFIED', error.message, 403, {
          kycStatus: error.kycStatus,
        });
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
   * DELETE /api/v1/properties/:propertyId
   * Permanently archive/delete a property and enqueue eligible Cloudinary asset cleanup.
   */
  public static async deleteProperty(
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

      const result = await PropertyService.deleteProperty(propertyId, userContext);

      sendSuccess(
        res,
        {
          message: 'Property deleted successfully.',
          ...result,
        },
        200
      );
    } catch (error) {
      if (error instanceof PropertyNotFoundError) {
        sendError(res, 'PROPERTY_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof PropertyHasActiveDependenciesError) {
        sendError(res, 'PROPERTY_HAS_ACTIVE_DEPENDENCIES', error.message, 409);
        return;
      }

      next(error);
    }
  }
}
