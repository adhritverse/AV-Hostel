import { Schema, model, Document, Model, Types } from 'mongoose';

export type BedStatus =
  | 'available'
  | 'held'
  | 'reserved'
  | 'booked'
  | 'occupied'
  | 'notice_period'
  | 'maintenance'
  | 'blocked';

export interface IBed extends Document {
  propertyId: Types.ObjectId;
  roomId: Types.ObjectId;
  bedCode: string;
  status: BedStatus;
  rentAmountMinor: number; // Integer minor units (e.g. paisa/cents) per SRS §9
  depositAmountMinor: number; // Integer minor units per SRS §9
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const bedSchema = new Schema<IBed>(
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
      required: true,
      index: true,
    },
    bedCode: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 50,
    },
    status: {
      type: String,
      required: true,
      enum: ['available', 'held', 'reserved', 'booked', 'occupied', 'notice_period', 'maintenance', 'blocked'],
      default: 'available',
      index: true,
    },
    rentAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'rentAmountMinor must be an integer minor unit',
      },
    },
    depositAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'depositAmountMinor must be an integer minor unit',
      },
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'beds',
  }
);

bedSchema.index(
  { roomId: 1, bedCode: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
bedSchema.index({ propertyId: 1, status: 1 });
bedSchema.index({ propertyId: 1, status: 1, rentAmountMinor: 1 });

export const BedModel: Model<IBed> = model<IBed>('Bed', bedSchema);
