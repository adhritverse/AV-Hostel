import { Schema, model, Document, Model, Types } from 'mongoose';

export type OwnerVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface IDocumentRef {
  assetId: string;
  documentType: string;
  originalFilename?: string;
  resourceType?: 'image' | 'raw';
  accessMode?: 'public' | 'authenticated';
  uploadedAt: Date;
}

export interface IOwnerContact {
  phone?: string | null;
  alternatePhone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  cityId?: Types.ObjectId | null;
  state?: string | null;
  pincode?: string | null;
}

export interface IOwnerProfile extends Document {
  userId: Types.ObjectId;
  businessName: string;
  contact: IOwnerContact;
  verificationStatus: OwnerVerificationStatus;
  documentRefs: IDocumentRef[];
  createdAt: Date;
  updatedAt: Date;
}

const documentRefSchema = new Schema<IDocumentRef>(
  {
    assetId: {
      type: String,
      required: true,
      trim: true,
    },
    documentType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    originalFilename: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    resourceType: {
      type: String,
      enum: ['image', 'raw'],
    },
    accessMode: {
      type: String,
      enum: ['public', 'authenticated'],
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const ownerContactSchema = new Schema<IOwnerContact>(
  {
    phone: {
      type: String,
      trim: true,
    },
    alternatePhone: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    address: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    cityId: {
      type: Schema.Types.ObjectId,
      ref: 'City',
      default: null,
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    pincode: {
      type: String,
      trim: true,
      maxlength: 20,
    },
  },
  { _id: false }
);

const ownerProfileSchema = new Schema<IOwnerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
      index: true,
    },
    contact: {
      type: ownerContactSchema,
      default: () => ({}),
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    documentRefs: {
      type: [documentRefSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'ownerProfiles',
  }
);

export const OwnerProfileModel: Model<IOwnerProfile> = model<IOwnerProfile>(
  'OwnerProfile',
  ownerProfileSchema
);
