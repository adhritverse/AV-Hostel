import { Schema, model, Document, Model, Types } from 'mongoose';

export type PropertyType = 'hostel' | 'pg' | 'apartment' | 'co_living';
export type GenderCategory = 'boys' | 'girls' | 'coed';
export type PropertyStatus = 'draft' | 'active' | 'inactive' | 'archived';
export type PropertyVerificationStatus =
  | 'unverified'
  | 'submitted'
  | 'under_review'
  | 'changes_requested'
  | 'verified'
  | 'rejected';

export type PropertyMediaCategory = 'image' | 'document';

export interface IPropertyDecision {
  decision: 'approve' | 'reject' | 'request_changes';
  reason?: string;
  decidedBy: Types.ObjectId; // User ID of reviewer
  decidedAt: Date;
}

export interface IPropertyVerificationHistoryItem {
  status: PropertyVerificationStatus;
  decision?: 'approve' | 'reject' | 'request_changes' | 'submit';
  reason?: string;
  actorId: Types.ObjectId;
  occurredAt: Date;
}

export interface IPropertyMedia {
  _id?: Types.ObjectId;
  assetId: string; // Cloudinary publicId / asset reference
  category: PropertyMediaCategory;
  caption?: string;
  isCover?: boolean;
  uploadedAt: Date;
}

export interface IGeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface IProperty extends Document {
  ownerId: Types.ObjectId;
  name: string;
  slug: string;
  address: string;
  locality: string;
  city: string;
  cityId?: Types.ObjectId;
  geo?: IGeoPoint;
  propertyType: PropertyType;
  genderCategory: GenderCategory;
  description?: string;
  rules: string[];
  amenities: string[];
  media: IPropertyMedia[];
  status: PropertyStatus;
  verificationStatus: PropertyVerificationStatus;
  submittedAt?: Date;
  publishedAt?: Date;
  verificationDecision?: IPropertyDecision;
  verificationHistory?: IPropertyVerificationHistoryItem[];
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const geoSchema = new Schema<IGeoPoint>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (val: number[]) => Array.isArray(val) && val.length === 2,
        message: 'Coordinates must be an array of two numbers [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const propertySchema = new Schema<IProperty>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    locality: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    cityId: {
      type: Schema.Types.ObjectId,
      ref: 'City',
      index: true,
    },
    geo: {
      type: geoSchema,
      required: false,
    },
    propertyType: {
      type: String,
      required: true,
      enum: ['hostel', 'pg', 'apartment', 'co_living'],
      default: 'hostel',
    },
    genderCategory: {
      type: String,
      required: true,
      enum: ['boys', 'girls', 'coed'],
      default: 'coed',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    rules: {
      type: [String],
      default: [],
    },
    amenities: {
      type: [String],
      default: [],
    },
    media: {
      type: [
        new Schema<IPropertyMedia>(
          {
            assetId: {
              type: String,
              required: true,
              trim: true,
            },
            category: {
              type: String,
              required: true,
              enum: ['image', 'document'],
              default: 'image',
            },
            caption: {
              type: String,
              trim: true,
              maxlength: 200,
            },
            isCover: {
              type: Boolean,
              default: false,
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    status: {
      type: String,
      required: true,
      enum: ['draft', 'active', 'inactive', 'archived'],
      default: 'draft',
      index: true,
    },
    verificationStatus: {
      type: String,
      required: true,
      enum: [
        'unverified',
        'submitted',
        'under_review',
        'changes_requested',
        'verified',
        'rejected',
      ],
      default: 'unverified',
      index: true,
    },
    submittedAt: {
      type: Date,
    },
    publishedAt: {
      type: Date,
    },
    verificationDecision: {
      type: {
        decision: {
          type: String,
          enum: ['approve', 'reject', 'request_changes'],
        },
        reason: {
          type: String,
          trim: true,
          maxlength: 1000,
        },
        decidedBy: {
          type: Schema.Types.ObjectId,
          ref: 'User',
        },
        decidedAt: {
          type: Date,
        },
      },
      _id: false,
      default: undefined,
    },
    verificationHistory: {
      type: [
        {
          status: {
            type: String,
            required: true,
          },
          decision: {
            type: String,
            enum: ['approve', 'reject', 'request_changes', 'submit'],
          },
          reason: {
            type: String,
            trim: true,
            maxlength: 1000,
          },
          actorId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          occurredAt: {
            type: Date,
            default: Date.now,
          },
        },
      ],
      default: [],
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'properties',
  }
);

// Compound indexes according to SRS §9.2
propertySchema.index({ city: 1, locality: 1 });
propertySchema.index({ cityId: 1, status: 1 });
propertySchema.index({ ownerId: 1, status: 1 });
propertySchema.index({ city: 1, status: 1, verificationStatus: 1 });
propertySchema.index({ status: 1, verificationStatus: 1, city: 1 });

export const PropertyModel: Model<IProperty> = model<IProperty>(
  'Property',
  propertySchema
);
