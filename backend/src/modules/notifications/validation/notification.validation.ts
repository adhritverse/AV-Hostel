import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const notificationIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Notification ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Notification ID format.' }),
  })
  .strict();

export const queryNotificationSchema = z
  .object({
    read: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .or(z.boolean())
      .optional(),
    type: z
      .enum([
        'booking',
        'payment',
        'invoice',
        'complaint',
        'maintenance',
        'notice',
        'visitor',
        'attendance',
        'move_out',
        'support',
        'system',
      ])
      .optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();

export const createNotificationSchema = z
  .object({
    recipientUserId: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Recipient User ID format.' }),
    type: z
      .enum([
        'booking',
        'payment',
        'invoice',
        'complaint',
        'maintenance',
        'notice',
        'visitor',
        'attendance',
        'move_out',
        'support',
        'system',
      ])
      .default('system'),
    title: z.string().min(2).max(200).trim(),
    body: z.string().min(2).max(1000).trim(),
    entityType: z.string().max(100).trim().optional(),
    entityId: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Entity ID format.' }).optional(),
  })
  .strict();
