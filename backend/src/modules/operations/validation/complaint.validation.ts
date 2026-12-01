import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const complaintIdParamSchema = z
  .object({
    id: z
      .string({ required_error: 'Complaint ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Complaint ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type ComplaintIdParamDto = z.infer<typeof complaintIdParamSchema>;

export const complaintAttachmentSchema = z
  .object({
    assetId: z.string().trim().optional(),
    url: z.string().trim().url('Invalid URL format for attachment.'),
    fileName: z.string().trim().max(100).optional(),
  })
  .strict();

export const COMPLAINT_CATEGORY_VALUES = [
  'plumbing',
  'electrical',
  'carpentry',
  'cleaning',
  'wifi_internet',
  'food_mess',
  'security',
  'noise_disturbance',
  'pest_control',
  'other',
] as const;

export const COMPLAINT_PRIORITY_VALUES = ['low', 'medium', 'high', 'urgent'] as const;

export const createComplaintSchema = z
  .object({
    propertyId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' })
      .optional(),
    tenantId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' })
      .optional(),
    roomId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Room ID format.' })
      .optional(),
    bedId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Bed ID format.' })
      .optional(),
    title: z
      .string({ required_error: 'Issue Summary is required.' })
      .trim()
      .min(1, 'Issue Summary is required.')
      .min(3, 'Issue Summary must be at least 3 characters.')
      .max(200, 'Issue Summary cannot exceed 200 characters.'),
    description: z
      .string({ required_error: 'Detailed Description is required.' })
      .trim()
      .min(1, 'Detailed Description is required.')
      .min(5, 'Detailed Description must be at least 5 characters.')
      .max(2000, 'Detailed Description cannot exceed 2000 characters.'),
    category: z
      .enum(COMPLAINT_CATEGORY_VALUES, {
        errorMap: () => ({ message: 'Unsupported complaint category.' }),
      })
      .default('other'),
    priority: z
      .enum(COMPLAINT_PRIORITY_VALUES, {
        errorMap: () => ({ message: 'Unsupported complaint priority.' }),
      })
      .default('medium'),
    attachments: z.array(complaintAttachmentSchema).default([]).optional(),
  })
  .strict();

export type CreateComplaintDto = z.infer<typeof createComplaintSchema>;

export const updateComplaintSchema = z
  .object({
    status: z
      .enum(['open', 'assigned', 'in_progress', 'resolved', 'closed'])
      .optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assignedTo: z.string().regex(OBJECT_ID_REGEX).optional(),
    resolutionNotes: z.string().trim().max(1000).optional(),
    reopenReason: z.string().trim().max(500).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export type UpdateComplaintDto = z.infer<typeof updateComplaintSchema>;

export const addComplaintEventSchema = z
  .object({
    note: z
      .string({ required_error: 'Note is required.' })
      .trim()
      .min(1, 'Note cannot be empty.')
      .max(1000, 'Note cannot exceed 1000 characters.'),
  })
  .strict();

export type AddComplaintEventDto = z.infer<typeof addComplaintEventSchema>;

export const complaintQuerySchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    status: z.enum(['open', 'assigned', 'in_progress', 'resolved', 'closed']).optional(),
    category: z
      .enum([
        'plumbing',
        'electrical',
        'carpentry',
        'cleaning',
        'wifi_internet',
        'food_mess',
        'security',
        'noise_disturbance',
        'pest_control',
        'other',
      ])
      .optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    assignedTo: z.string().regex(OBJECT_ID_REGEX).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type ComplaintQueryDto = z.infer<typeof complaintQuerySchema>;
