import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMigrationLedger extends Document {
  migrationKey: string;
  appliedAt: Date;
  status: 'applied' | 'rolled_back' | 'dry_run';
  createdCityIds: Types.ObjectId[];
  updatedPropertyIds: Types.ObjectId[];
  updatedOwnerIds: Types.ObjectId[];
  updatedPmAssignmentIds: Types.ObjectId[];
  metadata: Record<string, any>;
}

const migrationLedgerSchema = new Schema<IMigrationLedger>(
  {
    migrationKey: {
      type: String,
      required: true,
      index: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['applied', 'rolled_back', 'dry_run'],
      required: true,
      default: 'applied',
    },
    createdCityIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'City',
      },
    ],
    updatedPropertyIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Property',
      },
    ],
    updatedOwnerIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'OwnerProfile',
      },
    ],
    updatedPmAssignmentIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'UserRoleAssignment',
      },
    ],
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'migrationLedgers',
  }
);

migrationLedgerSchema.index({ migrationKey: 1, appliedAt: -1 });

export const MigrationLedgerModel =
  mongoose.models.MigrationLedger ||
  mongoose.model<IMigrationLedger>('MigrationLedger', migrationLedgerSchema);
