import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const agreementIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Agreement ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Agreement ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type AgreementIdParamDto = z.infer<typeof agreementIdParamSchema>;

export const createAgreementSchema = z
  .object({
    tenantId: z
      .string({ error: 'Tenant ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' }),
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    allocationId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Allocation ID format.' })
      .optional(),
    startDate: z
      .string({ error: 'Start date is required.' })
      .datetime({ message: 'Start date must be a valid ISO 8601 date string.' }),
    endDate: z
      .string({ error: 'End date is required.' })
      .datetime({ message: 'End date must be a valid ISO 8601 date string.' }),
    documentAssetId: z.string().trim().max(255).optional(),
    termsSummary: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine(
    (data) => {
      const start = new Date(data.startDate).getTime();
      const end = new Date(data.endDate).getTime();
      return end > start;
    },
    {
      message: 'endDate must be strictly after startDate.',
      path: ['endDate'],
    }
  );

export type CreateAgreementDto = z.infer<typeof createAgreementSchema>;

export const updateAgreementSchema = z
  .object({
    termsSummary: z.string().trim().max(2000).optional(),
    endDate: z.string().datetime().optional(),
    allocationId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['draft', 'active', 'expired', 'terminated']).optional(),
  })
  .strict();

export type UpdateAgreementDto = z.infer<typeof updateAgreementSchema>;

export const terminateAgreementSchema = z
  .object({
    reason: z
      .string({ error: 'Termination reason is required.' })
      .trim()
      .min(3, 'Termination reason must be at least 3 characters.')
      .max(1000, 'Termination reason cannot exceed 1000 characters.'),
  })
  .strict();

export type TerminateAgreementDto = z.infer<typeof terminateAgreementSchema>;

export const attachAgreementDocumentSchema = z
  .object({
    documentAssetId: z
      .string({ error: 'documentAssetId is required.' })
      .trim()
      .min(3, 'documentAssetId must be at least 3 characters.')
      .max(255, 'documentAssetId cannot exceed 255 characters.'),
  })
  .strict();

export type AttachAgreementDocumentDto = z.infer<typeof attachAgreementDocumentSchema>;

export const agreementQuerySchema = z
  .object({
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['draft', 'active', 'expired', 'terminated']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();

export type AgreementQueryDto = z.infer<typeof agreementQuerySchema>;
