export type ExpenseCategory =
  | 'maintenance_repairs'
  | 'utilities_electricity'
  | 'utilities_water'
  | 'utilities_internet'
  | 'staff_salary'
  | 'food_groceries'
  | 'cleaning_supplies'
  | 'property_tax_insurance'
  | 'marketing_commission'
  | 'waste_management'
  | 'security'
  | 'other';

export type ExpenseStatus = 'draft' | 'pending_verification' | 'verified' | 'rejected' | 'reversed';

export interface ExpenseReceipt {
  url: string;
  publicId?: string;
  filename?: string;
  contentType?: string;
  fileSize?: number;
}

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
  receipts: ExpenseReceipt[];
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

export interface RecordExpensePayload {
  propertyId: string;
  title: string;
  category: ExpenseCategory;
  description?: string;
  amountMinor: number;
  currency?: string;
  expenseDate: string;
  accountingPeriod?: string;
  vendorName?: string;
  vendorContact?: string;
  vendorGst?: string;
  paymentMode?: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'other';
  referenceNumber?: string;
  receipts?: ExpenseReceipt[];
}

export interface VerifyExpensePayload {
  action: 'verify' | 'reject';
  rejectionReason?: string;
}

export interface ReverseExpensePayload {
  reversalReason: string;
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
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  netOperatingIncomeMinor: number;
  totalDepositsHeldMinor: number;
  expensesByCategory: CategoryExpenseBreakdown[];
}
