import mongoose, { Schema, Document, Types, Model } from 'mongoose';

export type PaymentStatus = 'pending' | 'submitted' | 'verified' | 'rejected' | 'reversed';
export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';

export interface IManualPayment {
  _id: Types.ObjectId;
  invoiceId: Types.ObjectId;
  tenantId: Types.ObjectId;
  propertyId: Types.ObjectId;
  amountMinor: number;
  mode: PaymentMode;
  reference?: string;
  proofAssetId?: string;
  proofUrl?: string;
  status: PaymentStatus;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  verificationNote?: string;
  rejectionReason?: string;
  rejectedBy?: Types.ObjectId;
  rejectedAt?: Date;
  reversedBy?: Types.ObjectId;
  reversedAt?: Date;
  reversalReason?: string;
  idempotencyKey?: string;
  recordedBy: Types.ObjectId;
  paymentDate: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IManualPaymentDocument extends Omit<IManualPayment, '_id'>, Document {}

const ManualPaymentSchema = new Schema<IManualPaymentDocument>(
  {
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true,
    },
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
    },
    mode: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'cheque', 'other'],
      default: 'upi',
      required: true,
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    proofAssetId: {
      type: String,
      trim: true,
    },
    proofUrl: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'submitted', 'verified', 'rejected', 'reversed'],
      default: 'submitted',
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
    verificationNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    rejectedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    rejectedAt: {
      type: Date,
    },
    reversedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reversedAt: {
      type: Date,
    },
    reversalReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    idempotencyKey: {
      type: String,
      trim: true,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    paymentDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    collection: 'manualPayments',
  }
);

// Indexes matching SRS §9.2:
// manualPayments indexed by invoiceId, tenantId and status.
ManualPaymentSchema.index({ invoiceId: 1, tenantId: 1, status: 1 });
ManualPaymentSchema.index({ propertyId: 1, status: 1 });
ManualPaymentSchema.index({ tenantId: 1, createdAt: -1 });
ManualPaymentSchema.index(
  { idempotencyKey: 1, recordedBy: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const ManualPaymentModel: Model<IManualPaymentDocument> =
  mongoose.models.ManualPayment || mongoose.model<IManualPaymentDocument>('ManualPayment', ManualPaymentSchema);
