import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const enquiryIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Enquiry ID parameter is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid enquiry ID format: must be a 24-character hexadecimal ObjectId'),
  })
  .strict();

export type EnquiryIdParamDto = z.infer<typeof enquiryIdParamSchema>;

export const createEnquirySchema = z
  .object({
    propertyId: z
      .string({ error: 'propertyId is required' })
      .trim()
      .regex(OBJECT_ID_REGEX, 'Invalid propertyId: must be a 24-character hexadecimal ObjectId'),
    message: z
      .string({ error: 'message is required' })
      .trim()
      .min(2, 'Message must be at least 2 characters')
      .max(2000, 'Message cannot exceed 2000 characters'),
    preferredMoveInDate: z.coerce.date().optional(),
  })
  .strict();

export type CreateEnquiryDto = z.infer<typeof createEnquirySchema>;

export const updateEnquirySchema = z
  .object({
    status: z
      .enum(['new', 'contacted', 'visit_scheduled', 'visited', 'converted', 'closed'], {
        error: "Invalid status value",
      })
      .optional(),
    response: z
      .string()
      .trim()
      .max(2000, 'Response notes cannot exceed 2000 characters')
      .optional(),
    assignedTo: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'assignedTo must be a 24-character hexadecimal ObjectId')
      .optional(),
  })
  .strict();

export type UpdateEnquiryDto = z.infer<typeof updateEnquirySchema>;

export const enquiryQuerySchema = z
  .object({
    propertyId: z
      .string()
      .trim()
      .regex(OBJECT_ID_REGEX, 'propertyId filter must be a 24-character hexadecimal ObjectId')
      .optional(),
    status: z
      .enum(['new', 'contacted', 'visit_scheduled', 'visited', 'converted', 'closed'])
      .optional(),
    page: z.coerce
      .number({ error: 'Page must be a number' })
      .int()
      .min(1)
      .optional()
      .default(1),
    limit: z.coerce
      .number({ error: 'Limit must be a number' })
      .int()
      .min(1)
      .max(100)
      .optional()
      .default(20),
  })
  .strict();

export type EnquiryQueryDto = z.infer<typeof enquiryQuerySchema>;
