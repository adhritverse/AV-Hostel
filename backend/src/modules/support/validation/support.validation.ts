import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const supportTicketIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Support Ticket ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Support Ticket ID format.' }),
  })
  .strict();

export const createSupportTicketSchema = z
  .object({
    subject: z
      .string({ error: 'Subject is required.' })
      .trim()
      .min(3, 'Subject must be at least 3 characters.')
      .max(200, 'Subject cannot exceed 200 characters.'),
    description: z
      .string({ error: 'Description is required.' })
      .trim()
      .min(5, 'Description must be at least 5 characters.')
      .max(3000, 'Description cannot exceed 3000 characters.'),
    category: z
      .enum(['booking', 'payment', 'onboarding', 'verification', 'technical', 'general'])
      .default('general'),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium').optional(),
    scope: z.string().trim().max(100).optional(),
  })
  .strict();

export const updateSupportTicketSchema = z
  .object({
    status: z.enum(['open', 'in_progress', 'resolved', 'closed', 'cancelled']).optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assignedTo: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Assignee ID format.' })
      .optional(),
    resolutionNotes: z.string().trim().max(2000).optional(),
    internalNotes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const querySupportTicketSchema = z
  .object({
    status: z.enum(['open', 'in_progress', 'resolved', 'closed', 'cancelled']).optional(),
    category: z
      .enum(['booking', 'payment', 'onboarding', 'verification', 'technical', 'general'])
      .optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    scope: z.string().trim().optional(),
    assignedTo: z.string().regex(OBJECT_ID_REGEX).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
