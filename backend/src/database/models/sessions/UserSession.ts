import { Schema, model, Document, Model, Types } from 'mongoose';

export interface IUserSession extends Document {
  userId: Types.ObjectId;
  clerkUserId: string;
  clerkSessionId: string;
  sessionVersion: number;
  deviceLabel?: string;
  browser?: string;
  operatingSystem?: string;
  ipAddressHash?: string;
  lastSeenAt: Date;
  revokedAt?: Date;
  revocationReason?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSessionSchema = new Schema<IUserSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clerkUserId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    clerkSessionId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    sessionVersion: {
      type: Number,
      required: true,
      default: 1,
    },
    deviceLabel: {
      type: String,
      trim: true,
    },
    browser: {
      type: String,
      trim: true,
    },
    operatingSystem: {
      type: String,
      trim: true,
    },
    ipAddressHash: {
      type: String,
      trim: true,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
    },
    revocationReason: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'user_sessions',
  }
);

// Compound index for querying active sessions for a user rapidly
userSessionSchema.index({ clerkUserId: 1, isActive: 1 });
userSessionSchema.index({ clerkSessionId: 1, isActive: 1 });

export const UserSessionModel: Model<IUserSession> = model<IUserSession>(
  'UserSession',
  userSessionSchema
);
