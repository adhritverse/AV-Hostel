import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { ExpenseController } from '../controllers/expense.controller';
import {
  recordExpenseSchema,
  verifyExpenseSchema,
  reverseExpenseSchema,
  queryExpensesSchema,
  expenseSummaryQuerySchema,
  expenseIdParamSchema,
} from '../validation/expense.validation';

export const expenseRouter = Router();

expenseRouter.use(requireAuth);
expenseRouter.use(loadUserContextMiddleware);

// Record an expense: Owner, Super Admin, Warden
expenseRouter.post(
  '/',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ body: recordExpenseSchema }),
  ExpenseController.recordExpense
);

// Financial summary: Operating summary & cash flows
expenseRouter.get(
  '/summary',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ query: expenseSummaryQuerySchema }),
  ExpenseController.getFinancialSummary
);

// List expenses with filters and pagination
expenseRouter.get(
  '/',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ query: queryExpensesSchema }),
  ExpenseController.listExpenses
);

// Get single expense details by ID
expenseRouter.get(
  '/:id',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW),
  validate({ params: expenseIdParamSchema }),
  ExpenseController.getExpenseById
);

// Verify or reject an expense: Owner or Super Admin
expenseRouter.patch(
  '/:id/verify',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE),
  validate({ params: expenseIdParamSchema, body: verifyExpenseSchema }),
  ExpenseController.verifyExpense
);

// Reverse a verified expense
expenseRouter.post(
  '/:id/reverse',
  requirePermission(SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE),
  validate({ params: expenseIdParamSchema, body: reverseExpenseSchema }),
  ExpenseController.reverseExpense
);
