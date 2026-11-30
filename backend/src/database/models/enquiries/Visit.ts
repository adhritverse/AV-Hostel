import { Schema, model, Document, Model, Types } from 'mongoose';

export type VisitStatus =
  | 'requested'
  | 'scheduled'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface IVisit extends Document {
  enquiryId?: Types.ObjectId; // Optional linked Enquiry._id
  studentId: Types.ObjectId; // User._id of student
  propertyId: Types.ObjectId; // Property._id
  requestedAt: Date; // Requested visit slot or timestamp
  scheduledAt?: Date; // Confirmed appointment date/time
  status: VisitStatus;
  outcome?: string; // Post-visit outcome (e.g. interested, applied, not_interested)
  notes?: string; // Visit notes
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const visitSchema = new Schema<IVisit>(
  {
    enquiryId: {
      type: Schema.Types.ObjectId,
      ref: 'Enquiry',
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    requestedAt: {
      type: Date,
      required: true,
    },
    scheduledAt: {
      type: Date,
    },
    status: {
      type: String,
      required: true,
      enum: ['requested', 'scheduled', 'completed', 'cancelled', 'no_show'],
      default: 'requested',
      index: true,
    },
    outcome: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'visits',
  }
);

visitSchema.index({ studentId: 1, createdAt: -1 });
visitSchema.index({ propertyId: 1, status: 1, scheduledAt: 1 });
visitSchema.index({ enquiryId: 1 });

export const VisitModel: Model<IVisit> = model<IVisit>('Visit', visitSchema);
