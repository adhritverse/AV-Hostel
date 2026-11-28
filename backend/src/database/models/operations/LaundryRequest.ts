import mongoose, { Schema, Document, Types } from 'mongoose';

export type LaundryStatus = 'received' | 'processing' | 'ready' | 'delivered' | 'cancelled';

export interface ILaundryItemCount {
  category: string; // e.g. shirts, trousers, bedsheet, towels
  count: number;
}

export interface ILaundryRequest {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  totalClothCount: number;
  items: ILaundryItemCount[];
  serviceType: 'regular_wash' | 'wash_and_iron' | 'dry_cleaning';
  specialInstructions?: string;
  status: LaundryStatus;
  receivedAt: Date;
  readyAt?: Date;
  deliveredAt?: Date;
  chargeMinor: number; // Integer minor units (0 if complimentary with stay)
  paidStatus: 'free_included' | 'pending' | 'paid';
  processedBy?: Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ILaundryRequestDocument extends Omit<ILaundryRequest, '_id'>, Document {}

const LaundryItemCountSchema = new Schema(
  {
    category: { type: String, required: true },
    count: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const LaundryRequestSchema = new Schema<ILaundryRequestDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    totalClothCount: {
      type: Number,
      required: true,
      min: 1,
    },
    items: {
      type: [LaundryItemCountSchema],
      default: [],
    },
    serviceType: {
      type: String,
      enum: ['regular_wash', 'wash_and_iron', 'dry_cleaning'],
      default: 'regular_wash',
    },
    specialInstructions: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['received', 'processing', 'ready', 'delivered', 'cancelled'],
      default: 'received',
      index: true,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
    readyAt: {
      type: Date,
    },
    deliveredAt: {
      type: Date,
    },
    chargeMinor: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'chargeMinor must be an integer paise amount',
      },
    },
    paidStatus: {
      type: String,
      enum: ['free_included', 'pending', 'paid'],
      default: 'free_included',
    },
    processedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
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

LaundryRequestSchema.index({ propertyId: 1, status: 1 });
LaundryRequestSchema.index({ tenantId: 1, createdAt: -1 });

export const LaundryRequestModel =
  mongoose.models.LaundryRequest ||
  mongoose.model<ILaundryRequestDocument>('LaundryRequest', LaundryRequestSchema);
