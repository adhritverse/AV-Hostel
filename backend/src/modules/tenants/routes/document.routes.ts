import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { uploadRateLimiter } from '../../../middleware/rateLimiter';
import { DocumentController } from '../controllers/document.controller';
import {
  uploadSignatureRequestSchema,
  assetAccessParamSchema,
} from '../validation/document.validation';

export const uploadRouter = Router();

uploadRouter.use(uploadRateLimiter);
uploadRouter.use(requireAuth);
uploadRouter.use(loadUserContextMiddleware);

// POST /api/v1/uploads/signature - Create restricted Cloudinary signed upload parameters (SRS Table 24)
uploadRouter.post(
  '/signature',
  validate({ body: uploadSignatureRequestSchema }),
  DocumentController.getUploadSignature
);

export const fileAccessRouter = Router();

fileAccessRouter.use(uploadRateLimiter);
fileAccessRouter.use(requireAuth);

fileAccessRouter.use(loadUserContextMiddleware);

// GET /api/v1/files/:assetId/access - Issue short-lived signed/private access URL (SRS Table 24)
fileAccessRouter.get(
  '/:assetId/access',
  validate({ params: assetAccessParamSchema }),
  DocumentController.getFileAssetAccess
);
