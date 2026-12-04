import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const depositIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Deposit ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Deposit ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type DepositIdParamDto = z.infer<typeof depositIdParamSchema>;

export const createDepositSchema = z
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
    agreementId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Agreement ID format.' })
      .optional(),
    bookingId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Booking ID format.' })
      .optional(),
    amountMinor: z
      .number({ error: 'Deposit amountMinor is required.' })
      .int('amountMinor must be an integer.')
      .min(0, 'Deposit amountMinor cannot be negative.'),
    status: z
      .enum(['held'])
      .default('held')
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateDepositDto = z.infer<typeof createDepositSchema>;

export const depositDeductionItemSchema = z
  .object({
    reason: z
      .string({ error: 'Deduction reason is required.' })
      .trim()
      .min(3, 'Deduction reason must be at least 3 characters.')
      .max(500, 'Deduction reason cannot exceed 500 characters.'),
    amountMinor: z
      .number({ error: 'Deduction amountMinor is required.' })
      .int('amountMinor must be an integer.')
      .min(1, 'Deduction amountMinor must be at least 1 minor unit.'),
    evidenceAssetId: z.string().trim().optional(),
  })
  .strict();

export const recordDepositSettlementSchema = z
  .object({
    deductions: z.array(depositDeductionItemSchema).default([]),
    settlementNotes: z.string().trim().max(1000).optional(),
    action: z
      .enum(['settle', 'refund', 'forfeit'])
      .describe('Settlement action type')
      .default('settle'),
  })
  .strict();

export type RecordDepositSettlementDto = z.infer<typeof recordDepositSettlementSchema>;

export const depositQuerySchema = z
  .object({
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['held', 'partially_refunded', 'refunded', 'forfeited', 'settled']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type DepositQueryDto = z.infer<typeof depositQuerySchema>;
