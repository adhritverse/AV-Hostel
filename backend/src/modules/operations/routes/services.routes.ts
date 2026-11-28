import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { ServicesController } from '../controllers/services.controller';
import {
  createHousekeepingTaskSchema,
  updateHousekeepingTaskSchema,
  queryHousekeepingTasksSchema,
  updateFoodConfigSchema,
  createLaundryRequestSchema,
  updateLaundryStatusSchema,
  queryLaundryRequestsSchema,
} from '../validation/services.validation';
import { z } from 'zod';

const idParamSchema = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
const propertyIdParamSchema = z.object({ propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/) });

export const servicesRouter = Router();

servicesRouter.use(requireAuth);
servicesRouter.use(loadUserContextMiddleware);

// Housekeeping
servicesRouter.post(
  '/housekeeping',
  requirePermission(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE),
  validate({ body: createHousekeepingTaskSchema }),
  ServicesController.createHousekeepingTask
);

servicesRouter.get(
  '/housekeeping',
  requirePermission(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW),
  validate({ query: queryHousekeepingTasksSchema }),
  ServicesController.listHousekeepingTasks
);

servicesRouter.patch(
  '/housekeeping/:id',
  requirePermission(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE),
  validate({ params: idParamSchema, body: updateHousekeepingTaskSchema }),
  ServicesController.updateHousekeepingTask
);

// Food Configuration
servicesRouter.get(
  '/food-config/:propertyId',
  requirePermission(SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW),
  validate({ params: propertyIdParamSchema }),
  ServicesController.getFoodConfig
);

servicesRouter.put(
  '/food-config/:propertyId',
  requirePermission(SYSTEM_PERMISSIONS.PROPERTY_PROFILE_MANAGE),
  validate({ params: propertyIdParamSchema, body: updateFoodConfigSchema }),
  ServicesController.updateFoodConfig
);

// Laundry Requests
servicesRouter.post(
  '/laundry',
  requirePermission(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW),
  validate({ body: createLaundryRequestSchema }),
  ServicesController.createLaundryRequest
);

servicesRouter.get(
  '/laundry',
  requirePermission(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW),
  validate({ query: queryLaundryRequestsSchema }),
  ServicesController.listLaundryRequests
);

servicesRouter.patch(
  '/laundry/:id',
  requirePermission(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW),
  validate({ params: idParamSchema, body: updateLaundryStatusSchema }),
  ServicesController.updateLaundryStatus
);
