import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const MAX_TENANT_DOCUMENT_BYTES = Number(
  process.env.MAX_DOCUMENT_SIZE_BYTES || 5 * 1024 * 1024
);

export const ALLOWED_TENANT_DOCUMENT_FORMATS = ['pdf', 'jpg', 'jpeg'] as const;
export const ALLOWED_TENANT_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg'] as const;

export const documentIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' }),
    docId: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Document ID format.' }),
  })
  .strict();

export type DocumentIdParamDto = z.infer<typeof documentIdParamSchema>;

export const attachTenantDocumentSchema = z
  .object({
    documentType: z.enum([
      'id_proof',
      'college_id',
      'admission_letter',
      'police_verification',
      'agreement',
      'other',
    ], { required_error: 'documentType is required.' }),
    cloudinaryPublicId: z
      .string({ required_error: 'cloudinaryPublicId is required.' })
      .trim()
      .min(3, 'cloudinaryPublicId must be at least 3 characters.')
      .max(255, 'cloudinaryPublicId cannot exceed 255 characters.'),
    originalFilename: z.string().trim().max(255).optional(),
    format: z.string().trim().max(20).optional(),
    sizeBytes: z
      .number()
      .int()
      .min(1, 'File cannot be empty.')
      .max(
        MAX_TENANT_DOCUMENT_BYTES,
        `File size cannot exceed ${Math.round(MAX_TENANT_DOCUMENT_BYTES / (1024 * 1024))} MB.`
      )
      .optional(),
    mimeType: z
      .enum(ALLOWED_TENANT_DOCUMENT_MIME_TYPES, {
        errorMap: () => ({ message: 'Only PDF (application/pdf) and JPEG (image/jpeg) MIME types are supported.' }),
      })
      .optional(),
  })
  .strict();

export type AttachTenantDocumentDto = z.infer<typeof attachTenantDocumentSchema>;

export const verifyTenantDocumentSchema = z
  .object({
    status: z.enum(['verified', 'rejected'], {
      required_error: 'Verification status is required.',
    }),
    rejectionReason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === 'rejected' && (!data.rejectionReason || data.rejectionReason.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'A rejection reason (at least 3 characters) is required when rejecting a document.',
      });
    }
  });

export type VerifyTenantDocumentDto = z.infer<typeof verifyTenantDocumentSchema>;

export const uploadSignatureRequestSchema = z
  .object({
    folder: z.string().trim().min(1, 'folder cannot be empty.').max(255),
    category: z.enum(['document', 'image', 'kyc', 'agreement']).default('document'),
    publicId: z.string().trim().max(255).optional(),
  })
  .strict();

export type UploadSignatureRequestDto = z.infer<typeof uploadSignatureRequestSchema>;

export const assetAccessParamSchema = z
  .object({
    assetId: z
      .string({ required_error: 'Asset ID is required.' })
      .trim()
      .min(3, 'Asset ID must be at least 3 characters.')
      .max(500),
  })
  .strict();

export type AssetAccessParamDto = z.infer<typeof assetAccessParamSchema>;
