import mongoose, { Schema, Document, Types } from 'mongoose';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface IMealSchedule {
  mealType: MealType;
  startTime: string; // "07:30"
  endTime: string; // "09:30"
  description?: string;
}

export interface IPropertyFoodConfig {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  isFoodServiceEnabled: boolean;
  serviceType: 'in_house_mess' | 'catering_partner' | 'none';
  dietaryOptions: string[]; // 'veg', 'non_veg', 'jain', 'egg'
  monthlyPlanCostMinor?: number; // Integer minor units (paise)
  schedule: IMealSchedule[];
  weeklyMenu?: {
    dayOfWeek: number; // 0=Sunday, 1=Monday...
    breakfast?: string;
    lunch?: string;
    dinner?: string;
    snacks?: string;
  }[];
  notes?: string;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPropertyFoodConfigDocument extends Omit<IPropertyFoodConfig, '_id'>, Document {}

const MealScheduleSchema = new Schema(
  {
    mealType: {
      type: String,
      enum: ['breakfast', 'lunch', 'dinner', 'snacks'],
      required: true,
    },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    description: { type: String },
  },
  { _id: false }
);

const WeeklyMenuDaySchema = new Schema(
  {
    dayOfWeek: { type: Number, min: 0, max: 6, required: true },
    breakfast: { type: String },
    lunch: { type: String },
    dinner: { type: String },
    snacks: { type: String },
  },
  { _id: false }
);

const PropertyFoodConfigSchema = new Schema<IPropertyFoodConfigDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      unique: true,
      index: true,
    },
    isFoodServiceEnabled: {
      type: Boolean,
      default: false,
    },
    serviceType: {
      type: String,
      enum: ['in_house_mess', 'catering_partner', 'none'],
      default: 'none',
    },
    dietaryOptions: {
      type: [String],
      default: ['veg'],
    },
    monthlyPlanCostMinor: {
      type: Number,
      default: 0,
      min: 0,
    },
    schedule: {
      type: [MealScheduleSchema],
      default: [],
    },
    weeklyMenu: {
      type: [WeeklyMenuDaySchema],
      default: [],
    },
    notes: {
      type: String,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export const PropertyFoodConfigModel =
  mongoose.models.PropertyFoodConfig ||
  mongoose.model<IPropertyFoodConfigDocument>('PropertyFoodConfig', PropertyFoodConfigSchema);
