import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const moveOutRequestIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Move-Out Request ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Move-Out Request ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export const createMoveOutRequestSchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }).optional(),
    requestedExitDate: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .refine(
        (val) => {
          const date = new Date(val);
          return !isNaN(date.getTime());
        },
        { message: 'Valid requestedExitDate is required' }
      ),
    reason: z.string().min(5).max(500).trim(),
    bankDetailsForRefund: z
      .object({
        accountNumber: z.string().min(5).max(30).trim(),
        ifscCode: z.string().min(4).max(15).trim(),
        accountHolderName: z.string().min(2).max(100).trim(),
        bankName: z.string().min(2).max(100).trim().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const reviewMoveOutRequestSchema = z
  .object({
    action: z.enum(['approve', 'reject', 'complete', 'cancel']),
    reviewNotes: z.string().max(500).trim().optional(),
    settlementRef: z.string().max(100).trim().optional(),
  })
  .strict();

export const queryMoveOutRequestsSchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['submitted', 'under_review', 'approved', 'rejected', 'completed', 'cancelled']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
