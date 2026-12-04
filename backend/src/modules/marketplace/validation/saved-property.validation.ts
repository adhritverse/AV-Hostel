import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const savedPropertyParamSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type SavedPropertyParamDto = z.infer<typeof savedPropertyParamSchema>;

export const savedPropertiesQuerySchema = z
  .object({
    page: z.coerce
      .number({ error: 'Page must be a number' })
      .int('Page must be an integer')
      .min(1, 'Page must be at least 1')
      .optional()
      .default(1),
    limit: z.coerce
      .number({ error: 'Limit must be a number' })
      .int('Limit must be an integer')
      .min(1, 'Limit must be at least 1')
      .max(100, 'Limit cannot exceed 100 per SRS §7.1')
      .optional()
      .default(20),
  })
  .strict();

export type SavedPropertiesQueryDto = z.infer<typeof savedPropertiesQuerySchema>;
