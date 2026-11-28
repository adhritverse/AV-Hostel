import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { MonetizationController } from '../controllers/monetization.controller';
import {
  createSubscriptionPlanSchema,
  assignSubscriptionSchema,
  changeSubscriptionPlanSchema,
  calculateCommissionSchema,
  updateCommissionStatusSchema,
  querySubscriptionsSchema,
  queryCommissionsSchema,
} from '../validation/monetization.validation';
import { z } from 'zod';

const idParamSchema = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });

export const monetizationRouter = Router();

monetizationRouter.use(requireAuth);
monetizationRouter.use(loadUserContextMiddleware);

// Plans
monetizationRouter.post(
  '/plans',
  requirePermission(SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE),
  validate({ body: createSubscriptionPlanSchema }),
  MonetizationController.createPlan
);

monetizationRouter.get(
  '/plans',
  requirePermission(SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW),
  MonetizationController.listPlans
);

// Subscriptions
monetizationRouter.post(
  '/subscriptions',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ body: assignSubscriptionSchema }),
  MonetizationController.assignSubscription
);

monetizationRouter.get(
  '/subscriptions',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ query: querySubscriptionsSchema }),
  MonetizationController.listSubscriptions
);

monetizationRouter.patch(
  '/subscriptions/:id/plan',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE),
  validate({ params: idParamSchema, body: changeSubscriptionPlanSchema }),
  MonetizationController.changePlan
);

// Commissions
monetizationRouter.post(
  '/commissions/calculate',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VERIFY),
  validate({ body: calculateCommissionSchema }),
  MonetizationController.calculateCommission
);

monetizationRouter.patch(
  '/commissions/:id/status',
  requirePermission(SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE),
  validate({ params: idParamSchema, body: updateCommissionStatusSchema }),
  MonetizationController.updateCommissionStatus
);

monetizationRouter.get(
  '/commissions',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW),
  validate({ query: queryCommissionsSchema }),
  MonetizationController.listCommissions
);
