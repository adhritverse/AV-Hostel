import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const cityIdParamSchema = z
  .object({
    id: z
      .string({ required_error: 'City ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid city ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export const cityQuerySchema = z
  .object({
    search: z.string().trim().optional(),
    state: z.string().trim().optional(),
    country: z.string().trim().optional(),
    status: z.enum(['active', 'inactive', 'all']).optional().default('active'),
    page: z.coerce.number().int().positive().optional().default(1),
    limit: z.coerce.number().int().positive().max(200).optional().default(50),
  })
  .strict();

export const createCitySchema = z
  .object({
    name: z
      .string({ required_error: 'City name is required' })
      .trim()
      .min(2, 'City name must be at least 2 characters')
      .max(100, 'City name cannot exceed 100 characters'),
    state: z
      .string({ required_error: 'State is required' })
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(100, 'State cannot exceed 100 characters'),
    stateCode: z
      .string()
      .trim()
      .max(10, 'State code cannot exceed 10 characters')
      .optional(),
    country: z
      .string({ required_error: 'Country is required' })
      .trim()
      .min(2, 'Country must be at least 2 characters')
      .max(100, 'Country cannot exceed 100 characters')
      .default('India'),
    countryCode: z
      .string()
      .trim()
      .max(10, 'Country code cannot exceed 10 characters')
      .optional()
      .default('IN'),
    status: z.enum(['active', 'inactive']).optional().default('active'),
  })
  .strict();

export const updateCitySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'City name must be at least 2 characters')
      .max(100, 'City name cannot exceed 100 characters')
      .optional(),
    state: z
      .string()
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(100, 'State cannot exceed 100 characters')
      .optional(),
    stateCode: z
      .string()
      .trim()
      .max(10, 'State code cannot exceed 10 characters')
      .optional(),
    country: z
      .string()
      .trim()
      .min(2, 'Country must be at least 2 characters')
      .max(100, 'Country cannot exceed 100 characters')
      .optional(),
    countryCode: z
      .string()
      .trim()
      .max(10, 'Country code cannot exceed 10 characters')
      .optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: 'At least one field must be provided for update' }
  );

export const updateCityStatusSchema = z
  .object({
    status: z.enum(['active', 'inactive'], {
      required_error: 'Status is required and must be either active or inactive',
    }),
  })
  .strict();

export type CityQueryDto = z.infer<typeof cityQuerySchema>;
export type CreateCityDto = z.infer<typeof createCitySchema>;
export type UpdateCityDto = z.infer<typeof updateCitySchema>;
export type UpdateCityStatusDto = z.infer<typeof updateCityStatusSchema>;
