import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireRole } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { leadSubmissionRateLimiter } from '../../../middleware/rateLimiter';
import { ROLE_KEYS } from '../../../authorization/types';
import { VisitController } from '../controllers/visit.controller';
import {
  createVisitSchema,
  updateVisitSchema,
  visitQuerySchema,
  visitIdParamSchema,
} from '../validation/visit.validation';

export const visitRouter = Router();

// All visit routes require valid authentication and loaded user authorization context
visitRouter.use(requireAuth);
visitRouter.use(loadUserContextMiddleware);

// Request Visit: Strictly restricted to Student/Tenant role (SRS §4.5, Table 22)
visitRouter.post(
  '/',
  leadSubmissionRateLimiter,
  requireRole(ROLE_KEYS.STUDENT_TENANT),
  validate({ body: createVisitSchema }),
  VisitController.createVisit
);

// List Visits: Accessible according to caller's role scope (SRS Table 11, Table 22)
visitRouter.get(
  '/',
  validate({ query: visitQuerySchema }),
  VisitController.listVisits
);

// Get Visit Details: Enforces owner/student scope with ID-probing mitigation (SRS Table 11, Table 22)
visitRouter.get(
  '/:id',
  validate({ params: visitIdParamSchema }),
  VisitController.getVisit
);

// Schedule, complete, or cancel visit: Enforces transitions and role constraints (SRS Table 10, Table 22)
visitRouter.patch(
  '/:id',
  validate({ params: visitIdParamSchema, body: updateVisitSchema }),
  VisitController.updateVisit
);
