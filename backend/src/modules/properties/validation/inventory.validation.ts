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

export const buildingIdParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
    buildingId: z
      .string({ required_error: 'Building ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid building ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export const floorIdParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
    floorId: z
      .string({ required_error: 'Floor ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid floor ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export const roomIdParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
    roomId: z
      .string({ required_error: 'Room ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid room ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export const bedIdParamSchema = z
  .object({
    propertyId: z
      .string({ required_error: 'Property ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid property ID format: must be a 24-character hexadecimal ObjectId'),
    bedId: z
      .string({ required_error: 'Bed ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid bed ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

// Building DTOs
export const createBuildingSchema = z
  .object({
    name: z
      .string({ required_error: 'Building name is required' })
      .trim()
      .min(1, 'Building name must be at least 1 character')
      .max(100, 'Building name cannot exceed 100 characters'),
    code: z
      .string()
      .trim()
      .max(50, 'Building code cannot exceed 50 characters')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreateBuildingDto = z.infer<typeof createBuildingSchema>;

export const updateBuildingSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Building name must be at least 1 character')
      .max(100, 'Building name cannot exceed 100 characters')
      .optional(),
    code: z
      .string()
      .trim()
      .max(50, 'Building code cannot exceed 50 characters')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable building field must be provided for update',
  });

export type UpdateBuildingDto = z.infer<typeof updateBuildingSchema>;

// Floor DTOs
export const createFloorSchema = z
  .object({
    buildingId: z
      .string({ required_error: 'Building ID is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid building ID format'),
    name: z
      .string({ required_error: 'Floor name is required' })
      .trim()
      .min(1, 'Floor name must be at least 1 character')
      .max(100, 'Floor name cannot exceed 100 characters'),
    level: z
      .number({ required_error: 'Floor level is required' })
      .int('Floor level must be an integer'),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreateFloorDto = z.infer<typeof createFloorSchema>;

export const updateFloorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Floor name must be at least 1 character')
      .max(100, 'Floor name cannot exceed 100 characters')
      .optional(),
    level: z.number().int('Floor level must be an integer').optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable floor field must be provided for update',
  });

export type UpdateFloorDto = z.infer<typeof updateFloorSchema>;

// Room DTOs
export const createRoomSchema = z
  .object({
    buildingId: z
      .string({ required_error: 'Building ID is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid building ID format'),
    floorId: z
      .string({ required_error: 'Floor ID is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid floor ID format'),
    roomNumber: z
      .string({ required_error: 'Room number is required' })
      .trim()
      .min(1, 'Room number must be at least 1 character')
      .max(50, 'Room number cannot exceed 50 characters'),
    sharingType: z
      .string()
      .trim()
      .max(50, 'Sharing type cannot exceed 50 characters')
      .optional(),
    capacity: z
      .number({ required_error: 'Room capacity is required' })
      .int('Capacity must be an integer')
      .min(1, 'Capacity must be at least 1')
      .max(50, 'Capacity cannot exceed 50'),
    amenities: z
      .array(z.string().trim().max(100, 'Amenity name cannot exceed 100 characters'))
      .max(50, 'Cannot exceed 50 amenities')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreateRoomDto = z.infer<typeof createRoomSchema>;

export const updateRoomSchema = z
  .object({
    roomNumber: z
      .string()
      .trim()
      .min(1, 'Room number must be at least 1 character')
      .max(50, 'Room number cannot exceed 50 characters')
      .optional(),
    sharingType: z
      .string()
      .trim()
      .max(50, 'Sharing type cannot exceed 50 characters')
      .optional(),
    capacity: z
      .number()
      .int('Capacity must be an integer')
      .min(1, 'Capacity must be at least 1')
      .max(50, 'Capacity cannot exceed 50')
      .optional(),
    amenities: z
      .array(z.string().trim().max(100, 'Amenity name cannot exceed 100 characters'))
      .max(50, 'Cannot exceed 50 amenities')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable room field must be provided for update',
  });

export type UpdateRoomDto = z.infer<typeof updateRoomSchema>;

export const BED_STATUS_ENUM = [
  'available',
  'held',
  'reserved',
  'booked',
  'occupied',
  'notice_period',
  'maintenance',
  'blocked',
] as const;

// Bed DTOs
export const createBedSchema = z
  .object({
    roomId: z
      .string({ required_error: 'Room ID is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid room ID format'),
    bedCode: z
      .string({ required_error: 'Bed code is required' })
      .trim()
      .min(1, 'Bed code must be at least 1 character')
      .max(50, 'Bed code cannot exceed 50 characters'),
    status: z
      .enum(BED_STATUS_ENUM)
      .optional(),
    rentAmountMinor: z
      .number({ required_error: 'rentAmountMinor is required' })
      .int('rentAmountMinor must be an integer minor unit')
      .min(0, 'rentAmountMinor cannot be negative'),
    depositAmountMinor: z
      .number({ required_error: 'depositAmountMinor is required' })
      .int('depositAmountMinor must be an integer minor unit')
      .min(0, 'depositAmountMinor cannot be negative'),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' });

export type CreateBedDto = z.infer<typeof createBedSchema>;

export const updateBedSchema = z
  .object({
    bedCode: z
      .string()
      .trim()
      .min(1, 'Bed code must be at least 1 character')
      .max(50, 'Bed code cannot exceed 50 characters')
      .optional(),
    status: z
      .enum(BED_STATUS_ENUM)
      .optional(),
    rentAmountMinor: z
      .number()
      .int('rentAmountMinor must be an integer minor unit')
      .min(0, 'rentAmountMinor cannot be negative')
      .optional(),
    depositAmountMinor: z
      .number()
      .int('depositAmountMinor must be an integer minor unit')
      .min(0, 'depositAmountMinor cannot be negative')
      .optional(),
  })
  .strict({ message: 'Request contains unrecognized or forbidden fields' })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable bed field must be provided for update',
  });

export type UpdateBedDto = z.infer<typeof updateBedSchema>;

// Query DTOs
export const inventoryQuerySchema = z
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
        if (val === undefined || val === '') return 50;
        const num = typeof val === 'number' ? val : parseInt(val, 10);
        if (isNaN(num) || num < 1) return 50;
        return num > 100 ? 100 : num;
      }),
    buildingId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid building ID').optional(),
    floorId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid floor ID').optional(),
    roomId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid room ID').optional(),
    status: z
      .enum(BED_STATUS_ENUM)
      .optional(),
  })
  .strict();

export type InventoryQueryDto = z.infer<typeof inventoryQuerySchema>;
