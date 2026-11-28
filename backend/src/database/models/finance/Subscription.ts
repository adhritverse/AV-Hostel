import mongoose, { Schema, Document, Types } from 'mongoose';

export type PlanBillingCycle = 'monthly' | 'quarterly' | 'annual';
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'expired' | 'cancelled';

export interface ISubscriptionPlan {
  _id: Types.ObjectId;
  planCode: string; // e.g. 'BASIC', 'PRO', 'ENTERPRISE'
  name: string;
  description?: string;
  billingCycle: PlanBillingCycle;
  priceMinor: number; // Integer minor units (paise)
  currency: string;
  maxProperties: number;
  maxBeds: number;
  features: string[]; // e.g. ['expenses', 'services', 'reports_export', 'priority_support']
  isActive: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISubscription {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId; // User ref (Hostel Owner)
  planId: Types.ObjectId; // Ref to SubscriptionPlan
  propertyIds: Types.ObjectId[]; // Scoped properties under this subscription
  status: SubscriptionStatus;
  startDate: Date;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  trialEndsAt?: Date;
  cancelledAt?: Date;
  autoRenew: boolean;
  lastPaymentRef?: string;
  history: {
    action: string;
    fromPlanId?: Types.ObjectId;
    toPlanId?: Types.ObjectId;
    performedBy: Types.ObjectId;
    note?: string;
    occurredAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ISubscriptionPlanDocument extends Omit<ISubscriptionPlan, '_id'>, Document {}
export interface ISubscriptionDocument extends Omit<ISubscription, '_id'>, Document {}

const SubscriptionPlanSchema = new Schema<ISubscriptionPlanDocument>(
  {
    planCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: { type: String, trim: true },
    billingCycle: {
      type: String,
      enum: ['monthly', 'quarterly', 'annual'],
      default: 'monthly',
    },
    priceMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'priceMinor must be an integer paise amount',
      },
    },
    currency: { type: String, default: 'INR', uppercase: true },
    maxProperties: { type: Number, default: 1, min: 1 },
    maxBeds: { type: Number, default: 50, min: 1 },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

const SubscriptionHistoryItemSchema = new Schema(
  {
    action: { type: String, required: true },
    fromPlanId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan' },
    toPlanId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan' },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String },
    occurredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SubscriptionSchema = new Schema<ISubscriptionDocument>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planId: {
      type: Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
      index: true,
    },
    propertyIds: [{ type: Schema.Types.ObjectId, ref: 'Property' }],
    status: {
      type: String,
      enum: ['trial', 'active', 'past_due', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    startDate: { type: Date, required: true },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true, index: true },
    trialEndsAt: { type: Date },
    cancelledAt: { type: Date },
    autoRenew: { type: Boolean, default: true },
    lastPaymentRef: { type: String },
    history: { type: [SubscriptionHistoryItemSchema], default: [] },
  },
  { timestamps: true }
);

SubscriptionSchema.index({ ownerId: 1, status: 1 });

export const SubscriptionPlanModel =
  mongoose.models.SubscriptionPlan ||
  mongoose.model<ISubscriptionPlanDocument>('SubscriptionPlan', SubscriptionPlanSchema);

export const SubscriptionModel =
  mongoose.models.Subscription ||
  mongoose.model<ISubscriptionDocument>('Subscription', SubscriptionSchema);
