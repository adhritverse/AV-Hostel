import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const noticeIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Notice ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Notice ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type NoticeIdParamDto = z.infer<typeof noticeIdParamSchema>;

export const createNoticeSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    title: z
      .string({ error: 'Notice title is required.' })
      .trim()
      .min(3, 'Notice title must be at least 3 characters.')
      .max(200, 'Notice title cannot exceed 200 characters.'),
    body: z
      .string({ error: 'Notice body is required.' })
      .trim()
      .min(5, 'Notice body must be at least 5 characters.')
      .max(3000, 'Notice body cannot exceed 3000 characters.'),
    audience: z
      .enum(['all', 'residents', 'staff', 'students'])
      .default('all')
      .optional(),
    priority: z
      .enum(['standard', 'important', 'urgent', 'low', 'normal'])
      .default('standard')
      .optional(),
    status: z
      .enum(['draft', 'published', 'archived'])
      .default('published')
      .optional(),
    publishedAt: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .optional(),
    expiresAt: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .optional(),
  })
  .strict();

export const updateNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    body: z.string().trim().min(5).max(3000).optional(),
    audience: z.enum(['all', 'residents', 'staff', 'students']).optional(),
    priority: z.enum(['standard', 'important', 'urgent', 'low', 'normal']).optional(),
    status: z.enum(['draft', 'published', 'archived']).optional(),
    expiresAt: z
      .string()
      .datetime({ offset: true })
      .or(z.date())
      .optional(),
  })
  .strict();

export const noticeQuerySchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    audience: z.enum(['all', 'residents', 'staff', 'students']).optional(),
    status: z.enum(['draft', 'published', 'archived']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
