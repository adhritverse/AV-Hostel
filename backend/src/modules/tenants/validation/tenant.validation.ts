import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const tenantIdParamSchema = z
  .object({
    id: z
      .string({ required_error: 'Tenant ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type TenantIdParamDto = z.infer<typeof tenantIdParamSchema>;

export const createTenantSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    userId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid User ID format.' })
      .optional(),
    bookingId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Booking ID format.' })
      .optional(),
    profileSnapshot: z
      .object({
        fullName: z
          .string({ required_error: 'Full name is required in profile snapshot.' })
          .trim()
          .min(1, 'Full name cannot be empty.')
          .max(150, 'Full name cannot exceed 150 characters.'),
        email: z
          .string({ required_error: 'Email is required in profile snapshot.' })
          .trim()
          .email('Invalid email address format.')
          .max(254),
        phone: z.string().trim().max(30).optional(),
        idProofType: z.string().trim().max(50).optional(),
        idProofNumber: z.string().trim().max(100).optional(),
      })
      .strict(),
    emergencyContact: z
      .object({
        name: z.string().trim().max(150).optional(),
        relationship: z.string().trim().max(50).optional(),
        phone: z.string().trim().max(30).optional(),
      })
      .strict()
      .optional(),
    moveInDate: z.string().datetime({ message: 'moveInDate must be a valid ISO 8601 string.' }).optional(),
    expectedMoveOutDate: z.string().datetime({ message: 'expectedMoveOutDate must be a valid ISO 8601 string.' }).optional(),
    actualMoveOutDate: z.string().datetime({ message: 'actualMoveOutDate must be a valid ISO 8601 string.' }).optional(),
    status: z.enum(['active', 'inactive', 'pending', 'moved_out']).default('active').optional(),
  })
  .strict();

export type CreateTenantDto = z.infer<typeof createTenantSchema>;

export const updateTenantSchema = z
  .object({
    profileSnapshot: z
      .object({
        fullName: z.string().trim().min(1).max(150).optional(),
        email: z.string().trim().email().max(254).optional(),
        phone: z.string().trim().max(30).optional(),
        idProofType: z.string().trim().max(50).optional(),
        idProofNumber: z.string().trim().max(100).optional(),
      })
      .strict()
      .optional(),
    emergencyContact: z
      .object({
        name: z.string().trim().max(150).optional(),
        relationship: z.string().trim().max(50).optional(),
        phone: z.string().trim().max(30).optional(),
      })
      .strict()
      .optional(),
    moveInDate: z.string().datetime({ message: 'moveInDate must be a valid ISO 8601 string.' }).optional(),
    expectedMoveOutDate: z.string().datetime({ message: 'expectedMoveOutDate must be a valid ISO 8601 string.' }).optional(),
    actualMoveOutDate: z.string().datetime({ message: 'actualMoveOutDate must be a valid ISO 8601 string.' }).optional(),
    status: z.enum(['active', 'inactive', 'pending', 'moved_out']).optional(),
  })
  .strict();

export type UpdateTenantDto = z.infer<typeof updateTenantSchema>;

export const tenantQuerySchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['active', 'inactive', 'pending', 'moved_out']).optional(),
    search: z.string().trim().max(100).optional(),
    withoutActiveAllocation: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((val) => val === true || val === 'true')
      .optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();

export type TenantQueryDto = z.infer<typeof tenantQuerySchema>;
