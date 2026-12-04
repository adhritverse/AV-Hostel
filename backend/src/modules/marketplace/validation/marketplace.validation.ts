import { z } from 'zod';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const marketplaceQuerySchema = z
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
    search: z
      .string()
      .trim()
      .max(100, 'Search query cannot exceed 100 characters')
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, 'City cannot exceed 100 characters')
      .optional(),
    locality: z
      .string()
      .trim()
      .max(100, 'Locality cannot exceed 100 characters')
      .optional(),
    genderCategory: z
      .enum(['boys', 'girls', 'coed'], {
        error: "genderCategory must be 'boys', 'girls', or 'coed'",
      })
      .optional(),
    propertyType: z
      .enum(['hostel', 'pg', 'apartment', 'co_living'], {
        error: "propertyType must be 'hostel', 'pg', 'apartment', or 'co_living'",
      })
      .optional(),
    minPrice: z.coerce
      .number({ error: 'minPrice must be a number' })
      .int('minPrice must be an integer minor unit')
      .min(0, 'minPrice cannot be negative')
      .optional(),
    maxPrice: z.coerce
      .number({ error: 'maxPrice must be a number' })
      .int('maxPrice must be an integer minor unit')
      .min(0, 'maxPrice cannot be negative')
      .optional(),
    amenities: z
      .union([
        z.string().transform((val) => val.split(',').map((s) => s.trim()).filter(Boolean)),
        z.array(z.string().trim()),
      ])
      .optional(),
    availableOnly: z
      .union([
        z.boolean(),
        z.enum(['true', 'false']).transform((val) => val === 'true'),
      ])
      .optional(),
    sortBy: z
      .enum(['createdAt', 'name', 'price', 'newest'], {
        error: "sortBy must be 'createdAt', 'name', 'price', or 'newest'",
      })
      .optional()
      .default('createdAt'),
    sortOrder: z
      .enum(['asc', 'desc'], {
        error: "sortOrder must be 'asc' or 'desc'",
      })
      .optional()
      .default('desc'),
  })
  .strict();

export type MarketplaceQueryDto = z.infer<typeof marketplaceQuerySchema>;

export const propertySlugParamSchema = z
  .object({
    slug: z
      .string({ error: 'Property slug parameter is required' })
      .trim()
      .min(1, 'Property slug cannot be empty')
      .max(200, 'Property slug cannot exceed 200 characters')
      .regex(SLUG_REGEX, 'Invalid slug format: must be lowercase alphanumeric with hyphens'),
  })
  .strict();

export type PropertySlugParamDto = z.infer<typeof propertySlugParamSchema>;
