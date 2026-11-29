import { z } from 'zod';
import { ROLE_KEYS, RoleKey } from '../../../authorization/types';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Route parameter validation schema for 24-character hexadecimal MongoDB ObjectIds.
 */
export const objectIdParamSchema = z
  .object({
    id: z
      .string({ required_error: 'ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type ObjectIdParamDto = z.infer<typeof objectIdParamSchema>;

/**
 * Query schema for GET /api/v1/admin/users
 */
export const adminUserQuerySchema = z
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
    search: z
      .string()
      .trim()
      .max(100, 'Search query cannot exceed 100 characters')
      .optional(),
    status: z
      .enum(['active', 'suspended', 'pending'], {
        errorMap: () => ({ message: "status must be one of 'active', 'suspended', or 'pending'" }),
      })
      .optional(),
    role: z
      .enum(Object.values(ROLE_KEYS) as [RoleKey, ...RoleKey[]], {
        errorMap: () => ({
          message: `role must be one of: ${Object.values(ROLE_KEYS).join(', ')}`,
        }),
      })
      .optional(),
  })
  .strict();

export type AdminUserQueryDto = z.infer<typeof adminUserQuerySchema>;

/**
 * Request body schema for PATCH /api/v1/admin/users/:id/status
 */
export const updateUserStatusSchema = z
  .object({
    status: z.enum(['active', 'suspended'], {
      errorMap: () => ({ message: "status must be either 'active' or 'suspended'" }),
    }),
  })
  .strict({ message: 'Request contains unrecognized fields' });

export type UpdateUserStatusDto = z.infer<typeof updateUserStatusSchema>;

/**
 * Request body schema for POST /api/v1/admin/users (Admin Provisioning)
 */
export const createAdminUserSchema = z
  .object({
    email: z.string({ required_error: 'email is required' }).email('Invalid email address').trim(),
    displayName: z.string({ required_error: 'displayName is required' }).min(2, 'Name must be at least 2 characters').trim(),
    phone: z.string().trim().optional(),
    roleKey: z.enum(Object.values(ROLE_KEYS) as [RoleKey, ...RoleKey[]]).default(ROLE_KEYS.STUDENT_TENANT),
    scopeType: z.enum(['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record']).optional(),
    scopeIds: z.array(z.string().trim()).default([]),
  })
  .strict();

export type CreateAdminUserDto = z.infer<typeof createAdminUserSchema>;

/**
 * Request body schema for PATCH /api/v1/admin/users/:id
 */
export const updateAdminUserSchema = z
  .object({
    displayName: z.string().min(2, 'Name must be at least 2 characters').trim().optional(),
    phone: z.string().trim().optional(),
    avatarAssetId: z.string().trim().optional(),
    status: z.enum(['active', 'suspended', 'pending']).optional(),
    roleKey: z.enum(Object.values(ROLE_KEYS) as [RoleKey, ...RoleKey[]]).optional(),
    scopeType: z.enum(['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record']).optional(),
    scopeIds: z.array(z.string().trim()).optional(),
  })
  .strict();

export type UpdateAdminUserDto = z.infer<typeof updateAdminUserSchema>;

/**
 * Request body schema for POST /api/v1/admin/users/:id/roles
 */
export const assignUserRoleSchema = z
  .object({
    roleKey: z.enum(Object.values(ROLE_KEYS) as [RoleKey, ...RoleKey[]], {
      required_error: 'roleKey is required',
    }),
    scopeType: z.enum(['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record']).optional(),
    scopeIds: z.array(z.string().trim()).default([]),
  })
  .strict();

export type AssignUserRoleDto = z.infer<typeof assignUserRoleSchema>;

/**
 * Query schema for GET /api/v1/admin/platform-managers
 */
export const platformManagerQuerySchema = z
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
      .enum(['active', 'suspended', 'pending'], {
        errorMap: () => ({ message: "status must be one of 'active', 'suspended', or 'pending'" }),
      })
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, 'City filter cannot exceed 100 characters')
      .optional(),
  })
  .strict();

export type PlatformManagerQueryDto = z.infer<typeof platformManagerQuerySchema>;

/**
 * Single permission grant definition in creation/update payload.
 */
export const permissionGrantInputSchema = z
  .object({
    permissionKey: z
      .string({ required_error: 'permissionKey is required' })
      .trim()
      .min(1, 'permissionKey cannot be empty'),
    effect: z
      .enum(['allow', 'deny'], {
        errorMap: () => ({ message: "effect must be 'allow' or 'deny'" }),
      })
      .optional()
      .default('allow'),
    cityId: z
      .string()
      .trim()
      .max(100, 'cityId cannot exceed 100 characters')
      .optional(),
  })
  .strict();

export type PermissionGrantInputDto = z.infer<typeof permissionGrantInputSchema>;

/**
 * Request body schema for POST /api/v1/admin/platform-managers
 */
export const createPlatformManagerSchema = z
  .object({
    email: z
      .string({ required_error: 'email is required' })
      .trim()
      .toLowerCase()
      .email('Invalid email address format'),
    displayName: z
      .string({ required_error: 'displayName is required' })
      .trim()
      .min(2, 'displayName must be at least 2 characters')
      .max(100, 'displayName cannot exceed 100 characters'),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid phone number format (expected E.164 or 8-15 digits)')
      .optional(),
    clerkUserId: z
      .string()
      .trim()
      .min(1, 'clerkUserId cannot be empty')
      .optional(),
    scopeType: z
      .enum(['assigned_city', 'assigned_property'])
      .optional()
      .default('assigned_city'),
    assignedCities: z
      .array(
        z.string().trim().min(1, 'City identifier cannot be empty').max(100, 'City identifier cannot exceed 100 characters')
      )
      .optional(),
    assignedProperties: z
      .array(
        z.string().trim().min(1, 'Property identifier cannot be empty').max(100, 'Property identifier cannot exceed 100 characters')
      )
      .optional(),
    permissions: z
      .array(permissionGrantInputSchema)
      .optional()
      .default([]),
  })
  .strict({ message: 'Request contains unrecognized fields' })
  .refine(
    (data) => {
      const cities = data.assignedCities || [];
      const props = data.assignedProperties || [];
      return cities.length > 0 || props.length > 0;
    },
    { message: 'Platform Manager must have at least one assigned city or property' }
  );

export type CreatePlatformManagerDto = z.infer<typeof createPlatformManagerSchema>;

/**
 * Request body schema for PATCH /api/v1/admin/platform-managers/:id
 */
export const updatePlatformManagerSchema = z
  .object({
    scopeType: z
      .enum(['assigned_city', 'assigned_property'])
      .optional(),
    assignedCities: z
      .array(
        z.string().trim().min(1, 'City identifier cannot be empty').max(100, 'City identifier cannot exceed 100 characters')
      )
      .optional(),
    assignedProperties: z
      .array(
        z.string().trim().min(1, 'Property identifier cannot be empty').max(100, 'Property identifier cannot exceed 100 characters')
      )
      .optional(),
    status: z
      .enum(['active', 'suspended'], {
        errorMap: () => ({ message: "status must be either 'active' or 'suspended'" }),
      })
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: 'isActive must be a boolean' })
      .optional(),
    permissions: z
      .array(permissionGrantInputSchema)
      .optional(),
    replacePermissions: z
      .boolean({ invalid_type_error: 'replacePermissions must be a boolean' })
      .optional()
      .default(false),
  })
  .strict({ message: 'Request contains unrecognized fields' })
  .refine(
    (data) => {
      return (
        data.scopeType !== undefined ||
        data.assignedCities !== undefined ||
        data.assignedProperties !== undefined ||
        data.status !== undefined ||
        data.isActive !== undefined ||
        data.permissions !== undefined
      );
    },
    { message: 'At least one field (scopeType, assignedCities, assignedProperties, status, isActive, or permissions) must be provided for update' }
  );

export type UpdatePlatformManagerDto = z.infer<typeof updatePlatformManagerSchema>;
