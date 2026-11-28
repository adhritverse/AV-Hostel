import {
  ExpenseCategory,
  ExpenseStatus,
  IExpenseReceiptAttachment,
} from '../../../database/models/finance/Expense';

export interface SanitizedExpense {
  id: string;
  propertyId: string;
  propertyName?: string;
  title: string;
  category: ExpenseCategory;
  description?: string;
  amountMinor: number;
  currency: string;
  expenseDate: string;
  accountingPeriod: string;
  vendorName?: string;
  vendorContact?: string;
  vendorGst?: string;
  paymentMode: string;
  referenceNumber?: string;
  receipts: IExpenseReceiptAttachment[];
  status: ExpenseStatus;
  recordedBy: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  reversalReason?: string;
  reversedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseListResponse {
  expenses: SanitizedExpense[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface CategoryExpenseBreakdown {
  category: ExpenseCategory;
  totalMinor: number;
  count: number;
}

export interface PropertyFinancialSummary {
  propertyId: string;
  propertyName?: string;
  accountingPeriod?: string;
  totalIncomeMinor: number; // Sum of verified payments & rent
  totalExpensesMinor: number; // Sum of verified expenses
  netOperatingIncomeMinor: number; // Income - Expenses
  totalDepositsHeldMinor: number;
  expensesByCategory: CategoryExpenseBreakdown[];
}
