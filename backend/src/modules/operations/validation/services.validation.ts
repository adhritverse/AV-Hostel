import { z } from 'zod';

export const housekeepingStatusEnum = z.enum([
  'pending',
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
]);

export const housekeepingPriorityEnum = z.enum(['low', 'medium', 'high', 'urgent']);
export const housekeepingLocationEnum = z.enum(['room', 'floor', 'common_area', 'washroom', 'dining']);

export const createHousekeepingTaskSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid propertyId'),
  roomId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  floorId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  locationType: housekeepingLocationEnum.default('room'),
  title: z.string().min(1).max(200).trim(),
  description: z.string().max(1000).optional(),
  priority: housekeepingPriorityEnum.default('medium'),
  scheduledDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
  assignedStaffId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  assignedStaffName: z.string().max(100).optional(),
  checklist: z.array(z.object({ item: z.string().min(1), completed: z.boolean().default(false) })).default([]),
});

export const updateHousekeepingTaskSchema = z.object({
  status: housekeepingStatusEnum.optional(),
  priority: housekeepingPriorityEnum.optional(),
  assignedStaffId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  assignedStaffName: z.string().max(100).optional(),
  completedNotes: z.string().max(1000).optional(),
  checklist: z.array(z.object({ item: z.string().min(1), completed: z.boolean() })).optional(),
});

export const queryHousekeepingTasksSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  status: housekeepingStatusEnum.optional(),
  priority: housekeepingPriorityEnum.optional(),
  scheduledDate: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Food Config
export const mealScheduleItemSchema = z.object({
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snacks']),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM format'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM format'),
  description: z.string().optional(),
});

export const weeklyMenuItemSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  breakfast: z.string().optional(),
  lunch: z.string().optional(),
  dinner: z.string().optional(),
  snacks: z.string().optional(),
});

export const updateFoodConfigSchema = z.object({
  isFoodServiceEnabled: z.boolean(),
  serviceType: z.enum(['in_house_mess', 'catering_partner', 'none']),
  dietaryOptions: z.array(z.string()).default(['veg']),
  monthlyPlanCostMinor: z.number().int().nonnegative().default(0),
  schedule: z.array(mealScheduleItemSchema).default([]),
  weeklyMenu: z.array(weeklyMenuItemSchema).default([]),
  notes: z.string().max(1000).optional(),
});

// Laundry Request
export const laundryStatusEnum = z.enum([
  'received',
  'processing',
  'ready',
  'delivered',
  'cancelled',
]);

export const createLaundryRequestSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid propertyId'),
  tenantId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(), // If tenant makes request, inferred from session
  totalClothCount: z.number().int().min(1, 'Minimum 1 cloth item required'),
  items: z.array(z.object({ category: z.string(), count: z.number().int().min(1) })).default([]),
  serviceType: z.enum(['regular_wash', 'wash_and_iron', 'dry_cleaning']).default('regular_wash'),
  specialInstructions: z.string().max(500).optional(),
});

export const updateLaundryStatusSchema = z.object({
  status: laundryStatusEnum,
  chargeMinor: z.number().int().nonnegative().optional(),
  paidStatus: z.enum(['free_included', 'pending', 'paid']).optional(),
});

export const queryLaundryRequestsSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  tenantId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  status: laundryStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateHousekeepingTaskDto = z.infer<typeof createHousekeepingTaskSchema>;
export type UpdateHousekeepingTaskDto = z.infer<typeof updateHousekeepingTaskSchema>;
export type QueryHousekeepingTasksDto = z.infer<typeof queryHousekeepingTasksSchema>;
export type UpdateFoodConfigDto = z.infer<typeof updateFoodConfigSchema>;
export type CreateLaundryRequestDto = z.infer<typeof createLaundryRequestSchema>;
export type UpdateLaundryStatusDto = z.infer<typeof updateLaundryStatusSchema>;
export type QueryLaundryRequestsDto = z.infer<typeof queryLaundryRequestsSchema>;
