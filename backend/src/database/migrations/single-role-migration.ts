/**
 * AV Hostel — Single Role Per User Data Migration Script
 * Enforces: ONE USER = EXACTLY ONE PRIMARY ROLE
 *
 * Migration Strategy & Business Validation Policy (Section 7):
 * 1. Identify users with multiple role assignments.
 * 2. Resolve to single authoritative role based on hierarchy:
 *    SUPER_ADMIN > PLATFORM_MANAGER > HOSTEL_OWNER > PROPERTY_MANAGER_WARDEN > STUDENT_TENANT
 * 3. Atomic cleanup: remove superseded role assignments and associated permission grants.
 * 4. Identify users with NO active role assignment:
 *    Safely assign default STUDENT_TENANT role with 'own_record' scope.
 * 5. Re-index: Drop old non-unique index and apply unique index on userId.
 */

import mongoose, { Types } from 'mongoose';
import { UserRoleAssignmentModel } from '../models/access-control/UserRoleAssignment';
import { PermissionGrantModel } from '../models/access-control/PermissionGrant';
import { RoleModel, IRole } from '../models/access-control/Role';
import { UserModel } from '../models/users/User';
import { AuditLogModel } from '../models/audit/AuditLog';
import { ROLE_KEYS, RoleKey } from '../../authorization/types';
import { withRequiredTransaction } from '../transaction';

// Precedence hierarchy for automated multi-role resolution
const ROLE_HIERARCHY: Record<string, number> = {
  [ROLE_KEYS.SUPER_ADMIN]: 5,
  [ROLE_KEYS.PLATFORM_MANAGER]: 4,
  [ROLE_KEYS.HOSTEL_OWNER]: 3,
  [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: 2,
  [ROLE_KEYS.STUDENT_TENANT]: 1,
};

export interface MigrationOptions {
  dryRun?: boolean;
}

export interface UserMigrationFailure {
  userId: string;
  email?: string;
  phase: 'multi_role_migration' | 'no_role_migration' | 'sync_indexes';
  error: string;
}

export interface MigrationReport {
  dryRun: boolean;
  totalUsersChecked: number;
  usersWithMultipleRoles: number;
  usersWithNoRoles: number;
  missingStudentRole: boolean;
  ambiguousOrUnsupportedUsers: Array<{
    userId: string;
    email: string;
    roles: string[];
    reason: string;
  }>;
  resolvedMultiRoleUsers: Array<{
    userId: string;
    email: string;
    previousRoles: string[];
    retainedRole: string;
  }>;
  resolvedNoRoleUsers: Array<{
    userId: string;
    email: string;
    assignedRole: string;
  }>;
  redundantAssignmentsRemoved: number;
  redundantGrantsRemoved: number;
  canCreateUniqueIndex: boolean;
  uniqueIndexSynced: boolean;
  failures: UserMigrationFailure[];
  errors: string[];
}

export async function migrateToSingleRolePerUser(
  actingAdminId?: string,
  options: MigrationOptions = {}
): Promise<MigrationReport> {
  const dryRun = Boolean(options.dryRun);
  const report: MigrationReport = {
    dryRun,
    totalUsersChecked: 0,
    usersWithMultipleRoles: 0,
    usersWithNoRoles: 0,
    missingStudentRole: false,
    ambiguousOrUnsupportedUsers: [],
    resolvedMultiRoleUsers: [],
    resolvedNoRoleUsers: [],
    redundantAssignmentsRemoved: 0,
    redundantGrantsRemoved: 0,
    canCreateUniqueIndex: false,
    uniqueIndexSynced: false,
    failures: [],
    errors: [],
  };

  const users = await UserModel.find({}).lean();
  report.totalUsersChecked = users.length;

  // Ensure default roles exist in database
  const roles = await RoleModel.find({}).lean();
  const roleMapByKey = new Map<string, any>(roles.map((r: any) => [r.key, r]));

  let studentRole = roleMapByKey.get(ROLE_KEYS.STUDENT_TENANT);
  if (!studentRole) {
    if (dryRun) {
      report.missingStudentRole = true;
    } else {
      studentRole = await RoleModel.create({
        key: ROLE_KEYS.STUDENT_TENANT,
        name: 'Student / Tenant',
        description: 'Prospective tenant, applicant, or resident student.',
        isSystemRole: true,
      });
    }
  }

  for (const user of users) {
    const userId = user._id;

    // Fetch all role assignments for this user
    const assignments = await UserRoleAssignmentModel.find({ userId })
      .populate<{ roleId: IRole }>('roleId')
      .sort({ createdAt: -1 });

    if (assignments.length > 1) {
      report.usersWithMultipleRoles++;

      const roleKeys: string[] = assignments.map((a: any) => (a.roleId as IRole)?.key || 'UNKNOWN');
      const hasUnsupportedRole = assignments.some((a: any) => {
        const key = (a.roleId as IRole)?.key;
        return !key || !(key in ROLE_HIERARCHY);
      });

      // Sort assignments by business hierarchy score
      const sorted = [...assignments].sort((a, b) => {
        const roleA = (a.roleId as IRole)?.key || '';
        const roleB = (b.roleId as IRole)?.key || '';
        const scoreA = ROLE_HIERARCHY[roleA] || 0;
        const scoreB = ROLE_HIERARCHY[roleB] || 0;
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
        // If same score, preserve the latest updated assignment
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });

      const primaryAssignment = sorted[0];
      const primaryRoleKey = (primaryAssignment.roleId as IRole)?.key || 'UNKNOWN';
      const primaryScore = ROLE_HIERARCHY[primaryRoleKey] || 0;
      const hasAmbiguousTie = sorted
        .slice(1)
        .some((a) => (ROLE_HIERARCHY[(a.roleId as IRole)?.key || ''] || 0) === primaryScore);

      if (hasUnsupportedRole || hasAmbiguousTie) {
        const reason = hasUnsupportedRole
          ? 'Contains unsupported or missing role key'
          : 'Multiple assignments share the highest hierarchy score';
        report.ambiguousOrUnsupportedUsers.push({
          userId: userId.toString(),
          email: user.email,
          roles: roleKeys,
          reason,
        });
        report.failures.push({
          userId: userId.toString(),
          email: user.email,
          phase: 'multi_role_migration',
          error: `Skipped for manual review: ${reason}`,
        });
        report.errors.push(`User ${userId.toString()} skipped: ${reason}`);
        continue;
      }

      const discardedAssignments = sorted.slice(1);
      const discardedIds = discardedAssignments.map((a) => a._id);

      if (!dryRun) {
        try {
          let grantsDeleted = 0;
          let assignmentsDeleted = 0;

          await withRequiredTransaction(async (session) => {
            // Clean up grants attached to discarded role assignments
            const grantDeleteResult = await PermissionGrantModel.deleteMany(
              { roleAssignmentId: { $in: discardedIds } },
              { session }
            );
            grantsDeleted = grantDeleteResult.deletedCount || 0;

            // Delete discarded role assignments
            const assignDeleteResult = await UserRoleAssignmentModel.deleteMany(
              { _id: { $in: discardedIds } },
              { session }
            );
            assignmentsDeleted = assignDeleteResult.deletedCount || 0;

            // Ensure primary is active
            if (!primaryAssignment.isActive) {
              primaryAssignment.isActive = true;
              await primaryAssignment.save({ session });
            }

            // Record immutable audit event atomically inside the same transaction
            await AuditLogModel.create(
              [
                {
                  actorId: actingAdminId ? new Types.ObjectId(actingAdminId) : userId,
                  activeRole: ROLE_KEYS.SUPER_ADMIN,
                  action: 'user.role.migration_single_role_enforced',
                  entityType: 'user',
                  entityId: userId.toString(),
                  reason: 'System single-role architecture migration',
                  before: { previousRoles: roleKeys },
                  after: { retainedRole: primaryRoleKey },
                  occurredAt: new Date(),
                },
              ],
              { session }
            );
          });

          report.redundantGrantsRemoved += grantsDeleted;
          report.redundantAssignmentsRemoved += assignmentsDeleted;
          report.resolvedMultiRoleUsers.push({
            userId: userId.toString(),
            email: user.email,
            previousRoles: roleKeys.filter((k) => k !== 'UNKNOWN'),
            retainedRole: primaryRoleKey,
          });
        } catch (err: any) {
          const message = `User ${userId.toString()} multi-role migration failed: ${err.message}`;
          report.errors.push(message);
          report.failures.push({
            userId: userId.toString(),
            email: user.email,
            phase: 'multi_role_migration',
            error: err.message,
          });
          continue;
        }
      } else {
        const grantCount = await PermissionGrantModel.countDocuments({
          roleAssignmentId: { $in: discardedIds },
        });
        report.redundantGrantsRemoved += grantCount;
        report.redundantAssignmentsRemoved += discardedIds.length;
        report.resolvedMultiRoleUsers.push({
          userId: userId.toString(),
          email: user.email,
          previousRoles: roleKeys.filter((k) => k !== 'UNKNOWN'),
          retainedRole: primaryRoleKey,
        });
      }
    } else if (assignments.length === 0) {
      report.usersWithNoRoles++;

      if (!dryRun) {
        try {
          if (!studentRole) {
            throw new Error('Default STUDENT_TENANT role not found');
          }

          await withRequiredTransaction(async (session) => {
            // User has zero roles: provision default student_tenant
            await UserRoleAssignmentModel.create(
              [
                {
                  userId,
                  roleId: studentRole._id,
                  scopeType: 'own_record',
                  scopeIds: [],
                  isActive: true,
                },
              ],
              { session }
            );

            await AuditLogModel.create(
              [
                {
                  actorId: actingAdminId ? new Types.ObjectId(actingAdminId) : userId,
                  activeRole: ROLE_KEYS.SUPER_ADMIN,
                  action: 'user.role.migration_default_role_assigned',
                  entityType: 'user',
                  entityId: userId.toString(),
                  reason: 'System default role assignment during migration',
                  after: { assignedRole: ROLE_KEYS.STUDENT_TENANT },
                  occurredAt: new Date(),
                },
              ],
              { session }
            );
          });

          report.resolvedNoRoleUsers.push({
            userId: userId.toString(),
            email: user.email,
            assignedRole: ROLE_KEYS.STUDENT_TENANT,
          });
        } catch (err: any) {
          const message = `User ${userId.toString()} default role assignment failed: ${err.message}`;
          report.errors.push(message);
          report.failures.push({
            userId: userId.toString(),
            email: user.email,
            phase: 'no_role_migration',
            error: err.message,
          });
          continue;
        }
      } else {
        report.resolvedNoRoleUsers.push({
          userId: userId.toString(),
          email: user.email,
          assignedRole: ROLE_KEYS.STUDENT_TENANT,
        });
      }
    }
  }

  report.canCreateUniqueIndex =
    report.errors.length === 0 &&
    report.failures.length === 0 &&
    report.ambiguousOrUnsupportedUsers.length === 0 &&
    (dryRun ? report.usersWithMultipleRoles === 0 : true);

  // Ensure unique index is built cleanly only when not in dryRun and no errors/unresolved users remain
  if (
    !dryRun &&
    report.errors.length === 0 &&
    report.failures.length === 0 &&
    report.ambiguousOrUnsupportedUsers.length === 0
  ) {
    try {
      await UserRoleAssignmentModel.syncIndexes();
      report.uniqueIndexSynced = true;
    } catch (err: any) {
      report.errors.push(`syncIndexes error: ${err.message}`);
      report.failures.push({
        userId: 'system',
        phase: 'sync_indexes',
        error: err.message,
      });
    }
  }

  return report;
}
