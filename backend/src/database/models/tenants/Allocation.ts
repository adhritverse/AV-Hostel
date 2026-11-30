import { Schema, model, Document, Model, Types } from 'mongoose';

export type AllocationStatus = 'active' | 'transferred' | 'completed' | 'cancelled';

/**
 * Authoritative Allocation Model strictly adhering to SRS §9, §9.1, §9.2 and Table 26:
 * allocations: tenantId, propertyId, bedId, startDate, endDate, status, checkInAt, checkOutAt, previousAllocationId
 */
export interface IAllocation extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  propertyId: Types.ObjectId;
  bedId: Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  status: AllocationStatus;
  checkInAt?: Date;
  checkOutAt?: Date;
  previousAllocationId?: Types.ObjectId;
  notes?: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const allocationSchema = new Schema<IAllocation>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    bedId: {
      type: Schema.Types.ObjectId,
      ref: 'Bed',
      required: true,
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
    },
    status: {
      type: String,
      required: true,
      enum: ['active', 'transferred', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
    checkInAt: {
      type: Date,
    },
    checkOutAt: {
      type: Date,
    },
    previousAllocationId: {
      type: Schema.Types.ObjectId,
      ref: 'Allocation',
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
    collection: 'allocations',
  }
);

// Compound indexes strictly per SRS §9.2:
// "allocations indexed by bedId + status and tenantId + status."
allocationSchema.index({ bedId: 1, status: 1 });
allocationSchema.index({ tenantId: 1, status: 1 });
allocationSchema.index({ propertyId: 1, status: 1 });
allocationSchema.index({ propertyId: 1, createdAt: -1 });
allocationSchema.index({ previousAllocationId: 1 }, { sparse: true });

// Partial unique indexes enforcing exactly one active allocation per bed and per tenant
allocationSchema.index(
  { bedId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'active', isDeleted: false },
    name: 'unique_active_bed_allocation',
  }
);
allocationSchema.index(
  { tenantId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'active', isDeleted: false },
    name: 'unique_active_tenant_allocation',
  }
);

export const AllocationModel: Model<IAllocation> = model<IAllocation>('Allocation', allocationSchema);
