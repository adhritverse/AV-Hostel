import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const attendanceIdParamSchema = z
  .object({
    id: z
      .string({ error: 'Attendance ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Attendance ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export const markAttendanceSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    tenantId: z
      .string({ error: 'Tenant ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' }),
    date: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD'),
    status: z.enum(['present', 'absent', 'on_leave']),
    remarks: z.string().max(255).trim().optional(),
  })
  .strict();

export const bulkMarkAttendanceSchema = z
  .object({
    propertyId: z
      .string({ error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format.' }),
    date: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD'),
    records: z
      .array(
        z.object({
          tenantId: z.string().regex(OBJECT_ID_REGEX, { message: 'Invalid Tenant ID format.' }),
          status: z.enum(['present', 'absent', 'on_leave']),
          remarks: z.string().max(255).trim().optional(),
        }).strict()
      )
      .min(1, 'At least one tenant attendance record is required')
      .max(200, 'Cannot submit more than 200 records in a single bulk request'),
  })
  .strict();

export const queryAttendanceSchema = z
  .object({
    propertyId: z.string().regex(OBJECT_ID_REGEX).optional(),
    tenantId: z.string().regex(OBJECT_ID_REGEX).optional(),
    date: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD').optional(),
    startDate: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD').optional(),
    endDate: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD').optional(),
    status: z.enum(['present', 'absent', 'on_leave']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict();
