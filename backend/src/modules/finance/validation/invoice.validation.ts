import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const invoiceIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Invoice ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Invoice ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type InvoiceIdParamDto = z.infer<typeof invoiceIdParamSchema>;

export const lineItemSchema = z
  .object({
    description: z
      .string({ error: 'Line item description is required.' })
      .trim()
      .min(1, 'Description cannot be empty.')
      .max(200, 'Description cannot exceed 200 characters.'),
    amountMinor: z
      .number({ error: 'Line item amountMinor is required.' })
      .int('amountMinor must be an integer.')
      .min(0, 'amountMinor cannot be negative.'),
    category: z
      .enum(['rent', 'maintenance', 'utility', 'deposit', 'other'])
      .default('rent')
      .optional(),
  })
  .strict();

export const createInvoiceSchema = z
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
    periodStart: z
      .string({ error: 'Period start date is required.' })
      .datetime({ message: 'Period start date must be a valid ISO datetime string.' }),
    periodEnd: z
      .string({ error: 'Period end date is required.' })
      .datetime({ message: 'Period end date must be a valid ISO datetime string.' }),
    dueDate: z
      .string({ error: 'Due date is required.' })
      .datetime({ message: 'Due date must be a valid ISO datetime string.' }),
    lineItems: z
      .array(lineItemSchema)
      .min(1, 'At least one line item is required.'),
    status: z
      .enum(['draft', 'issued'])
      .default('draft')
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(
    (data) => new Date(data.periodStart) < new Date(data.periodEnd),
    {
      message: 'periodStart must be before periodEnd.',
      path: ['periodStart'],
    }
  );

export type CreateInvoiceDto = z.infer<typeof createInvoiceSchema>;

export const updateInvoiceSchema = z
  .object({
    periodStart: z.string().datetime().optional(),
    periodEnd: z.string().datetime().optional(),
    dueDate: z.string().datetime().optional(),
    lineItems: z.array(lineItemSchema).min(1).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type UpdateInvoiceDto = z.infer<typeof updateInvoiceSchema>;

export const voidInvoiceSchema = z
  .object({
    voidReason: z
      .string({ error: 'Void reason is required.' })
      .trim()
      .min(3, 'Void reason must be at least 3 characters.')
      .max(500, 'Void reason cannot exceed 500 characters.'),
  })
  .strict();

export type VoidInvoiceDto = z.infer<typeof voidInvoiceSchema>;

export const invoiceQuerySchema = z
  .object({
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void']).optional(),
    dueDate: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type InvoiceQueryDto = z.infer<typeof invoiceQuerySchema>;
