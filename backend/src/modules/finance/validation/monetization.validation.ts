import { z } from 'zod';

export const planBillingCycleEnum = z.enum(['monthly', 'quarterly', 'annual']);
export const subscriptionStatusEnum = z.enum(['trial', 'active', 'past_due', 'expired', 'cancelled']);
export const commissionStatusEnum = z.enum(['pending', 'payable', 'paid', 'reversed']);

// Subscription Plan
export const createSubscriptionPlanSchema = z.object({
  planCode: z.string().min(2).max(20).trim().toUpperCase(),
  name: z.string().min(2).max(100).trim(),
  description: z.string().max(500).optional(),
  billingCycle: planBillingCycleEnum.default('monthly'),
  priceMinor: z.number().int().min(0, 'priceMinor must be non-negative integer paise'),
  currency: z.string().default('INR'),
  maxProperties: z.number().int().min(1).default(1),
  maxBeds: z.number().int().min(1).default(50),
  features: z.array(z.string()).default([]),
});

export const updateSubscriptionPlanSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  description: z.string().max(500).optional(),
  priceMinor: z.number().int().min(0).optional(),
  maxProperties: z.number().int().min(1).optional(),
  maxBeds: z.number().int().min(1).optional(),
  features: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

// Subscription Assignment & Change
export const assignSubscriptionSchema = z.object({
  ownerId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ownerId'),
  planId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid planId'),
  propertyIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).default([]),
  durationMonths: z.number().int().min(1).max(36).default(1),
  isTrial: z.boolean().default(false),
});

export const changeSubscriptionPlanSchema = z.object({
  newPlanId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid newPlanId'),
  note: z.string().max(500).optional(),
});

// Commission Management
export const calculateCommissionSchema = z.object({
  bookingId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid bookingId'),
  commissionRateBasisPoints: z.number().int().min(0).max(10000).default(500), // Default 5.00%
});

export const updateCommissionStatusSchema = z.object({
  status: commissionStatusEnum,
  payoutRef: z.string().max(100).optional(),
  reversalReason: z.string().max(500).optional(),
});

export const querySubscriptionsSchema = z.object({
  ownerId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  status: subscriptionStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const queryCommissionsSchema = z.object({
  ownerId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  status: commissionStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateSubscriptionPlanDto = z.infer<typeof createSubscriptionPlanSchema>;
export type UpdateSubscriptionPlanDto = z.infer<typeof updateSubscriptionPlanSchema>;
export type AssignSubscriptionDto = z.infer<typeof assignSubscriptionSchema>;
export type ChangeSubscriptionPlanDto = z.infer<typeof changeSubscriptionPlanSchema>;
export type CalculateCommissionDto = z.infer<typeof calculateCommissionSchema>;
export type UpdateCommissionStatusDto = z.infer<typeof updateCommissionStatusSchema>;
export type QuerySubscriptionsDto = z.infer<typeof querySubscriptionsSchema>;
export type QueryCommissionsDto = z.infer<typeof queryCommissionsSchema>;
