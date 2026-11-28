import { Request, Response, NextFunction } from 'express';
import {
  ExpenseService,
  ExpenseNotFoundError,
  UnauthorizedExpenseActionError,
  InvalidExpenseStateError,
} from '../services/expense.service';
import {
  RecordExpenseDto,
  VerifyExpenseDto,
  ReverseExpenseDto,
  QueryExpensesDto,
  ExpenseSummaryQueryDto,
} from '../validation/expense.validation';
import { sendSuccess, sendError } from '../../../shared/response';

export class ExpenseController {
  /**
   * POST /api/v1/expenses
   * Record a new property expense (SRS Stage 3 Part 3.1).
   */
  public static async recordExpense(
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

      const dto = (req.validated?.body || req.body) as RecordExpenseDto;
      const expense = await ExpenseService.recordExpense(userContext, dto);

      sendSuccess(
        res,
        {
          message: 'Expense recorded successfully.',
          expense,
        },
        201
      );
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/expenses
   * List expenses with filters and pagination.
   */
  public static async listExpenses(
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

      const query = (req.validated?.query || req.query) as QueryExpensesDto;
      const result = await ExpenseService.listExpenses(userContext, query);

      sendSuccess(res, result.expenses, 200, {
        pagination: result.pagination,
      });
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/expenses/summary
   * Get property income, expense and cash-flow summary.
   */
  public static async getFinancialSummary(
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

      const query = (req.validated?.query || req.query) as ExpenseSummaryQueryDto;
      const summary = await ExpenseService.getPropertyFinancialSummary(userContext, query);

      sendSuccess(res, { summary }, 200);
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', error.message, 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * GET /api/v1/expenses/:id
   * Get single expense details by ID.
   */
  public static async getExpenseById(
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
      const expense = await ExpenseService.getExpenseById(userContext, id);

      sendSuccess(res, { expense }, 200);
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', 'Expense record not found.', 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      next(error);
    }
  }

  /**
   * PATCH /api/v1/expenses/:id/verify
   * Verify or reject expense (Hostel Owner / Super Admin).
   */
  public static async verifyExpense(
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
      const dto = (req.validated?.body || req.body) as VerifyExpenseDto;
      const expense = await ExpenseService.verifyExpense(userContext, id, dto);

      sendSuccess(
        res,
        {
          message: `Expense ${dto.action === 'verify' ? 'verified' : 'rejected'} successfully.`,
          expense,
        },
        200
      );
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', 'Expense record not found.', 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      if (error instanceof InvalidExpenseStateError) {
        sendError(res, 'INVALID_STATE', error.message, 400);
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/v1/expenses/:id/reverse
   * Reverse a verified expense preserving audit history.
   */
  public static async reverseExpense(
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
      const dto = (req.validated?.body || req.body) as ReverseExpenseDto;
      const expense = await ExpenseService.reverseExpense(userContext, id, dto);

      sendSuccess(
        res,
        {
          message: 'Expense reversed successfully.',
          expense,
        },
        200
      );
    } catch (error) {
      if (error instanceof ExpenseNotFoundError) {
        sendError(res, 'EXPENSE_NOT_FOUND', 'Expense record not found.', 404);
        return;
      }
      if (error instanceof UnauthorizedExpenseActionError) {
        sendError(res, 'FORBIDDEN', error.message, 403);
        return;
      }
      if (error instanceof InvalidExpenseStateError) {
        sendError(res, 'INVALID_STATE', error.message, 400);
        return;
      }
      next(error);
    }
  }
}
