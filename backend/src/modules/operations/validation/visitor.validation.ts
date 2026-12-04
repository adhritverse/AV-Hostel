import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const visitorIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Visitor ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Visitor ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export const createVisitorSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    tenantId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' })
      .optional()
      .or(z.literal('')),
    visitorName: z.string().min(2).max(100).trim(),
    purpose: z.string().min(2).max(255).trim(),
    contactNumber: z.string().trim().optional(),
    inAt: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .optional(),
  })
  .strict();

export const updateVisitorSchema = z
  .object({
    outAt: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .optional(),
    status: z.enum(['expected', 'checked_in', 'checked_out', 'rejected', 'cancelled']).optional(),
    purpose: z.string().min(2).max(255).trim().optional(),
    notes: z.string().max(500).trim().optional(),
  })
  .strict();

export const queryVisitorsSchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['expected', 'checked_in', 'checked_out', 'rejected', 'cancelled']).optional(),
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
