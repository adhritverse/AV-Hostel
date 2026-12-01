import { z } from 'zod';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const bookingIdParamSchema = z
  .object({
    id: z
      .string({ required_error: 'Booking ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Booking ID format. Must be a 24-character hexadecimal ObjectId.' }),
  })
  .strict();

export type BookingIdParamDto = z.infer<typeof bookingIdParamSchema>;

export function normalizeDateString(val: unknown): string | null {
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s) return null;

  // Match DD-MM-YYYY or DD/MM/YYYY
  const ddmmyyyy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (ddmmyyyy) {
    const day = ddmmyyyy[1].padStart(2, '0');
    const month = ddmmyyyy[2].padStart(2, '0');
    const year = ddmmyyyy[3];
    const parsed = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  // Match YYYY-MM-DD
  const yyyymmdd = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (yyyymmdd) {
    const year = yyyymmdd[1];
    const month = yyyymmdd[2].padStart(2, '0');
    const day = yyyymmdd[3].padStart(2, '0');
    const parsed = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  // General ISO string
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

const dateInputSchema = z
  .union([z.string(), z.date()])
  .transform((val, ctx) => {
    const normalized = normalizeDateString(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Must be a valid date (YYYY-MM-DD, DD-MM-YYYY, or ISO 8601).',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const createBookingSchema = z
  .preprocess((val) => {
    if (typeof val === 'object' && val !== null) {
      const obj = { ...(val as Record<string, unknown>) };
      if (!obj.requestedStart && obj.checkInDate) {
        obj.requestedStart = obj.checkInDate;
      }
      if (!obj.requestedEnd && obj.checkOutDate) {
        obj.requestedEnd = obj.checkOutDate;
      }
      return obj;
    }
    return val;
  }, z.object({
    propertyId: z
      .string({ required_error: 'Property ID is required.' })
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Property ID format. Must be a 24-character hexadecimal ObjectId.' }),
    roomId: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional(),
    bedId: z
      .string({ required_error: 'Bed ID or code is required.' })
      .trim()
      .min(1, 'Bed identifier cannot be empty.')
      .max(100, 'Bed identifier cannot exceed 100 characters.'),
    requestedStart: dateInputSchema,
    requestedEnd: dateInputSchema,
    checkInDate: dateInputSchema.optional(),
    checkOutDate: dateInputSchema.optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(1, 'idempotencyKey cannot be empty.')
      .max(100, 'idempotencyKey cannot exceed 100 characters.')
      .optional(),
    enquiryId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Enquiry ID format.' })
      .optional(),
    visitId: z
      .string()
      .regex(OBJECT_ID_REGEX, { message: 'Invalid Visit ID format.' })
      .optional(),
    notes: z
      .string()
      .trim()
      .max(1000, 'Notes cannot exceed 1000 characters.')
      .optional(),
  }).strict())
  .refine(
    (data) => {
      const start = new Date(data.requestedStart).getTime();
      const end = new Date(data.requestedEnd).getTime();
      return end > start;
    },
    {
      message: 'Check-out date (requestedEnd) must be strictly after check-in date (requestedStart).',
      path: ['requestedEnd'],
    }
  );

export type CreateBookingDto = z.infer<typeof createBookingSchema>;

export const bookingDecisionSchema = z
  .object({
    decision: z.enum(['accept', 'reject'], {
      required_error: 'Decision is required (must be either "accept" or "reject").',
    }),
    reason: z
      .string()
      .trim()
      .max(1000, 'Reason cannot exceed 1000 characters.')
      .optional(),
  })
  .strict();

export type BookingDecisionDto = z.infer<typeof bookingDecisionSchema>;

export const bookingCancelSchema = z
  .object({
    reason: z
      .string({ required_error: 'Cancellation reason is required.' })
      .trim()
      .min(3, 'Cancellation reason must be at least 3 characters.')
      .max(1000, 'Cancellation reason cannot exceed 1000 characters.'),
  })
  .strict();

export type BookingCancelDto = z.infer<typeof bookingCancelSchema>;

export const bookingConfirmSchema = z
  .object({
    notes: z
      .string()
      .trim()
      .max(1000, 'Notes cannot exceed 1000 characters.')
      .optional(),
  })
  .strict();

export type BookingConfirmDto = z.infer<typeof bookingConfirmSchema>;

const queryDateSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeDateString(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid date format. Expected YYYY-MM-DD, DD-MM-YYYY, or ISO 8601.',
      });
      return z.NEVER;
    }
    return normalized;
  })
  .optional();

const emptyToUndefined = (val: unknown) => {
  if (typeof val === 'string' && val.trim() === '') return undefined;
  return val;
};

export const bookingQuerySchema = z
  .preprocess(
    (val) => {
      if (typeof val !== 'object' || val === null) return val;
      const cleaned: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        const nextVal = emptyToUndefined(v);
        if (nextVal !== undefined) cleaned[k] = nextVal;
      }
      return cleaned;
    },
    z
      .object({
        propertyId: z.string().regex(OBJECT_ID_REGEX, 'Invalid propertyId format.').optional(),
        bedId: z.string().regex(OBJECT_ID_REGEX, 'Invalid bedId format.').optional(),
        status: z
          .enum([
            'requested',
            'accepted',
            'rejected',
            'confirmed',
            'cancelled',
            'checked_in',
            'completed',
          ])
          .optional(),
        statusGroup: z.enum(['cancelled_rejected']).optional(),
        checkInStatus: z
          .enum(['upcoming', 'checked_in', 'checked_out', 'pending_checkin'])
          .optional(),
        search: z.string().trim().max(120, 'Search query cannot exceed 120 characters.').optional(),
        roomType: z.string().trim().min(1).max(50).optional(),
        requestedFrom: queryDateSchema,
        requestedTo: queryDateSchema,
        checkInFrom: queryDateSchema,
        checkInTo: queryDateSchema,
        checkOutFrom: queryDateSchema,
        checkOutTo: queryDateSchema,
        sortBy: z
          .enum(['newest', 'oldest', 'checkin_asc', 'checkin_desc', 'rent_desc', 'rent_asc'])
          .default('newest'),
        page: z.coerce.number().int().positive().default(1),
        limit: z.coerce.number().int().positive().max(100).default(20),
      })
      .strict()
  )
  .superRefine((data, ctx) => {
    const pairs: Array<[string | undefined, string | undefined, string, string]> = [
      [data.requestedFrom, data.requestedTo, 'requestedTo', 'Request end date must be on or after start date.'],
      [data.checkInFrom, data.checkInTo, 'checkInTo', 'Check-in end date must be on or after start date.'],
      [data.checkOutFrom, data.checkOutTo, 'checkOutTo', 'Check-out end date must be on or after start date.'],
    ];
    for (const [from, to, path, message] of pairs) {
      if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message,
          path: [path],
        });
      }
    }
  });

export type BookingQueryDto = z.infer<typeof bookingQuerySchema>;
