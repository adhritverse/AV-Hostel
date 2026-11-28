import mongoose, { Schema, Document, Types } from 'mongoose';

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

export interface IExpenseReceiptAttachment {
  url: string;
  publicId?: string;
  filename?: string;
  contentType?: string;
  fileSize?: number;
}

export interface IExpense {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  title: string;
  category: ExpenseCategory;
  description?: string;
  amountMinor: number; // Integer minor units (e.g. paise)
  currency: string; // Defaults to 'INR'
  expenseDate: Date;
  accountingPeriod: string; // YYYY-MM
  vendorName?: string;
  vendorContact?: string;
  vendorGst?: string;
  paymentMode: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'other';
  referenceNumber?: string;
  receipts: IExpenseReceiptAttachment[];
  status: ExpenseStatus;
  recordedBy: Types.ObjectId; // User who recorded expense
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  rejectionReason?: string;
  reversalReason?: string;
  reversedAt?: Date;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IExpenseDocument extends Omit<IExpense, '_id'>, Document {}

const ExpenseReceiptAttachmentSchema = new Schema<IExpenseReceiptAttachment>(
  {
    url: { type: String, required: true },
    publicId: { type: String },
    filename: { type: String },
    contentType: { type: String },
    fileSize: { type: Number },
  },
  { _id: false }
);

const ExpenseSchema = new Schema<IExpenseDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: [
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
      ],
      index: true,
    },
    description: {
      type: String,
      trim: true,
    },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'amountMinor must be an integer paise amount',
      },
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    expenseDate: {
      type: Date,
      required: true,
      index: true,
    },
    accountingPeriod: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/, // Format YYYY-MM
      index: true,
    },
    vendorName: {
      type: String,
      trim: true,
    },
    vendorContact: {
      type: String,
      trim: true,
    },
    vendorGst: {
      type: String,
      trim: true,
    },
    paymentMode: {
      type: String,
      enum: ['cash', 'bank_transfer', 'upi', 'cheque', 'card', 'other'],
      default: 'bank_transfer',
    },
    referenceNumber: {
      type: String,
      trim: true,
    },
    receipts: {
      type: [ExpenseReceiptAttachmentSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'pending_verification', 'verified', 'rejected', 'reversed'],
      default: 'verified',
      index: true,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    verifiedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
    },
    reversalReason: {
      type: String,
    },
    reversedAt: {
      type: Date,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

ExpenseSchema.index({ propertyId: 1, accountingPeriod: 1 });
ExpenseSchema.index({ propertyId: 1, expenseDate: -1 });

export const ExpenseModel =
  mongoose.models.Expense || mongoose.model<IExpenseDocument>('Expense', ExpenseSchema);
