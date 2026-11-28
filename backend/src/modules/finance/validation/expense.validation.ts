import { z } from 'zod';

export const expenseCategoryEnum = z.enum([
  'maintenance_repairs',
  'utilities_electricity',
  'utilities_water',
  'utilities_internet',
  'staff_salary',
  'food_groceries',
  'cleaning_supplies',
  'property_tax_insurance',
  'marketing_commission',
  'waste_management',
  'security',
  'other',
]);

export const expenseStatusEnum = z.enum([
  'draft',
  'pending_verification',
  'verified',
  'rejected',
  'reversed',
]);

export const paymentModeEnum = z.enum([
  'cash',
  'bank_transfer',
  'upi',
  'cheque',
  'card',
  'other',
]);

export const receiptAttachmentSchema = z.object({
  url: z.string().url(),
  publicId: z.string().optional(),
  filename: z.string().optional(),
  contentType: z.string().optional(),
  fileSize: z.number().int().nonnegative().optional(),
});

export const recordExpenseSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid propertyId ObjectId'),
  title: z.string().min(1).max(200).trim(),
  category: expenseCategoryEnum,
  description: z.string().max(2000).optional(),
  amountMinor: z.number().int().positive('Amount must be a positive integer in minor units (paise)'),
  currency: z.string().default('INR'),
  expenseDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
  accountingPeriod: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Accounting period must be YYYY-MM').optional(),
  vendorName: z.string().max(200).optional(),
  vendorContact: z.string().max(50).optional(),
  vendorGst: z.string().max(30).optional(),
  paymentMode: paymentModeEnum.default('bank_transfer'),
  referenceNumber: z.string().max(100).optional(),
  receipts: z.array(receiptAttachmentSchema).default([]),
});

export const verifyExpenseSchema = z.object({
  action: z.enum(['verify', 'reject']),
  rejectionReason: z.string().max(500).optional(),
});

export const reverseExpenseSchema = z.object({
  reversalReason: z.string().min(5, 'Reversal reason must be at least 5 characters').max(500),
});

export const queryExpensesSchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  category: expenseCategoryEnum.optional(),
  status: expenseStatusEnum.optional(),
  accountingPeriod: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const expenseSummaryQuerySchema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  accountingPeriod: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const expenseIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid expense ID'),
});

export type RecordExpenseDto = z.infer<typeof recordExpenseSchema>;
export type VerifyExpenseDto = z.infer<typeof verifyExpenseSchema>;
export type ReverseExpenseDto = z.infer<typeof reverseExpenseSchema>;
export type QueryExpensesDto = z.infer<typeof queryExpensesSchema>;
export type ExpenseSummaryQueryDto = z.infer<typeof expenseSummaryQuerySchema>;
