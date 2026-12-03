import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const propertyIdParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type PropertyIdParamDto = z.infer<typeof propertyIdParamSchema>;

export const geoInputSchema = z
  .object({
    type: z.literal('Point', { errorMap: () => ({ message: "Geo type must be 'Point'" }) }),
    coordinates: z
      .tuple([
        z.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
        z.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
      ], { errorMap: () => ({ message: 'Coordinates must be [longitude, latitude]' }) }),
  })
  .strict();

export type GeoInputDto = z.infer<typeof geoInputSchema>;

export const createPropertySchema = z
  .object({
    name: z
      .string({ required_error: 'Property name is required' })
      .trim()
      .min(2, 'Property name must be at least 2 characters')
      .max(150, 'Property name cannot exceed 150 characters'),
    address: z
      .string({ required_error: 'Property address is required' })
      .trim()
      .min(2, 'Property address must be at least 2 characters')
      .max(300, 'Property address cannot exceed 300 characters'),
    locality: z
      .string({ required_error: 'Locality is required' })
      .trim()
      .min(2, 'Locality must be at least 2 characters')
      .max(100, 'Locality cannot exceed 100 characters'),
    city: z
      .string({ required_error: 'City is required' })
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City cannot exceed 100 characters'),
    cityId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'cityId must be a valid 24-character hexadecimal ObjectId')
      .optional(),
    geo: geoInputSchema.optional(),
    propertyType: z
      .enum(['hostel', 'pg', 'apartment', 'co_living'], {
        errorMap: () => ({ message: "propertyType must be 'hostel', 'pg', 'apartment', or 'co_living'" }),
      })
      .optional()
      .default('hostel'),
    genderCategory: z
      .enum(['boys', 'girls', 'coed'], {
        errorMap: () => ({ message: "genderCategory must be 'boys', 'girls', or 'coed'" }),
      })
      .optional()
      .default('coed'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional(),
    rules: z
      .array(z.string().trim().max(200, 'Rule cannot exceed 200 characters'))
      .max(50, 'Cannot exceed 50 rules')
      .optional()
      .default([]),
    amenities: z
      .array(z.string().trim().max(100, 'Amenity name cannot exceed 100 characters'))
      .max(100, 'Cannot exceed 100 amenities')
      .optional()
      .default([]),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreatePropertyDto = z.infer<typeof createPropertySchema>;

export const updatePropertySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Property name must be at least 2 characters')
      .max(150, 'Property name cannot exceed 150 characters')
      .optional(),
    address: z
      .string()
      .trim()
      .min(2, 'Property address must be at least 2 characters')
      .max(300, 'Property address cannot exceed 300 characters')
      .optional(),
    locality: z
      .string()
      .trim()
      .min(2, 'Locality must be at least 2 characters')
      .max(100, 'Locality cannot exceed 100 characters')
      .optional(),
    city: z
      .string()
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City cannot exceed 100 characters')
      .optional(),
    cityId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'cityId must be a valid 24-character hexadecimal ObjectId')
      .optional(),
    geo: geoInputSchema.optional(),
    propertyType: z
      .enum(['hostel', 'pg', 'apartment', 'co_living'], {
        errorMap: () => ({ message: "propertyType must be 'hostel', 'pg', 'apartment', or 'co_living'" }),
      })
      .optional(),
    genderCategory: z
      .enum(['boys', 'girls', 'coed'], {
        errorMap: () => ({ message: "genderCategory must be 'boys', 'girls', or 'coed'" }),
      })
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional(),
    rules: z
      .array(z.string().trim().max(200, 'Rule cannot exceed 200 characters'))
      .max(50, 'Cannot exceed 50 rules')
      .optional(),
    amenities: z
      .array(z.string().trim().max(100, 'Amenity name cannot exceed 100 characters'))
      .max(100, 'Cannot exceed 100 amenities')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: 'At least one editable property field must be provided for update' }
  );

export type UpdatePropertyDto = z.infer<typeof updatePropertySchema>;

export const propertyMediaParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
    mediaId: z
      .string({ required_error: 'Media ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid media ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type PropertyMediaParamDto = z.infer<typeof propertyMediaParamSchema>;

export const propertyUploadAuthSchema = z
  .object({
    category: z.enum(['image', 'document'], {
      errorMap: () => ({ message: "category must be either 'image' or 'document'" }),
    }),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type PropertyUploadAuthDto = z.infer<typeof propertyUploadAuthSchema>;

export const addPropertyMediaSchema = z
  .object({
    assetId: z
      .string({ required_error: 'assetId is required' })
      .trim()
      .min(1, 'assetId cannot be empty')
      .max(255, 'assetId cannot exceed 255 characters'),
    category: z.enum(['image', 'document'], {
      errorMap: () => ({ message: "category must be either 'image' or 'document'" }),
    }),
    caption: z
      .string()
      .trim()
      .max(200, 'Caption cannot exceed 200 characters')
      .optional(),
    isCover: z.boolean().optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type AddPropertyMediaDto = z.infer<typeof addPropertyMediaSchema>;

export const propertyQuerySchema = z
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
      .enum(['draft', 'active', 'inactive', 'archived'], {
        errorMap: () => ({ message: "status must be 'draft', 'active', 'inactive', or 'archived'" }),
      })
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, 'City filter cannot exceed 100 characters')
      .optional(),
    search: z
      .string()
      .trim()
      .max(100, 'Search query cannot exceed 100 characters')
      .optional(),
    verificationStatus: z
      .enum(['unverified', 'submitted', 'under_review', 'changes_requested', 'verified', 'rejected'])
      .optional(),
    createdFrom: z.string().trim().optional(),
    createdTo: z.string().trim().optional(),
  })
  .strict();

export type PropertyQueryDto = z.infer<typeof propertyQuerySchema>;
