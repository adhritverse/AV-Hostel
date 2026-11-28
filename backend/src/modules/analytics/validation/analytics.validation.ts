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
    return new Date(data.startDate) <= new Date(data.endDate);
  }
  return true;
};

export const analyticsQuerySchema = z
  .object(baseAnalyticsQuery)
  .refine(dateRangeRefinement, {
    message: 'startDate must be before or equal to endDate',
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
  })
  .refine(dateRangeRefinement, {
    message: 'startDate must be before or equal to endDate',
    path: ['startDate'],
  });

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;
export type ExportReportQueryInput = z.infer<typeof exportReportQuerySchema>;
