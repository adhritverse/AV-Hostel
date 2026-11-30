import mongoose, { Schema, Document, Types, Model } from 'mongoose';

export type MaintenancePriority = 'low' | 'medium' | 'high' | 'urgent';

export type MaintenanceStatus = 'open' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

export interface IMaintenanceTask {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  complaintId?: Types.ObjectId;
  roomId?: Types.ObjectId;
  bedId?: Types.ObjectId;
  title: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assigneeId?: Types.ObjectId;
  assigneeName?: string;
  costMinor?: number;
  proofAssetId?: string;
  proofUrl?: string;
  scheduledDate?: Date;
  completedAt?: Date;
  completedBy?: Types.ObjectId;
  cancelledAt?: Date;
  cancelledBy?: Types.ObjectId;
  cancellationReason?: string;
  notes?: string;
  createdBy: Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMaintenanceTaskDocument extends Omit<IMaintenanceTask, '_id'>, Document {}

const MaintenanceTaskSchema = new Schema<IMaintenanceTaskDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    complaintId: {
      type: Schema.Types.ObjectId,
      ref: 'Complaint',
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
    },
    bedId: {
      type: Schema.Types.ObjectId,
      ref: 'Bed',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'assigned', 'in_progress', 'completed', 'cancelled'],
      default: 'open',
      required: true,
      index: true,
    },
    assigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    assigneeName: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    costMinor: {
      type: Number,
      min: 0,
      default: 0,
    },
    proofAssetId: {
      type: String,
      trim: true,
    },
    proofUrl: {
      type: String,
      trim: true,
    },
    scheduledDate: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    completedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    cancelledAt: {
      type: Date,
    },
    cancelledBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'maintenanceTasks',
  }
);

// Compound indexes matching SRS §9:
// maintenanceTasks: propertyId, complaintId, title, description, priority, assigneeId, costMinor, status, proofAssetId
MaintenanceTaskSchema.index({ propertyId: 1, status: 1 });
MaintenanceTaskSchema.index({ propertyId: 1, createdAt: -1 });
MaintenanceTaskSchema.index({ complaintId: 1 }, { sparse: true });
MaintenanceTaskSchema.index({ assigneeId: 1, status: 1 });
MaintenanceTaskSchema.index({ status: 1, priority: 1 });

export const MaintenanceTaskModel: Model<IMaintenanceTaskDocument> =
  mongoose.models.MaintenanceTask ||
  mongoose.model<IMaintenanceTaskDocument>('MaintenanceTask', MaintenanceTaskSchema);
