import { Schema, model, Document, Model, Types } from 'mongoose';

export type TenantStatus = 'active' | 'inactive' | 'pending' | 'moved_out';
export type TenantInvitationStatus = 'none' | 'pending' | 'accepted' | 'expired';

export interface ITenantProfileSnapshot {
  fullName: string;
  email: string;
  phone?: string;
  idProofType?: string;
  idProofNumber?: string;
}

export interface ITenantEmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

/**
 * Authoritative Tenant Model strictly adhering to SRS §9, §9.1 and Table 26:
 * tenants: userId (optional), propertyId, bookingId, profileSnapshot, emergencyContact, status
 */
export interface ITenant extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  propertyId: Types.ObjectId;
  bookingId?: Types.ObjectId;
  profileSnapshot: ITenantProfileSnapshot;
  emergencyContact?: ITenantEmergencyContact;
  moveInDate?: Date;
  expectedMoveOutDate?: Date;
  actualMoveOutDate?: Date;
  status: TenantStatus;
  invitationStatus: TenantInvitationStatus;
  invitationToken?: string;
  invitationSentAt?: Date;
  invitationAcceptedAt?: Date;
  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenant>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      sparse: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      sparse: true,
    },
    profileSnapshot: {
      fullName: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 150,
      },
      email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 254,
      },
      phone: {
        type: String,
        trim: true,
        maxlength: 30,
      },
      idProofType: {
        type: String,
        trim: true,
        maxlength: 50,
      },
      idProofNumber: {
        type: String,
        trim: true,
        maxlength: 100,
      },
    },
    emergencyContact: {
      name: {
        type: String,
        trim: true,
        maxlength: 150,
      },
      relationship: {
        type: String,
        trim: true,
        maxlength: 50,
      },
      phone: {
        type: String,
        trim: true,
        maxlength: 30,
      },
    },
    status: {
      type: String,
      required: true,
      enum: ['active', 'inactive', 'pending', 'moved_out'],
      default: 'active',
      index: true,
    },
    invitationStatus: {
      type: String,
      enum: ['none', 'pending', 'accepted', 'expired'],
      default: 'none',
      index: true,
    },
    invitationToken: {
      type: String,
      trim: true,
      sparse: true,
      index: true,
    },
    invitationSentAt: {
      type: Date,
    },
    invitationAcceptedAt: {
      type: Date,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      sparse: true,
    },
    moveInDate: {
      type: Date,
      index: true,
    },
    expectedMoveOutDate: {
      type: Date,
    },
    actualMoveOutDate: {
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
    collection: 'tenants',
  }
);

// Compound indexes strictly per SRS §9.2 and Table 26
tenantSchema.index({ propertyId: 1, status: 1 });
tenantSchema.index({ propertyId: 1, createdAt: -1 });
tenantSchema.index({ userId: 1, propertyId: 1 });
tenantSchema.index({ propertyId: 1, 'profileSnapshot.email': 1 });
tenantSchema.index({ 'profileSnapshot.email': 1, userId: 1 });
tenantSchema.index(
  { propertyId: 1, bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: { bookingId: { $type: 'objectId' } },
  }
);

export const TenantModel: Model<ITenant> = model<ITenant>('Tenant', tenantSchema);
