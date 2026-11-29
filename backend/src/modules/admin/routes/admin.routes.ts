import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireSuperAdmin } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { AdminUserController } from '../controllers/admin-user.controller';
import { PlatformManagerController } from '../controllers/platform-manager.controller';
import { AdminDashboardController } from '../controllers/admin-dashboard.controller';
import { CityController } from '../../cities/controllers/city.controller';
import {
  cityIdParamSchema,
  cityQuerySchema,
  createCitySchema,
  updateCitySchema,
  updateCityStatusSchema,
} from '../../cities/validation/city.validation';
import {
  objectIdParamSchema,
  adminUserQuerySchema,
  updateUserStatusSchema,
  createAdminUserSchema,
  updateAdminUserSchema,
  assignUserRoleSchema,
  platformManagerQuerySchema,
  createPlatformManagerSchema,
  updatePlatformManagerSchema,
} from '../validation/admin.validation';

export const adminRouter = Router();

// All administrative endpoints require verified Clerk authentication,
// loaded application authorization context, and strictly Super Admin role with platform_all scope (SRS §2.1, §4.2, §5.1)
adminRouter.use(requireAuth);
adminRouter.use(loadUserContextMiddleware);
adminRouter.use(requireSuperAdmin);

// Super Admin Dashboard Routes (SRS §4.2, §6.2, §7.3)
adminRouter.get('/dashboard', AdminDashboardController.getDashboard);

// Admin User Management Routes (SRS §6.2, §7.3, Requirement C)
adminRouter.get(
  '/users',
  validate({ query: adminUserQuerySchema }),
  AdminUserController.listUsers
);

adminRouter.post(
  '/users',
  validate({ body: createAdminUserSchema }),
  AdminUserController.createUser
);

adminRouter.get(
  '/users/:id',
  validate({ params: objectIdParamSchema }),
  AdminUserController.getUserById
);

adminRouter.patch(
  '/users/:id',
  validate({ params: objectIdParamSchema, body: updateAdminUserSchema }),
  AdminUserController.updateUser
);

adminRouter.delete(
  '/users/:id',
  validate({ params: objectIdParamSchema }),
  AdminUserController.deleteUser
);

adminRouter.get(
  '/users/:id/sessions',
  validate({ params: objectIdParamSchema }),
  AdminUserController.listUserSessions
);

adminRouter.post(
  '/users/:id/sessions/revoke-all',
  validate({ params: objectIdParamSchema }),
  AdminUserController.revokeAllSessions
);

adminRouter.post(
  '/users/:id/recovery',
  validate({ params: objectIdParamSchema }),
  AdminUserController.initiateRecovery
);

adminRouter.post(
  '/users/sync-clerk',
  AdminUserController.syncClerk
);

adminRouter.patch(
  '/users/:id/status',
  validate({ params: objectIdParamSchema, body: updateUserStatusSchema }),
  AdminUserController.updateStatus
);

adminRouter.post(
  '/users/:id/roles',
  validate({ params: objectIdParamSchema, body: assignUserRoleSchema }),
  AdminUserController.assignRole
);

adminRouter.delete(
  '/users/:id/roles/:roleKey',
  AdminUserController.removeRole
);

// Platform Manager Management Routes (SRS §4.2, §6.2, §7.3)
adminRouter.get(
  '/platform-managers',
  validate({ query: platformManagerQuerySchema }),
  PlatformManagerController.listPlatformManagers
);

adminRouter.post(
  '/platform-managers',
  validate({ body: createPlatformManagerSchema }),
  PlatformManagerController.createPlatformManager
);

adminRouter.patch(
  '/platform-managers/:id',
  validate({ params: objectIdParamSchema, body: updatePlatformManagerSchema }),
  PlatformManagerController.updatePlatformManager
);

// Super Admin City Management Routes
adminRouter.get(
  '/cities',
  validate({ query: cityQuerySchema }),
  CityController.listAdminCities
);

adminRouter.post(
  '/cities',
  validate({ body: createCitySchema }),
  CityController.createCity
);

adminRouter.patch(
  '/cities/:id',
  validate({ params: cityIdParamSchema, body: updateCitySchema }),
  CityController.updateCity
);

adminRouter.patch(
  '/cities/:id/status',
  validate({ params: cityIdParamSchema, body: updateCityStatusSchema }),
  CityController.updateCityStatus
);

adminRouter.delete(
  '/cities/:id',
  validate({ params: cityIdParamSchema }),
  CityController.deleteCity
);
