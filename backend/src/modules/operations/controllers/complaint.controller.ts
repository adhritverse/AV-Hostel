import { Request, Response, NextFunction } from 'express';
import {
  ComplaintService,
  ComplaintNotFoundError,
  InvalidComplaintStateError,
  UnauthorizedComplaintActionError,
  ComplaintValidationError,
  DuplicateComplaintError,
} from '../services/complaint.service';
import {
  CreateComplaintDto,
  UpdateComplaintDto,
  AddComplaintEventDto,
  ComplaintQueryDto,
} from '../validation/complaint.validation';
import { sendSuccess, sendError } from '../../../shared/response';
import { TransactionRequiredError } from '../../../database/transaction';

export class ComplaintController {
  /**
   * POST /api/v1/complaints
   * Create a complaint (SRS §7.6 Table 23).
   */
  public static async createComplaint(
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

      const dto = (req.validated?.body || req.body) as CreateComplaintDto;
      const complaint = await ComplaintService.createComplaint(userContext, dto);

      sendSuccess(
        res,
        {
          message: 'Complaint submitted successfully.',
          complaint,
        },
        201
      );
    } catch (error) {
      if (error instanceof UnauthorizedComplaintActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof DuplicateComplaintError) {
        sendError(res, 'DUPLICATE_COMPLAINT', error.message, 409);
        return;
      }

      if (error instanceof ComplaintValidationError) {
        sendError(res, error.code, error.message, error.statusCode, error.details);
        return;
      }

      if (error instanceof Error && error.message.includes('not have an active tenancy')) {
        sendError(res, 'INELIGIBLE_TENANT', error.message, 400);
        return;
      }

      if (error instanceof Error && error.message.includes('not belong')) {
        sendError(res, 'INVALID_RELATIONSHIP', error.message, 400);
        return;
      }

      next(error);
    }
  }

  /**
   * GET /api/v1/complaints
   * List complaints visible within caller's scope (SRS Table 23).
   */
  public static async listComplaints(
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

      const query = (req.validated?.query || req.query) as ComplaintQueryDto;
      const result = await ComplaintService.listComplaints(userContext, query);

      sendSuccess(res, result.complaints, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/complaints/:id
   * Get single complaint detail with timeline events (anti-probing 404).
   */
  public static async getComplaintById(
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

      const id = req.params.id as string;
      const complaint = await ComplaintService.getComplaintById(userContext, id);

      sendSuccess(res, { complaint }, 200);
    } catch (error) {
      if (error instanceof ComplaintNotFoundError) {
        sendError(res, 'COMPLAINT_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }

  /**
   * PATCH /api/v1/complaints/:id
   * Assign, update, resolve, or reopen complaint (SRS line 354, Table 23).
   */
  public static async updateComplaint(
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

      const id = req.params.id as string;
      const dto = (req.validated?.body || req.body) as UpdateComplaintDto;
      const complaint = await ComplaintService.updateComplaint(userContext, id, dto);

      sendSuccess(
        res,
        {
          message: 'Complaint updated successfully.',
          complaint,
        },
        200
      );
    } catch (error) {
      if (error instanceof UnauthorizedComplaintActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }

      if (error instanceof ComplaintNotFoundError) {
        sendError(res, 'COMPLAINT_NOT_FOUND', error.message, 404);
        return;
      }

      if (error instanceof InvalidComplaintStateError) {
        sendError(res, 'INVALID_COMPLAINT_STATE', error.message, 400);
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
   * POST /api/v1/complaints/:id/events
   * Add comment or note to complaint timeline.
   */
  public static async addEventNote(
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

      const id = req.params.id as string;
      const dto = (req.validated?.body || req.body) as AddComplaintEventDto;
      const event = await ComplaintService.addEventNote(userContext, id, dto);

      sendSuccess(
        res,
        {
          message: 'Note added to complaint timeline.',
          event,
        },
        201
      );
    } catch (error) {
      if (error instanceof ComplaintNotFoundError) {
        sendError(res, 'COMPLAINT_NOT_FOUND', error.message, 404);
        return;
      }

      next(error);
    }
  }
}
