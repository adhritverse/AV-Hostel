import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import {
  loadUserContextMiddleware,
  requirePermission,
  requireRole,
} from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { ROLE_KEYS } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { DelegationController } from '../controllers/delegation.controller';
import {
  assignHostelOwnerSchema,
  assignWardenSchema,
  candidateSearchQuerySchema,
  delegationListQuerySchema,
  updateWardenPropertiesSchema,
  wardenUserIdParamSchema,
} from '../validation/delegation.validation';

export const delegationRouter = Router();

delegationRouter.use(requireAuth);
delegationRouter.use(loadUserContextMiddleware);

// Platform Manager -> Hostel Owner Delegation (strictly city-scoped)
delegationRouter.get(
  '/owners/candidates',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ query: candidateSearchQuerySchema }),
  DelegationController.searchOwnerCandidates
);

delegationRouter.get(
  '/owners',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ query: delegationListQuerySchema }),
  DelegationController.listCityOwners
);

delegationRouter.post(
  '/owners',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ body: assignHostelOwnerSchema }),
  DelegationController.assignHostelOwner
);

// Hostel Owner -> Hostel Warden Delegation (strictly owned-property scoped)
delegationRouter.get(
  '/wardens/candidates',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW),
  validate({ query: candidateSearchQuerySchema }),
  DelegationController.searchWardenCandidates
);

delegationRouter.get(
  '/wardens',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW),
  validate({ query: delegationListQuerySchema }),
  DelegationController.listOwnerWardens
);

delegationRouter.post(
  '/wardens',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
  validate({ body: assignWardenSchema }),
  DelegationController.assignWarden
);

delegationRouter.patch(
  '/wardens/:userId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
  validate({ params: wardenUserIdParamSchema, body: updateWardenPropertiesSchema }),
  DelegationController.updateWardenProperties
);

delegationRouter.delete(
  '/wardens/:userId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
  validate({ params: wardenUserIdParamSchema }),
  DelegationController.removeWarden
);
