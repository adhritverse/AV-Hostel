import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const verificationIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Verification property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type VerificationIdParamDto = z.infer<typeof verificationIdParamSchema>;

export const verificationQueueQuerySchema = z
  .object({
    page: z
      .union([z.string(), z.number()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === '') return 1;
        const num = typeof val === 'number' ? val : parseInt(val, 10);
        return isNaN(num) || num < 1 ? 1 : num;
      }),
    limit: z
      .union([z.string(), z.number()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === '') return 20;
        const num = typeof val === 'number' ? val : parseInt(val, 10);
        if (isNaN(num) || num < 1) return 20;
        return num > 100 ? 100 : num;
      }),
    status: z
      .enum(['submitted', 'under_review', 'changes_requested', 'verified', 'rejected'], {
        error: "status must be 'submitted', 'under_review', 'changes_requested', 'verified', or 'rejected'",
      })
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, 'City filter cannot exceed 100 characters')
      .optional(),
  })
  .strict();

export type VerificationQueueQueryDto = z.infer<typeof verificationQueueQuerySchema>;

export const verificationDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'request_changes'], {
      error: "decision must be one of: 'approve', 'reject', or 'request_changes'",
    }),
    reason: z
      .string()
      .trim()
      .max(1000, 'Decision reason cannot exceed 1000 characters')
      .optional(),
  })
  .strict();

export type VerificationDecisionDto = z.infer<typeof verificationDecisionSchema>;
