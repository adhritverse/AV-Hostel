import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const paymentIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Payment ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Payment ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type PaymentIdParamDto = z.infer<typeof paymentIdParamSchema>;

export const recordManualPaymentSchema = z
  .object({
    amountMinor: z
      .number({ error: 'Payment amountMinor is required.' })
      .int('amountMinor must be an integer.')
      .min(1, 'Payment amountMinor must be at least 1 minor unit (1 paisa).'),
    mode: z
      .enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other'])
      .default('upi'),
    reference: z.string().trim().max(100).optional(),
    proofAssetId: z.string().trim().optional(),
    proofUrl: z.string().trim().url('Invalid URL format for proofUrl').optional(),
    paymentDate: z.string().datetime().optional(),
    notes: z.string().trim().max(1000).optional(),
    idempotencyKey: z.string().trim().max(100).optional(),
  })
  .strict();

export type RecordManualPaymentDto = z.infer<typeof recordManualPaymentSchema>;

export const verifyPaymentSchema = z
  .object({
    action: z.enum(['verify', 'reject'], {
      error: 'Verification action is required (verify or reject).',
    }),
    rejectionReason: z.string().trim().max(500).optional(),
    verificationNote: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.action === 'reject') {
        return Boolean(data.rejectionReason && data.rejectionReason.trim().length >= 3);
      }
      return true;
    },
    {
      message: 'rejectionReason is mandatory when rejecting a payment (minimum 3 characters).',
      path: ['rejectionReason'],
    }
  );

export type VerifyPaymentDto = z.infer<typeof verifyPaymentSchema>;

export const reversePaymentSchema = z
  .object({
    reversalReason: z
      .string({ error: 'Reversal reason is required.' })
      .trim()
      .min(3, 'Reversal reason must be at least 3 characters.')
      .max(500, 'Reversal reason cannot exceed 500 characters.'),
  })
  .strict();

export type ReversePaymentDto = z.infer<typeof reversePaymentSchema>;

export const paymentQuerySchema = z
  .object({
    invoiceId: z.string().regex(OBJECT_ID_REGEX).optional(),
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['pending', 'submitted', 'verified', 'rejected', 'reversed']).optional(),
    mode: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type PaymentQueryDto = z.infer<typeof paymentQuerySchema>;
