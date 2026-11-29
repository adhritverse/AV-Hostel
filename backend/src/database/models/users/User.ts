import { Schema, model, Document, Model } from 'mongoose';
import { normalizeEmail } from '../../../shared/email-normalization.utils';

export type UserStatus = 'active' | 'suspended' | 'pending';

export interface IUser extends Document {
  clerkUserId: string;
  email: string;
  normalizedEmail: string;
  phone?: string;
  displayName: string;
  avatarAssetId?: string;
  status: UserStatus;
  twoFactorEnabled?: boolean;
  lastSeenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    clerkUserId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    normalizedEmail: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    avatarAssetId: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'pending'],
      default: 'active',
      index: true,
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    lastSeenAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

// Pre-validate hook to populate normalizedEmail automatically if not set
userSchema.pre('validate', function () {
  if (this.email && !this.normalizedEmail) {
    try {
      this.normalizedEmail = normalizeEmail(this.email);
    } catch {
      this.normalizedEmail = this.email.trim().toLowerCase();
    }
  }
});

export const UserModel: Model<IUser> = model<IUser>('User', userSchema);
