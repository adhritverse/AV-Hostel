import mongoose, { Schema, Document, Model } from 'mongoose';

export type CityStatus = 'active' | 'inactive';

export interface ICity extends Document {
  name: string;
  normalizedName: string;
  state: string;
  stateCode?: string;
  country: string;
  countryCode?: string;
  status: CityStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeCityName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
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

// Unique compound index on normalizedName + state + country to prevent duplicate cities
citySchema.index({ normalizedName: 1, state: 1, country: 1 }, { unique: true });
citySchema.index({ status: 1, name: 1 });
citySchema.index({ name: 'text', state: 'text' });

export const CityModel: Model<ICity> =
  mongoose.models.City || mongoose.model<ICity>('City', citySchema);
