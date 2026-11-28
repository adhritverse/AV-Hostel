import mongoose, { Schema, Document, Types } from 'mongoose';

export type CommissionStatus = 'pending' | 'payable' | 'paid' | 'reversed';

export interface ICommission {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  propertyId: Types.ObjectId;
  ownerId: Types.ObjectId;
  bookingAmountMinor: number; // Integer minor units (paise)
  commissionRateBasisPoints: number; // e.g. 500 = 5.00% (basis points prevent float precision loss)
  commissionAmountMinor: number; // Integer minor units (paise)
  currency: string;
  status: CommissionStatus;
  payoutRef?: string;
  payoutDate?: Date;
  reversalReason?: string;
  reversedAt?: Date;
  history: {
    status: CommissionStatus;
    actorId: Types.ObjectId;
    note?: string;
    occurredAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ICommissionDocument extends Omit<ICommission, '_id'>, Document {}

const CommissionHistorySchema = new Schema(
  {
    status: {
      type: String,
      enum: ['pending', 'payable', 'paid', 'reversed'],
      required: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String },
    occurredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const CommissionSchema = new Schema<ICommissionDocument>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true, // Prevents duplicate commission records per booking
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookingAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'bookingAmountMinor must be an integer paise amount',
      },
    },
    commissionRateBasisPoints: {
      type: Number,
      required: true,
      min: 0,
      max: 10000, // 0% to 100%
      validate: {
        validator: Number.isInteger,
        message: 'commissionRateBasisPoints must be an integer (e.g. 500 = 5%)',
      },
    },
    commissionAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'commissionAmountMinor must be an integer paise amount',
      },
    },
    currency: { type: String, default: 'INR', uppercase: true },
    status: {
      type: String,
      enum: ['pending', 'payable', 'paid', 'reversed'],
      default: 'pending',
      index: true,
    },
    payoutRef: { type: String },
    payoutDate: { type: Date },
    reversalReason: { type: String },
    reversedAt: { type: Date },
    history: { type: [CommissionHistorySchema], default: [] },
  },
  { timestamps: true }
);

CommissionSchema.index({ ownerId: 1, status: 1 });
CommissionSchema.index({ propertyId: 1, createdAt: -1 });

export const CommissionModel =
  mongoose.models.Commission ||
  mongoose.model<ICommissionDocument>('Commission', CommissionSchema);
