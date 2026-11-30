import mongoose, { Schema, Document, Types, Model } from 'mongoose';

export type NoticeAudience = 'all' | 'students' | 'residents' | 'staff' | 'floor' | 'block';
export type NoticePriority = 'low' | 'normal' | 'standard' | 'important' | 'urgent';
export type NoticeStatus = 'draft' | 'published' | 'archived';

export interface INoticeAttachment {
  assetId?: string;
  url: string;
  fileName?: string;
}

export interface INotice {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  title: string;
  body: string;
  audience: NoticeAudience;
  targetFloor?: string;
  targetBlock?: string;
  priority: NoticePriority;
  status: NoticeStatus;
  publishedAt: Date;
  expiresAt?: Date;
  attachments?: INoticeAttachment[];
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  deletedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface INoticeDocument extends Omit<INotice, '_id'>, Document {}

const NoticeAttachmentSchema = new Schema<INoticeAttachment>(
  {
    assetId: { type: String, trim: true },
    url: { type: String, required: true, trim: true },
    fileName: { type: String, trim: true },
  },
  { _id: false }
);

const NoticeSchema = new Schema<INoticeDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    audience: {
      type: String,
      enum: ['all', 'students', 'residents', 'staff', 'floor', 'block'],
      default: 'all',
      required: true,
      index: true,
    },
    targetFloor: {
      type: String,
      trim: true,
    },
    targetBlock: {
      type: String,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'standard', 'important', 'urgent'],
      default: 'standard',
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'published',
      required: true,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
    },
    attachments: [NoticeAttachmentSchema],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'notices',
  }
);

NoticeSchema.index({ propertyId: 1, status: 1 });
NoticeSchema.index({ propertyId: 1, publishedAt: -1 });
NoticeSchema.index({ expiresAt: 1 }, { sparse: true });

export const NoticeModel: Model<INoticeDocument> =
  mongoose.models.Notice || mongoose.model<INoticeDocument>('Notice', NoticeSchema);
