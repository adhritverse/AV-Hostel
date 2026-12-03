import { Schema, model, Document, Model, Types } from 'mongoose';

export type DelegationInvitationStatus =
  | 'pending'
  | 'accepted'
  | 'revoked'
  | 'expired'
  | 'failed';

export type DelegationInvitationRole = 'hostel_owner' | 'property_manager_warden';

export interface IDelegationInvitation extends Document {
  _id: Types.ObjectId;
  email: string;
  normalizedEmail: string;
  clerkInvitationId: string;
  invitedByUserId: Types.ObjectId;
  intendedRoleKey: DelegationInvitationRole;
  city?: string;
  cityId?: Types.ObjectId | null;
  propertyIds: string[];
  businessName?: string;
  reason?: string;
  status: DelegationInvitationStatus;
  expiresAt: Date;
  acceptedAt?: Date;
  acceptedByUserId?: Types.ObjectId;
  revokedAt?: Date;
  revokedByUserId?: Types.ObjectId;
  lastError?: string;
  webhookEventId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const delegationInvitationSchema = new Schema<IDelegationInvitation>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 255,
    },
    normalizedEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 255,
      index: true,
    },
    clerkInvitationId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    invitedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    intendedRoleKey: {
      type: String,
      required: true,
      enum: ['hostel_owner', 'property_manager_warden'],
      index: true,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
      index: true,
    },
    cityId: {
      type: Schema.Types.ObjectId,
      ref: 'City',
      default: null,
    },
    propertyIds: {
      type: [String],
      default: [],
    },
    businessName: {
      type: String,
      trim: true,
      maxlength: 160,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'accepted', 'revoked', 'expired', 'failed'],
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
    },
    acceptedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    revokedAt: {
      type: Date,
    },
    revokedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    webhookEventId: {
      type: String,
      trim: true,
      maxlength: 255,
    },
  },
  {
    timestamps: true,
    collection: 'delegationInvitations',
  }
);

// Prevent duplicate pending invitations for the same normalized email and intended role
delegationInvitationSchema.index(
  { normalizedEmail: 1, intendedRoleKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
  }
);

delegationInvitationSchema.index({ clerkInvitationId: 1 }, { unique: true });
delegationInvitationSchema.index({ status: 1, expiresAt: 1 });
delegationInvitationSchema.index({ invitedByUserId: 1, createdAt: -1 });

export const DelegationInvitationModel: Model<IDelegationInvitation> =
  model<IDelegationInvitation>('DelegationInvitation', delegationInvitationSchema);
