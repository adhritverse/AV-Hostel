import { Schema, model, Document, Model, Types } from 'mongoose';
import { ScopeType, SUPPORTED_SCOPES } from '../../../authorization/types';

export interface IUserRoleAssignment extends Document {
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  scopeType: ScopeType;
  scopeIds: string[];
  isActive: boolean;
  assignedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userRoleAssignmentSchema = new Schema<IUserRoleAssignment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleId: {
      type: Schema.Types.ObjectId,
      ref: 'Role',
      required: true,
      index: true,
    },
    scopeType: {
      type: String,
      required: true,
      enum: SUPPORTED_SCOPES,
      index: true,
    },
    scopeIds: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'userRoleAssignments',
  }
);

// Enforce strict single-role per user: exactly one role assignment per user
userRoleAssignmentSchema.index({ userId: 1 }, { unique: true });

export const UserRoleAssignmentModel: Model<IUserRoleAssignment> = model<IUserRoleAssignment>(
  'UserRoleAssignment',
  userRoleAssignmentSchema
);
