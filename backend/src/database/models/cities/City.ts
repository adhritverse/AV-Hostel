import mongoose, { Schema, Document, Model } from 'mongoose';

export type CityStatus = 'active' | 'inactive';

export interface ICity extends Document {
  name: string;
  normalizedName: string;
  state: string;
  normalizedState: string;
  stateCode?: string;
  country: string;
  normalizedCountry: string;
  countryCode?: string;
  status: CityStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Robust string normalization: trims, collapses internal spaces, and lowercases.
 */
export function normalizeLocationString(str: string): string {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeCityName(name: string): string {
  return normalizeLocationString(name);
}

const citySchema = new Schema<ICity>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    normalizedState: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    stateCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 10,
    },
    country: {
      type: String,
      required: true,
      trim: true,
      default: 'India',
      maxlength: 100,
      index: true,
    },
    normalizedCountry: {
      type: String,
      required: true,
      trim: true,
      default: 'india',
      maxlength: 100,
      index: true,
    },
    countryCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'IN',
      maxlength: 10,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'cities',
  }
);

// Pre-save middleware to guarantee normalization consistency
citySchema.pre('save', function () {
  if (this.isModified('name') || !this.normalizedName) {
    this.normalizedName = normalizeLocationString(this.name);
  }
  if (this.isModified('state') || !this.normalizedState) {
    this.normalizedState = normalizeLocationString(this.state);
  }
  if (this.isModified('country') || !this.normalizedCountry) {
    this.normalizedCountry = normalizeLocationString(this.country || 'India');
  }
});

// Unique compound index on normalizedName + normalizedState + normalizedCountry
// Guarantees duplicate prevention even if casing/spacing varies or concurrent inserts occur
citySchema.index({ normalizedName: 1, normalizedState: 1, normalizedCountry: 1 }, { unique: true });
citySchema.index({ status: 1, name: 1 });
citySchema.index({ name: 'text', state: 'text' });

export const CityModel: Model<ICity> =
  mongoose.models.City || mongoose.model<ICity>('City', citySchema);
