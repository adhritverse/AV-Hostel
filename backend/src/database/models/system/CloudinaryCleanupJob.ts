import { Schema, model, Document, Model, Types } from 'mongoose';
import { AssetAccessType, AssetResourceType } from '../../../services/cloudinary.service';

export type CleanupJobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';

export interface ICloudinaryCleanupJob extends Document {
  _id: Types.ObjectId;
  publicId: string;
  resourceType: AssetResourceType;
  deliveryType: AssetAccessType;
  entityType: string;
  entityId: string;
  reason: string;
  status: CleanupJobStatus;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: Date;
  lastError?: string;
  completedAt?: Date;
  requestedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const cloudinaryCleanupJobSchema = new Schema<ICloudinaryCleanupJob>(
  {
    publicId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
      enum: ['image', 'raw', 'video', 'auto'],
      default: 'image',
    },
    deliveryType: {
      type: String,
      required: true,
      enum: ['public', 'authenticated'],
      default: 'public',
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'processing', 'completed', 'failed', 'skipped'],
      default: 'pending',
      index: true,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      required: true,
      default: 5,
      min: 1,
    },
    nextRetryAt: {
      type: Date,
      required: true,
      default: () => new Date(),
      index: true,
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    completedAt: {
      type: Date,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'cloudinary_cleanup_jobs',
  }
);

cloudinaryCleanupJobSchema.index({ status: 1, nextRetryAt: 1 });
cloudinaryCleanupJobSchema.index({ publicId: 1, resourceType: 1, deliveryType: 1, status: 1 });

export const CloudinaryCleanupJobModel: Model<ICloudinaryCleanupJob> =
  model<ICloudinaryCleanupJob>('CloudinaryCleanupJob', cloudinaryCleanupJobSchema);
