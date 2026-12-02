import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const ownerContactSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number format (expected E.164 or 8-15 digits)')
      .optional()
      .nullable(),
    alternatePhone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number format (expected E.164 or 8-15 digits)')
      .optional()
      .nullable(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Invalid email address format')
      .optional()
      .nullable(),
    address: z
      .string()
      .trim()
      .max(300, 'Address cannot exceed 300 characters')
      .optional()
      .nullable(),
    city: z
      .string()
      .trim()
      .max(100, 'City cannot exceed 100 characters')
      .optional()
      .nullable(),
    cityId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid cityId format')
      .optional()
      .nullable(),
    state: z
      .string()
      .trim()
      .max(100, 'State cannot exceed 100 characters')
      .optional()
      .nullable(),
    pincode: z
      .string()
      .trim()
      .regex(/^[0-9A-Za-z\s-]{3,10}$/, 'Invalid postal code/pincode format')
      .optional()
      .nullable(),
  })
  .strict({ message: 'Contact contains unrecognized fields' });

export type OwnerContactDto = z.infer<typeof ownerContactSchema>;

export const documentRefInputSchema = z
  .object({
    assetId: z
      .string({ required_error: 'assetId is required' })
      .trim()
      .min(1, 'assetId cannot be empty')
      .max(255, 'assetId cannot exceed 255 characters'),
    documentType: z
      .string({ required_error: 'documentType is required' })
      .trim()
      .min(1, 'documentType cannot be empty')
      .max(100, 'documentType cannot exceed 100 characters'),
    originalFilename: z
      .string()
      .trim()
      .max(255, 'originalFilename cannot exceed 255 characters')
      .optional(),
    resourceType: z.enum(['image', 'raw']).optional(),
    accessMode: z.enum(['public', 'authenticated']).optional(),
  })
  .strict({ message: 'Document reference contains unrecognized fields' });

export type DocumentRefInputDto = z.infer<typeof documentRefInputSchema>;

/**
 * Validation schema for POST /api/v1/owner/profile (Initialization)
 */
export const createOwnerProfileSchema = z
  .object({
    businessName: z
      .string({ required_error: 'businessName is required' })
      .trim()
      .min(2, 'businessName must be at least 2 characters')
      .max(150, 'businessName cannot exceed 150 characters'),
    contact: ownerContactSchema.optional(),
    documentRefs: z
      .array(documentRefInputSchema)
      .optional()
      .default([]),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreateOwnerProfileDto = z.infer<typeof createOwnerProfileSchema>;

/**
 * Validation schema for PATCH /api/v1/owner/profile (Update)
 */
export const updateOwnerProfileSchema = z
  .object({
    businessName: z
      .string()
      .trim()
      .min(2, 'businessName must be at least 2 characters')
      .max(150, 'businessName cannot exceed 150 characters')
      .optional(),
    contact: ownerContactSchema.optional(),
    documentRefs: z
      .array(documentRefInputSchema)
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine(
    (data) => {
      return (
        data.businessName !== undefined ||
        data.contact !== undefined ||
        data.documentRefs !== undefined
      );
    },
    { message: 'At least one field (businessName, contact, or documentRefs) must be provided for update' }
  );

export type UpdateOwnerProfileDto = z.infer<typeof updateOwnerProfileSchema>;
