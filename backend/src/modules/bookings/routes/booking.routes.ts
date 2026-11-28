import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requireRole, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { ROLE_KEYS } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { bookingSubmissionRateLimiter } from '../../../middleware/rateLimiter';
import { BookingController } from '../controllers/booking.controller';
import {
  createBookingSchema,
  bookingDecisionSchema,
  bookingCancelSchema,
  bookingConfirmSchema,
  bookingQuerySchema,
  bookingIdParamSchema,
} from '../validation/booking.validation';

export const bookingRouter = Router();

// All booking routes require valid authentication and user authorization context
bookingRouter.use(requireAuth);
bookingRouter.use(loadUserContextMiddleware);

// Create Booking Request: Strictly restricted to Student/Tenant role (SRS §4.5, Table 22)
bookingRouter.post(
  '/',
  bookingSubmissionRateLimiter,
  requireRole(ROLE_KEYS.STUDENT_TENANT),
  validate({ body: createBookingSchema }),
  BookingController.createBooking
);

// List Bookings: Accessible according to caller's role scope (SRS Table 11, Table 22)
bookingRouter.get(
  '/',
  validate({ query: bookingQuerySchema }),
  BookingController.listBookings
);

// Get Booking Detail & Timeline: Enforces participant/staff scope with anti-probing 404 (SRS Table 22)
bookingRouter.get(
  '/:id',
  validate({ params: bookingIdParamSchema }),
  BookingController.getBookingById
);

// Decide on Booking Request (Accept/Reject): Owner/Staff grant with booking.request.manage (SRS Table 11, Table 22)
bookingRouter.post(
  '/:id/decision',
  requirePermission(SYSTEM_PERMISSIONS.BOOKINGS_MANAGE),
  validate({ params: bookingIdParamSchema, body: bookingDecisionSchema }),
  BookingController.decideBooking
);

// Cancel Booking Request: Authorized participant with actor and reason (SRS Table 10, Table 22)
bookingRouter.post(
  '/:id/cancel',
  validate({ params: bookingIdParamSchema, body: bookingCancelSchema }),
  BookingController.cancelBooking
);

// Confirm Accepted Booking Request: Participant/staff confirmation (SRS Table 10)
bookingRouter.post(
  '/:id/confirm',
  validate({ params: bookingIdParamSchema, body: bookingConfirmSchema }),
  BookingController.confirmBooking
);
