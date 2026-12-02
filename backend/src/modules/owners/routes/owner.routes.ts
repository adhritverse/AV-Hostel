import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireRole } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { ROLE_KEYS } from '../../../authorization/types';
import { OwnerProfileController } from '../controllers/owner-profile.controller';
import {
  createOwnerProfileSchema,
  updateOwnerProfileSchema,
} from '../validation/owner.validation';

export const ownerRouter = Router();

// All Owner endpoints require verified Clerk authentication and loaded user context
ownerRouter.use(requireAuth);
ownerRouter.use(loadUserContextMiddleware);

// Admin & Platform Manager Owner Onboarding & KYC Queue (SRS §4.2, §4.3)
ownerRouter.get(
  '/onboarding/queue',
  requireRole([ROLE_KEYS.SUPER_ADMIN, ROLE_KEYS.PLATFORM_MANAGER]),
  OwnerProfileController.listOnboardingQueue
);

ownerRouter.post(
  '/onboarding/:ownerProfileId/review',
  requireRole([ROLE_KEYS.SUPER_ADMIN, ROLE_KEYS.PLATFORM_MANAGER]),
  OwnerProfileController.reviewOwnerKyc
);

// Owner-only Profile & Onboarding Routes (SRS §4.4, §7.4, §9)
ownerRouter.get('/profile', requireRole(ROLE_KEYS.HOSTEL_OWNER), OwnerProfileController.getProfile);

ownerRouter.post(
  '/profile',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ body: createOwnerProfileSchema }),
  OwnerProfileController.initializeProfile
);

ownerRouter.patch(
  '/profile',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  validate({ body: updateOwnerProfileSchema }),
  OwnerProfileController.updateProfile
);

ownerRouter.get(
  '/onboarding/status',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  OwnerProfileController.getOnboardingStatus
);

ownerRouter.post(
  '/kyc/upload-signature',
  requireRole(ROLE_KEYS.HOSTEL_OWNER),
  OwnerProfileController.getKycUploadSignature
);
