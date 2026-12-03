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
  emailLookupQuerySchema,
  invitationIdParamSchema,
  invitationListQuerySchema,
  inviteHostelOwnerSchema,
  inviteWardenSchema,
  ownerUserIdParamSchema,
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

delegationRouter.get(
  '/owners/lookup',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ query: emailLookupQuerySchema }),
  DelegationController.lookupOwnerCandidate
);

delegationRouter.delete(
  '/owners/:userId',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ params: ownerUserIdParamSchema }),
  DelegationController.revokeHostelOwner
);

delegationRouter.get(
  '/owners/invitations',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ query: invitationListQuerySchema }),
  DelegationController.listOwnerInvitations
);

delegationRouter.post(
  '/owners/invitations',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ body: inviteHostelOwnerSchema }),
  DelegationController.inviteHostelOwner
);

delegationRouter.post(
  '/owners/invitations/:invitationId/resend',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ params: invitationIdParamSchema }),
  DelegationController.resendOwnerInvitation
);

delegationRouter.delete(
  '/owners/invitations/:invitationId',
  requireRole(ROLE_KEYS.PLATFORM_MANAGER),
  validate({ params: invitationIdParamSchema }),
  DelegationController.revokeOwnerInvitation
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
  '/wardens/lookup',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW),
  validate({ query: emailLookupQuerySchema }),
  DelegationController.lookupWardenCandidate
);

delegationRouter.get(
  '/wardens/invitations',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_VIEW),
  validate({ query: invitationListQuerySchema }),
  DelegationController.listWardenInvitations
);

delegationRouter.post(
  '/wardens/invitations',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
  validate({ body: inviteWardenSchema }),
  DelegationController.inviteWarden
);

delegationRouter.delete(
  '/wardens/invitations/:invitationId',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  requirePermission(SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
  validate({ params: invitationIdParamSchema }),
  DelegationController.revokeWardenInvitation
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
