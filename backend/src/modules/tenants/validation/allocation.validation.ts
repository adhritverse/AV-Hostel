import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const allocationIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Allocation ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Allocation ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type AllocationIdParamDto = z.infer<typeof allocationIdParamSchema>;

export const createAllocationSchema = z
  .object({
    tenantId: z
      .string({ error: 'Tenant ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' }),
    bedId: z
      .string({ error: 'Bed ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Bed ID format.' }),
    startDate: z
      .string({ error: 'Start date is required.' })
      .datetime({ message: 'Start date must be a valid ISO 8601 date string.' }),
    endDate: z
      .string()
      .datetime({ message: 'End date must be a valid ISO 8601 date string.' })
      .optional(),
    checkInAt: z
      .string()
      .datetime({ message: 'checkInAt must be a valid ISO 8601 date string.' })
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (!data.endDate) return true;
      const start = new Date(data.startDate).getTime();
      const end = new Date(data.endDate).getTime();
      return end > start;
    },
    {
      message: 'endDate must be strictly after startDate.',
      path: ['endDate'],
    }
  );

export type CreateAllocationDto = z.infer<typeof createAllocationSchema>;

export const transferAllocationSchema = z
  .object({
    newBedId: z
      .string({ error: 'New Bed ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid New Bed ID format.' }),
    transferDate: z
      .string()
      .datetime({ message: 'transferDate must be a valid ISO 8601 date string.' })
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type TransferAllocationDto = z.infer<typeof transferAllocationSchema>;

export const endAllocationSchema = z
  .object({
    checkOutAt: z
      .string()
      .datetime({ message: 'checkOutAt must be a valid ISO 8601 date string.' })
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type EndAllocationDto = z.infer<typeof endAllocationSchema>;

export const allocationQuerySchema = z
  .object({
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    bedId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['active', 'transferred', 'completed', 'cancelled']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();

export type AllocationQueryDto = z.infer<typeof allocationQuerySchema>;
