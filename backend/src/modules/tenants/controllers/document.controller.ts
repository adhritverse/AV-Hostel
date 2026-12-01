import { Request, Response, NextFunction } from 'express';
import {
  DocumentService,
  DocumentNotFoundError,
  UnauthorizedDocumentAccessError,
  InvalidDocumentPayloadError,
  DuplicateDocumentError,
} from '../services/document.service';
import {
  AttachTenantDocumentDto,
  UploadSignatureRequestDto,
  DocumentIdParamDto,
  AssetAccessParamDto,
  VerifyTenantDocumentDto,
} from '../validation/document.validation';
import { sendSuccess, sendError } from '../../../shared/response';

export class DocumentController {
  /**
   * POST /api/v1/tenants/:id/documents/upload-auth
   * Generate upload signature for tenant document (SRS Table 24).
   */
  public static async getTenantDocumentUploadAuth(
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

      const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const uploadAuth = await DocumentService.generateTenantDocumentUploadAuth(tenantId, userContext);

      sendSuccess(
        res,
        {
          message: 'Document upload authorization generated successfully.',
          uploadAuth,
        },
        200
      );
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof InvalidDocumentPayloadError) {
        sendError(res, 'INVALID_DOCUMENT_PAYLOAD', error.message, 400);
        return;
      }

      if (error instanceof DuplicateDocumentError) {
        sendError(res, 'DUPLICATE_DOCUMENT', error.message, 409);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/tenants/:id/documents
   * Attach uploaded document reference to tenant record (SRS §7.7).
   */
  public static async attachTenantDocument(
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

      const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const dto = (req.validated?.body || req.body) as AttachTenantDocumentDto;

      const document = await DocumentService.attachTenantDocument(tenantId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Document reference attached successfully.',
          document,
        },
        201
      );
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof InvalidDocumentPayloadError) {
        sendError(res, 'INVALID_DOCUMENT_PAYLOAD', error.message, 400);
        return;
      }

      if (error instanceof DuplicateDocumentError) {
        sendError(res, 'DUPLICATE_DOCUMENT', error.message, 409);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/tenants/:id/documents
   * List documents attached to tenant record (SRS §10.2).
   */
  public static async listTenantDocuments(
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

      const tenantId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const documents = await DocumentService.listTenantDocuments(tenantId, userContext);

      sendSuccess(res, documents, 200);
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'TENANT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof InvalidDocumentPayloadError) {
        sendError(res, 'INVALID_DOCUMENT_PAYLOAD', error.message, 400);
        return;
      }

      if (error instanceof DuplicateDocumentError) {
        sendError(res, 'DUPLICATE_DOCUMENT', error.message, 409);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/tenants/:id/documents/:docId/access
   * Issue short-lived signed access URL for private tenant document (SRS Table 24).
   */
  public static async getTenantDocumentAccess(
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

      const params = (req.validated?.params || req.params) as DocumentIdParamDto;
      const tenantId = Array.isArray(params.id) ? params.id[0] : params.id;
      const docId = Array.isArray(params.docId) ? params.docId[0] : params.docId;

      const accessResult = await DocumentService.getTenantDocumentAccess(tenantId, docId, userContext);

      sendSuccess(res, accessResult, 200);
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'DOCUMENT_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }

  /**
   * DELETE /api/v1/tenants/:id/documents/:docId
   * Soft-delete a tenant document reference.
   */
  public static async deleteTenantDocument(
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

      const params = (req.validated?.params || req.params) as DocumentIdParamDto;
      const tenantId = Array.isArray(params.id) ? params.id[0] : params.id;
      const docId = Array.isArray(params.docId) ? params.docId[0] : params.docId;

      await DocumentService.deleteTenantDocument(tenantId, docId, userContext);

      sendSuccess(
        res,
        {
          message: 'Document reference removed successfully.',
        },
        200
      );
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'DOCUMENT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * PATCH /api/v1/tenants/:id/documents/:docId/verify
   * Approve or reject a submitted tenant document (Owner / Warden / Super Admin).
   */
  public static async verifyTenantDocument(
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

      const params = (req.validated?.params || req.params) as DocumentIdParamDto;
      const tenantId = Array.isArray(params.id) ? params.id[0] : params.id;
      const docId = Array.isArray(params.docId) ? params.docId[0] : params.docId;
      const dto = (req.validated?.body || req.body) as VerifyTenantDocumentDto;

      const document = await DocumentService.verifyTenantDocument(
        tenantId,
        docId,
        dto,
        userContext
      );

      sendSuccess(
        res,
        {
          message:
            dto.status === 'verified'
              ? 'Document verified successfully.'
              : 'Document rejected with feedback.',
          document,
        },
        200
      );
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'DOCUMENT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/uploads/signature
   * Generic Cloudinary signed upload parameters generator (SRS Table 24).
   */
  public static async getUploadSignature(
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

      const dto = (req.validated?.body || req.body) as UploadSignatureRequestDto;
      const uploadAuth = await DocumentService.generateGenericUploadSignature(dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Upload signature generated successfully.',
          uploadAuth,
        },
        200
      );
    } catch (error) {
      if (error instanceof UnauthorizedDocumentAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/files/:assetId/access
   * Generic short-lived signed access URL for private files (SRS Table 24).
   */
  public static async getFileAssetAccess(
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

      const params = (req.validated?.params || req.params) as AssetAccessParamDto;
      const assetId = Array.isArray(params.assetId) ? params.assetId[0] : params.assetId;

      const accessResult = await DocumentService.getFileAssetAccess(assetId, userContext);

      sendSuccess(res, accessResult, 200);
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        sendError(res, 'FILE_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }
}
