import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const auditLogIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Audit Log ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Audit Log ID format.' }),
  })
  .strict();

export const queryAuditLogsSchema = z
  .object({
    actorId: z.string().regex(OBJECT_ID_REGEX).optional(),
    action: z.string().trim().optional(),
    entityType: z.string().trim().optional(),
    entityId: z.string().trim().optional(),
    scope: z.string().trim().optional(),
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
