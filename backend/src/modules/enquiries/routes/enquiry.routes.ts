import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireRole } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { leadSubmissionRateLimiter } from '../../../middleware/rateLimiter';
import { ROLE_KEYS } from '../../../authorization/types';
import { EnquiryController } from '../controllers/enquiry.controller';
import {
  createEnquirySchema,
  updateEnquirySchema,
  enquiryQuerySchema,
  enquiryIdParamSchema,
} from '../validation/enquiry.validation';

export const enquiryRouter = Router();

// All enquiry routes require valid authentication and loaded user authorization context
enquiryRouter.use(requireAuth);
enquiryRouter.use(loadUserContextMiddleware);

// Create Enquiry: Strictly restricted to Student/Tenant role (SRS §4.5, Table 22)
enquiryRouter.post(
  '/',
  leadSubmissionRateLimiter,
  requireRole(ROLE_KEYS.STUDENT_TENANT),
  validate({ body: createEnquirySchema }),
  EnquiryController.createEnquiry
);

// List Enquiries: Accessible according to caller's role scope (SRS Table 11, Table 22)
enquiryRouter.get(
  '/',
  validate({ query: enquiryQuerySchema }),
  EnquiryController.listEnquiries
);

// Get Enquiry Details: Enforces owner/student scope with ID-probing mitigation (SRS Table 11, Table 22)
enquiryRouter.get(
  '/:id',
  validate({ params: enquiryIdParamSchema }),
  EnquiryController.getEnquiry
);

// Update Enquiry Status & Response: Enforces permitted transitions and role constraints (SRS Table 10, Table 22)
enquiryRouter.patch(
  '/:id',
  validate({ params: enquiryIdParamSchema, body: updateEnquirySchema }),
  EnquiryController.updateEnquiry
);
