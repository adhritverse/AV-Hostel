import mongoose, { Schema, Document, Types } from 'mongoose';

export type HousekeepingStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
export type HousekeepingPriority = 'low' | 'medium' | 'high' | 'urgent';
export type HousekeepingLocationType = 'room' | 'floor' | 'common_area' | 'washroom' | 'dining';

export interface IHousekeepingTask {
  _id: Types.ObjectId;
  propertyId: Types.ObjectId;
  roomId?: Types.ObjectId;
  floorId?: Types.ObjectId;
  locationType: HousekeepingLocationType;
  title: string;
  description?: string;
  priority: HousekeepingPriority;
  status: HousekeepingStatus;
  scheduledDate: Date;
  assignedStaffId?: Types.ObjectId;
  assignedStaffName?: string;
  completedAt?: Date;
  completedNotes?: string;
  checklist: { item: string; completed: boolean }[];
  createdBy: Types.ObjectId;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IHousekeepingTaskDocument extends Omit<IHousekeepingTask, '_id'>, Document {}

const HousekeepingChecklistSchema = new Schema(
  {
    item: { type: String, required: true },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const HousekeepingTaskSchema = new Schema<IHousekeepingTaskDocument>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
    },
    floorId: {
      type: Schema.Types.ObjectId,
      ref: 'Floor',
    },
    locationType: {
      type: String,
      enum: ['room', 'floor', 'common_area', 'washroom', 'dining'],
      default: 'room',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'assigned', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    scheduledDate: {
      type: Date,
      required: true,
      index: true,
    },
    assignedStaffId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedStaffName: {
      type: String,
      trim: true,
    },
    completedAt: {
      type: Date,
    },
    completedNotes: {
      type: String,
      trim: true,
    },
    checklist: {
      type: [HousekeepingChecklistSchema],
      default: [],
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
  }
);

HousekeepingTaskSchema.index({ propertyId: 1, status: 1 });
HousekeepingTaskSchema.index({ propertyId: 1, scheduledDate: -1 });

export const HousekeepingTaskModel =
  mongoose.models.HousekeepingTask ||
  mongoose.model<IHousekeepingTaskDocument>('HousekeepingTask', HousekeepingTaskSchema);
