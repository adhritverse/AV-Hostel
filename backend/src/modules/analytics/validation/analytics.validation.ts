import { z } from 'zod';

const baseAnalyticsQuery = {
  propertyId: z.string().optional(),
  city: z.string().trim().optional(),
  startDate: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || !isNaN(Date.parse(val)), {
      message: 'startDate must be a valid ISO-8601 date string',
    }),
  endDate: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || !isNaN(Date.parse(val)), {
      message: 'endDate must be a valid ISO-8601 date string',
    }),
  period: z
    .enum(['today', '7d', '30d', '90d', 'custom', 'all_time'])
    .optional()
    .default('30d'),
};

const dateRangeRefinement = (data: { startDate?: string; endDate?: string }) => {
  if (data.startDate && data.endDate) {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    if (start > end) return false;
    // Cap custom range query to maximum 366 days (1 year) to protect MongoDB from unbounded table scans
    const maxRangeMs = 366 * 24 * 60 * 60 * 1000;
    if (end.getTime() - start.getTime() > maxRangeMs) return false;
  }
  return true;
};

export const analyticsQuerySchema = z
  .object(baseAnalyticsQuery)
  .refine(dateRangeRefinement, {
    message: 'startDate must be before or equal to endDate, and range must not exceed 366 days',
    path: ['startDate'],
  });

export const exportReportQuerySchema = z
  .object({
    ...baseAnalyticsQuery,
    reportType: z.enum([
      'occupancy_inventory',
      'tenants_allocations',
      'rent_collection',
      'expenses_operating',
      'deposits_settlements',
      'visitors_attendance',
      'service_operations',
      'subscriptions_commissions',
    ]),
    format: z.enum(['csv', 'json']).optional().default('csv'),
    limit: z.coerce.number().int().positive().max(5000).optional().default(1000),
  })
  .refine(dateRangeRefinement, {
    message: 'startDate must be before or equal to endDate, and range must not exceed 366 days',
    path: ['startDate'],
  });

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;
export type ExportReportQueryInput = z.infer<typeof exportReportQuerySchema>;
