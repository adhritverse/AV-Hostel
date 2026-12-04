import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const taskIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Task ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Task ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type TaskIdParamDto = z.infer<typeof taskIdParamSchema>;

export const createMaintenanceTaskSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    complaintId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Complaint ID format.' })
      .optional(),
    roomId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Room ID format.' })
      .optional(),
    bedId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Bed ID format.' })
      .optional(),
    title: z
      .string({ error: 'Title is required.' })
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(200, 'Title cannot exceed 200 characters.'),
    description: z
      .string({ error: 'Description is required.' })
      .trim()
      .min(5, 'Description must be at least 5 characters.')
      .max(2000, 'Description cannot exceed 2000 characters.'),
    priority: z
      .enum(['low', 'medium', 'high', 'urgent'])
      .default('medium')
      .optional(),
    status: z
      .enum(['open', 'assigned'])
      .default('open')
      .optional(),
    assigneeId: z.string().regex(OBJECT_ID_REGEX).optional(),
    assigneeName: z.string().trim().max(150).optional(),
    costMinor: z.number().int().min(0).default(0).optional(),
    proofAssetId: z.string().trim().optional(),
    proofUrl: z.string().trim().url('Invalid URL format for proofUrl.').optional(),
    scheduledDate: z.string().datetime().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateMaintenanceTaskDto = z.infer<typeof createMaintenanceTaskSchema>;

export const updateMaintenanceTaskSchema = z
  .object({
    status: z
      .enum(['open', 'assigned', 'in_progress', 'completed', 'cancelled'])
      .optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assigneeId: z.string().regex(OBJECT_ID_REGEX).optional(),
    assigneeName: z.string().trim().max(150).optional(),
    costMinor: z.number().int().min(0).optional(),
    proofAssetId: z.string().trim().optional(),
    proofUrl: z.string().trim().url('Invalid URL format for proofUrl.').optional(),
    scheduledDate: z.string().datetime().optional(),
    cancellationReason: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type UpdateMaintenanceTaskDto = z.infer<typeof updateMaintenanceTaskSchema>;

export const maintenanceQuerySchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    complaintId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['open', 'assigned', 'in_progress', 'completed', 'cancelled']).optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assigneeId: z.string().regex(OBJECT_ID_REGEX).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type MaintenanceQueryDto = z.infer<typeof maintenanceQuerySchema>;
