import mongoose, { Schema, Document, Types, Model } from 'mongoose';

export type ComplaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'water_supply'
  | 'cleaning'
  | 'ac_repair'
  | 'appliance_repair'
  | 'wifi_internet'
  | 'carpentry'
  | 'painting'
  | 'pest_control'
  | 'food_mess'
  | 'security'
  | 'noise_disturbance'
  | 'general_maintenance'
  | 'other';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ComplaintStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';

export interface IComplaintAttachment {
  assetId?: string;
  url: string;
  fileName?: string;
}

export interface IComplaint {
  _id: Types.ObjectId;
  complaintNumber: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  roomId?: Types.ObjectId;
  bedId?: Types.ObjectId;
  assignedTo?: Types.ObjectId;
  assignedAt?: Date;
  attachments: IComplaintAttachment[];
  resolutionNotes?: string;
  resolvedAt?: Date;
  confirmedAt?: Date;
  rating?: number;
  feedback?: string;
  resolvedBy?: Types.ObjectId;
  closedAt?: Date;
  closedBy?: Types.ObjectId;
  reopenedAt?: Date;
  reopenReason?: string;
  createdBy: Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IComplaintDocument extends Omit<IComplaint, '_id'>, Document {}

const ComplaintAttachmentSchema = new Schema<IComplaintAttachment>(
  {
    assetId: { type: String, trim: true },
    url: { type: String, required: true, trim: true },
    fileName: { type: String, trim: true },
  },
  { _id: false }
);

const ComplaintSchema = new Schema<IComplaintDocument>(
  {
    complaintNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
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
    category: {
      type: String,
      enum: [
        'plumbing',
        'electrical',
        'water_supply',
        'cleaning',
        'ac_repair',
        'appliance_repair',
        'wifi_internet',
        'carpentry',
        'painting',
        'pest_control',
        'food_mess',
        'security',
        'noise_disturbance',
        'general_maintenance',
        'other',
      ],
      default: 'other',
      required: true,
      index: true,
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
      enum: ['open', 'assigned', 'in_progress', 'resolved', 'closed'],
      default: 'open',
      required: true,
      index: true,
    },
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
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
    },
    bedId: {
      type: Schema.Types.ObjectId,
      ref: 'Bed',
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    assignedAt: {
      type: Date,
    },
    attachments: {
      type: [ComplaintAttachmentSchema],
      default: [],
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    closedAt: {
      type: Date,
    },
    closedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reopenedAt: {
      type: Date,
    },
    reopenReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'complaints',
  }
);

// Compound indexes matching SRS §9, §9.2
ComplaintSchema.index({ propertyId: 1, status: 1 });
ComplaintSchema.index({ tenantId: 1, status: 1 });
ComplaintSchema.index({ assignedTo: 1, status: 1 });
ComplaintSchema.index({ propertyId: 1, createdAt: -1 });
ComplaintSchema.index({ status: 1, priority: 1 });

export const ComplaintModel: Model<IComplaintDocument> =
  mongoose.models.Complaint || mongoose.model<IComplaintDocument>('Complaint', ComplaintSchema);
