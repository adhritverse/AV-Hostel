import { z } from 'zod';
import { ROLE_KEYS } from '../../../authorization/types';

/**
 * Validation schema for PATCH /api/v1/me
 * Only permits application-managed profile fields (SRS §6.1, §7.2, §10.1).
 * Rejects protected fields (clerkUserId, email, status, roles, permissions) to prevent mass assignment.
 */
export const updateProfileSchema = z
  .object({
    displayName: z
      .string({ error: 'displayName must be a string' })
      .trim()
      .min(2, 'displayName must be at least 2 characters')
      .max(100, 'displayName cannot exceed 100 characters')
      .optional(),
    phone: z
      .string({ error: 'phone must be a string' })
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number format (expected E.164 or 8-15 digits)')
      .optional()
      .nullable(),
    avatarAssetId: z
      .string({ error: 'avatarAssetId must be a string' })
      .trim()
      .max(255, 'avatarAssetId cannot exceed 255 characters')
      .optional()
      .nullable(),
  })
  .strict()
  .refine(
    (data) => {
      const keys = Object.keys(data);
      return keys.length > 0;
    },
    { message: 'At least one field (displayName, phone, avatarAssetId) must be provided for update' }
  );

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

/**
 * Validation schema for POST /api/v1/me/active-workspace (SRS §7.2)
 */
export const setActiveWorkspaceSchema = z
  .object({
    roleKey: z.enum(
      Object.values(ROLE_KEYS) as [string, ...string[]],
      {
        error: `roleKey must be one of: ${Object.values(ROLE_KEYS).join(', ')}`,
      }
    ),
  })
  .strict();

export type SetActiveWorkspaceDto = z.infer<typeof setActiveWorkspaceSchema>;
