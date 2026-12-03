import { Request, Response, NextFunction } from 'express';
import {
  BookingService,
  BookingNotFoundError,
  IneligiblePropertyError,
  BedUnavailableError,
  BookingConflictError,
  InvalidAssociationError,
  InvalidBookingWorkflowStateError,
  UnauthorizedBookingAccessError,
} from '../services/booking.service';
import {
  CreateBookingDto,
  BookingDecisionDto,
  BookingCancelDto,
  BookingConfirmDto,
  BookingQueryDto,
  BookingIdParamDto,
} from '../validation/booking.validation';
import { sendSuccess, sendError } from '../../../shared/response';
import { TransactionRequiredError } from '../../../database/transaction';

export class BookingController {
  /**
   * POST /api/v1/bookings
   * Create a booking request with idempotency key (SRS Table 22).
   */
  public static async createBooking(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const studentUserId = req.userContext?.internalUserId;
      if (!studentUserId) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const dto = (req.validated?.body || req.body) as CreateBookingDto;

      // Extract idempotency key from header if not provided in body (SRS §7.5)
      const idempotencyHeader = req.headers['x-idempotency-key'];
      if (!dto.idempotencyKey && idempotencyHeader && typeof idempotencyHeader === 'string') {
        dto.idempotencyKey = idempotencyHeader.trim();
      }

      const booking = await BookingService.createBooking(studentUserId, dto);

      sendSuccess(
        res,
        {
          message: 'Booking request created successfully.',
          booking,
        },
        201
      );
    } catch (error) {
      if (error instanceof IneligiblePropertyError) {
        sendError(res, 'INELIGIBLE_PROPERTY', error.message, 400);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof BookingConflictError) {
        sendError(res, 'BOOKING_CONFLICT', error.message, 409);
        return;
      }

      if (error instanceof InvalidAssociationError) {
        sendError(res, 'INVALID_ASSOCIATION', error.message, 400);
        return;
      }

      if (error instanceof Error && error.message.includes('Invalid booking dates')) {
        sendError(res, 'INVALID_BOOKING_DATES', error.message, 400);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/bookings
   * List bookings scoped to caller role (SRS Table 11, Table 22).
   */
  public static async listBookings(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const query = (req.validated?.query || req.query) as BookingQueryDto;
      const result = await BookingService.listBookings(userContext, query);

      sendSuccess(res, result.bookings, 200, {
        pagination: result.pagination,
        ...(result.statusCounts ? { statusCounts: result.statusCounts } : {}),
        ...(result.filterOptions ? { filterOptions: result.filterOptions } : {}),
      });
    } catch (error) {
      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/bookings/:id
   * Retrieve single booking with timeline and anti-probing 404 (SRS Table 22).
   */
  public static async getBookingById(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as BookingIdParamDto;
      const bookingId = Array.isArray(params.id) ? params.id[0] : params.id;

      const booking = await BookingService.getBookingById(bookingId, userContext);
      sendSuccess(res, booking, 200);
    } catch (error) {
      if (error instanceof BookingNotFoundError) {
        sendError(res, 'BOOKING_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/bookings/:id/decision
   * Accept or reject a booking request (SRS Table 22).
   */
  public static async decideBooking(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as BookingIdParamDto;
      const bookingId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as BookingDecisionDto;

      const booking = await BookingService.decideBooking(bookingId, dto, userContext);

      sendSuccess(
        res,
        {
          message: `Booking request ${dto.decision === 'accept' ? 'accepted' : 'rejected'} successfully.`,
          booking,
        },
        200
      );
    } catch (error) {
      if (error instanceof BookingNotFoundError) {
        sendError(res, 'BOOKING_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidBookingWorkflowStateError) {
        sendError(res, 'INVALID_WORKFLOW_STATE', error.message, 400);
        return;
      }

      if (error instanceof BookingConflictError) {
        sendError(res, 'BOOKING_CONFLICT', error.message, 409);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof UnauthorizedBookingAccessError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/bookings/:id/cancel
   * Cancel booking with actor and reason (SRS Table 22).
   */
  public static async cancelBooking(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as BookingIdParamDto;
      const bookingId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as BookingCancelDto;

      const booking = await BookingService.cancelBooking(bookingId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Booking cancelled successfully.',
          booking,
        },
        200
      );
    } catch (error) {
      if (error instanceof BookingNotFoundError) {
        sendError(res, 'BOOKING_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidBookingWorkflowStateError) {
        sendError(res, 'INVALID_WORKFLOW_STATE', error.message, 400);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof BookingConflictError) {
        sendError(res, 'BOOKING_CONFLICT', error.message, 409);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }

  /**
   * POST /api/v1/bookings/:id/confirm
   * Confirm an accepted booking request (SRS Table 10: accepted → confirmed).
   */
  public static async confirmBooking(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userContext = req.userContext;
      if (!userContext) {
        sendError(res, 'UNAUTHORIZED', 'Authentication context required.', 401);
        return;
      }

      const params = (req.validated?.params || req.params) as BookingIdParamDto;
      const bookingId = Array.isArray(params.id) ? params.id[0] : params.id;
      const dto = (req.validated?.body || req.body) as BookingConfirmDto;

      const booking = await BookingService.confirmBooking(bookingId, dto, userContext);

      sendSuccess(
        res,
        {
          message: 'Booking confirmed successfully.',
          booking,
        },
        200
      );
    } catch (error) {
      if (error instanceof BookingNotFoundError) {
        sendError(res, 'BOOKING_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidBookingWorkflowStateError) {
        sendError(res, 'INVALID_WORKFLOW_STATE', error.message, 400);
        return;
      }

      if (error instanceof BedUnavailableError) {
        sendError(res, 'BED_UNAVAILABLE', error.message, 400);
        return;
      }

      if (error instanceof BookingConflictError) {
        sendError(res, 'BOOKING_CONFLICT', error.message, 409);
        return;
      }

      if (error instanceof TransactionRequiredError) {
        sendError(res, 'TRANSACTION_REQUIRED', error.message, 503);
        return;
      }

      next(error);
    }
  }
}
