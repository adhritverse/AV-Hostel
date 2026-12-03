import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { migrateToSingleRolePerUser } from '../src/database/migrations/single-role-migration';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel } from '../src/database/models/access-control/Role';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { PermissionGrantModel } from '../src/database/models/access-control/PermissionGrant';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { ROLE_KEYS } from '../src/authorization/types';

describe('Single-Role Migration Safety Tests', () => {
  let originals: Record<string, any> = {};
  let usersDb: any[] = [];
  let rolesDb: any[] = [];
  let assignmentsDb: any[] = [];
  let grantsDb: any[] = [];
  let auditsDb: any[] = [];
  let syncIndexesCalled = false;

  const studentRoleId = new Types.ObjectId();
  const ownerRoleId = new Types.ObjectId();
  const adminRoleId = new Types.ObjectId();

  beforeEach(() => {
    syncIndexesCalled = false;
    usersDb = [];
    rolesDb = [
      { _id: studentRoleId, key: ROLE_KEYS.STUDENT_TENANT, name: 'Student / Tenant' },
      { _id: ownerRoleId, key: ROLE_KEYS.HOSTEL_OWNER, name: 'Hostel Owner' },
      { _id: adminRoleId, key: ROLE_KEYS.SUPER_ADMIN, name: 'Super Admin' },
    ];
    assignmentsDb = [];
    grantsDb = [];
    auditsDb = [];

    originals = {
      userFind: UserModel.find,
      roleFind: RoleModel.find,
      roleCreate: RoleModel.create,
      assignFind: UserRoleAssignmentModel.find,
      assignDeleteMany: UserRoleAssignmentModel.deleteMany,
      assignCreate: UserRoleAssignmentModel.create,
      assignSyncIndexes: UserRoleAssignmentModel.syncIndexes,
      grantDeleteMany: PermissionGrantModel.deleteMany,
      grantCountDocuments: PermissionGrantModel.countDocuments,
      auditCreate: AuditLogModel.create,
    };

    // Realistic in-memory transaction mock with rollback on error
    setRequiredTransactionRunnerForTesting(async (operation) => {
      const snapshotAssignments = assignmentsDb.map((a) => ({ ...a }));
      const snapshotGrants = grantsDb.map((g) => ({ ...g }));
      const snapshotAudits = auditsDb.map((a) => ({ ...a }));
      const fakeSession = { id: 'mock-session' } as any;
      try {
        return await operation(fakeSession);
      } catch (err) {
        assignmentsDb = snapshotAssignments;
        grantsDb = snapshotGrants;
        auditsDb = snapshotAudits;
        throw err;
      }
    });

    (UserModel as any).find = () => ({
      lean: async () => usersDb,
    });

    (RoleModel as any).find = () => ({
      lean: async () => rolesDb,
    });

    (RoleModel as any).create = async (doc: any) => {
      const created = { _id: new Types.ObjectId(), ...doc };
      rolesDb.push(created);
      return created;
    };

    (UserRoleAssignmentModel as any).find = ({ userId }: { userId: Types.ObjectId }) => ({
      populate: () => ({
        sort: async () =>
          assignmentsDb
            .filter((a) => a.userId.toString() === userId.toString())
            .map((a) => ({
              ...a,
              roleId: rolesDb.find((r) => r._id.toString() === a.roleId.toString()) || null,
              save: async function (opts?: any) {
                assert.ok(opts?.session, 'save() must receive transaction session');
                const idx = assignmentsDb.findIndex((x) => x._id.toString() === a._id.toString());
                if (idx >= 0) {
                  assignmentsDb[idx].isActive = this.isActive;
                }
              },
            })),
      }),
    });

    (UserRoleAssignmentModel as any).deleteMany = async (filter: any, opts?: any) => {
      assert.ok(opts?.session, 'UserRoleAssignmentModel.deleteMany must receive transaction session');
      const ids = filter._id.$in.map((id: Types.ObjectId) => id.toString());
      const before = assignmentsDb.length;
      assignmentsDb = assignmentsDb.filter((a) => !ids.includes(a._id.toString()));
      return { deletedCount: before - assignmentsDb.length };
    };

    (UserRoleAssignmentModel as any).create = async (docs: any[], opts?: any) => {
      assert.ok(Array.isArray(docs), 'create() with session must pass an array of docs');
      assert.ok(opts?.session, 'UserRoleAssignmentModel.create must receive transaction session');
      const created = docs.map((d) => ({ _id: new Types.ObjectId(), ...d }));
      assignmentsDb.push(...created);
      return created;
    };

    (UserRoleAssignmentModel as any).syncIndexes = async () => {
      syncIndexesCalled = true;
      return [];
    };

    (PermissionGrantModel as any).deleteMany = async (filter: any, opts?: any) => {
      assert.ok(opts?.session, 'PermissionGrantModel.deleteMany must receive transaction session');
      const ids = filter.roleAssignmentId.$in.map((id: Types.ObjectId) => id.toString());
      const before = grantsDb.length;
      grantsDb = grantsDb.filter((g) => !ids.includes(g.roleAssignmentId.toString()));
      return { deletedCount: before - grantsDb.length };
    };

    (PermissionGrantModel as any).countDocuments = async (filter: any) => {
      const ids = filter.roleAssignmentId.$in.map((id: Types.ObjectId) => id.toString());
      return grantsDb.filter((g) => ids.includes(g.roleAssignmentId.toString())).length;
    };

    (AuditLogModel as any).create = async (docs: any[], opts?: any) => {
      assert.ok(Array.isArray(docs), 'AuditLogModel.create with session must pass an array');
      assert.ok(opts?.session, 'AuditLogModel.create must receive transaction session');
      const created = docs.map((d) => ({ _id: new Types.ObjectId(), ...d }));
      auditsDb.push(...created);
      return created;
    };
  });

  afterEach(() => {
    setRequiredTransactionRunnerForTesting(null);
    UserModel.find = originals.userFind;
    RoleModel.find = originals.roleFind;
    RoleModel.create = originals.roleCreate;
    UserRoleAssignmentModel.find = originals.assignFind;
    UserRoleAssignmentModel.deleteMany = originals.assignDeleteMany;
    UserRoleAssignmentModel.create = originals.assignCreate;
    UserRoleAssignmentModel.syncIndexes = originals.assignSyncIndexes;
    PermissionGrantModel.deleteMany = originals.grantDeleteMany;
    PermissionGrantModel.countDocuments = originals.grantCountDocuments;
    AuditLogModel.create = originals.auditCreate;
  });

  it('dry-run performs zero writes and reports proposed changes, ambiguous roles, and index safety', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'multi@test.com' };
    const u2 = { _id: new Types.ObjectId(), email: 'zero@test.com' };
    usersDb.push(u1, u2);

    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date(1000) };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date(2000) };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a2._id });

    // Remove studentRole to verify dry-run never creates missing roles
    rolesDb = rolesDb.filter((r) => r.key !== ROLE_KEYS.STUDENT_TENANT);

    const report = await migrateToSingleRolePerUser(undefined, { dryRun: true });

    assert.equal(report.dryRun, true);
    assert.equal(report.missingStudentRole, true);
    assert.equal(report.usersWithMultipleRoles, 1);
    assert.equal(report.usersWithNoRoles, 1);
    assert.equal(report.ambiguousOrUnsupportedUsers.length, 1);
    assert.equal(report.redundantAssignmentsRemoved, 0);
    assert.equal(report.redundantGrantsRemoved, 0);
    assert.equal(report.canCreateUniqueIndex, false);
    assert.equal(report.uniqueIndexSynced, false);
    assert.equal(syncIndexesCalled, false);
    assert.equal(assignmentsDb.length, 2);
    assert.equal(grantsDb.length, 1);
    assert.equal(auditsDb.length, 0);
  });

  it('migrates multiple-role and zero-role users atomically and syncs unique index', async () => {
    const uMulti = { _id: new Types.ObjectId(), email: 'multi@test.com' };
    const uZero = { _id: new Types.ObjectId(), email: 'zero@test.com' };
    usersDb.push(uMulti, uZero);

    const aOwner = { _id: new Types.ObjectId(), userId: uMulti._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date(1000) };
    const aStudent = { _id: new Types.ObjectId(), userId: uMulti._id, roleId: studentRoleId, isActive: true, updatedAt: new Date(2000) };
    assignmentsDb.push(aOwner, aStudent);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: aStudent._id });

    const report = await migrateToSingleRolePerUser();

    assert.equal(report.errors.length, 0);
    assert.equal(report.failures.length, 0);
    assert.equal(report.usersWithMultipleRoles, 1);
    assert.equal(report.usersWithNoRoles, 1);
    assert.equal(report.redundantAssignmentsRemoved, 1);
    assert.equal(report.redundantGrantsRemoved, 1);
    assert.equal(report.uniqueIndexSynced, true);
    assert.equal(syncIndexesCalled, true);

    assert.equal(assignmentsDb.length, 2);
    const retainedOwner = assignmentsDb.find((a) => a.userId.toString() === uMulti._id.toString());
    assert.equal(retainedOwner.isActive, true);
    assert.equal(grantsDb.length, 0);
    assert.equal(auditsDb.length, 2);
  });

  it('rolls back completely on permission deletion failure and skips unique index', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'fail-grant@test.com' };
    usersDb.push(u1);
    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date() };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date() };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a2._id });

    (PermissionGrantModel as any).deleteMany = async () => {
      throw new Error('Grant delete failed');
    };

    const report = await migrateToSingleRolePerUser();

    assert.equal(report.failures.length, 1);
    assert.equal(report.failures[0].phase, 'multi_role_migration');
    assert.equal(assignmentsDb.length, 2);
    assert.equal(grantsDb.length, 1);
    assert.equal(auditsDb.length, 0);
    assert.equal(syncIndexesCalled, false);
  });

  it('rolls back completely on assignment deletion failure', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'fail-assign@test.com' };
    usersDb.push(u1);
    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date() };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date() };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a2._id });

    (UserRoleAssignmentModel as any).deleteMany = async () => {
      throw new Error('Assignment delete failed');
    };

    const report = await migrateToSingleRolePerUser();

    assert.equal(report.failures.length, 1);
    assert.equal(grantsDb.length, 1); // Rolled back!
    assert.equal(assignmentsDb.length, 2);
    assert.equal(auditsDb.length, 0);
    assert.equal(syncIndexesCalled, false);
  });

  it('rolls back completely on primary assignment activation failure', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'fail-save@test.com' };
    usersDb.push(u1);
    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date() };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date() };
    assignmentsDb.push(a1, a2);

    const origFind = UserRoleAssignmentModel.find;
    (UserRoleAssignmentModel as any).find = ({ userId }: { userId: Types.ObjectId }) => ({
      populate: () => ({
        sort: async () =>
          assignmentsDb
            .filter((a) => a.userId.toString() === userId.toString())
            .map((a) => ({
              ...a,
              roleId: rolesDb.find((r) => r._id.toString() === a.roleId.toString()) || null,
              save: async () => {
                throw new Error('Save failed');
              },
            })),
      }),
    });

    const report = await migrateToSingleRolePerUser();
    UserRoleAssignmentModel.find = origFind;

    assert.equal(report.failures.length, 1);
    assert.equal(assignmentsDb.length, 2); // Rolled back!
    assert.equal(auditsDb.length, 0);
    assert.equal(syncIndexesCalled, false);
  });

  it('rolls back completely on audit persistence failure', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'fail-audit@test.com' };
    usersDb.push(u1);
    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: false, updatedAt: new Date() };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date() };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a2._id });

    (AuditLogModel as any).create = async () => {
      throw new Error('Audit DB unavailable');
    };

    const report = await migrateToSingleRolePerUser();

    assert.equal(report.failures.length, 1);
    assert.equal(assignmentsDb.length, 2); // Rolled back!
    assert.equal(grantsDb.length, 1); // Rolled back!
    assert.equal(auditsDb.length, 0);
    assert.equal(syncIndexesCalled, false);
  });

  it('is idempotent when rerun on already-migrated users', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'migrated@test.com' };
    usersDb.push(u1);
    assignmentsDb.push({ _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: true, updatedAt: new Date() });

    const report = await migrateToSingleRolePerUser();

    assert.equal(report.errors.length, 0);
    assert.equal(report.usersWithMultipleRoles, 0);
    assert.equal(report.usersWithNoRoles, 0);
    assert.equal(assignmentsDb.length, 1);
    assert.equal(auditsDb.length, 0);
    assert.equal(report.uniqueIndexSynced, true);
  });

  it('skips users with unknown or unsupported role keys and leaves them completely unchanged', async () => {
    const unknownRoleId = new Types.ObjectId();
    rolesDb.push({ _id: unknownRoleId, key: 'LEGACY_CUSTOM_ROLE', name: 'Legacy' });

    const u1 = { _id: new Types.ObjectId(), email: 'unsupported@test.com' };
    usersDb.push(u1);

    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: unknownRoleId, isActive: true, updatedAt: new Date(1000) };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: studentRoleId, isActive: true, updatedAt: new Date(2000) };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a1._id });

    const dryReport = await migrateToSingleRolePerUser(undefined, { dryRun: true });
    assert.equal(dryReport.ambiguousOrUnsupportedUsers.length, 1);
    assert.equal(dryReport.ambiguousOrUnsupportedUsers[0].userId, u1._id.toString());
    assert.equal(dryReport.canCreateUniqueIndex, false);
    assert.equal(dryReport.resolvedMultiRoleUsers.length, 0);

    const liveReport = await migrateToSingleRolePerUser();
    assert.equal(liveReport.ambiguousOrUnsupportedUsers.length, 1);
    assert.equal(liveReport.failures.length, 1);
    assert.equal(liveReport.resolvedMultiRoleUsers.length, 0);
    assert.equal(liveReport.canCreateUniqueIndex, false);
    assert.equal(liveReport.uniqueIndexSynced, false);
    assert.equal(syncIndexesCalled, false);
    assert.equal(assignmentsDb.length, 2);
    assert.equal(grantsDb.length, 1);
    assert.equal(auditsDb.length, 0);
  });

  it('skips users with a tie for the highest hierarchy score and leaves them completely unchanged', async () => {
    const u1 = { _id: new Types.ObjectId(), email: 'tie@test.com' };
    usersDb.push(u1);

    const a1 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: true, updatedAt: new Date(1000) };
    const a2 = { _id: new Types.ObjectId(), userId: u1._id, roleId: ownerRoleId, isActive: true, updatedAt: new Date(2000) };
    assignmentsDb.push(a1, a2);
    grantsDb.push({ _id: new Types.ObjectId(), roleAssignmentId: a1._id });

    const dryReport = await migrateToSingleRolePerUser(undefined, { dryRun: true });
    assert.equal(dryReport.ambiguousOrUnsupportedUsers.length, 1);
    assert.equal(dryReport.canCreateUniqueIndex, false);
    assert.equal(dryReport.resolvedMultiRoleUsers.length, 0);

    const liveReport = await migrateToSingleRolePerUser();
    assert.equal(liveReport.ambiguousOrUnsupportedUsers.length, 1);
    assert.equal(liveReport.failures.length, 1);
    assert.equal(liveReport.resolvedMultiRoleUsers.length, 0);
    assert.equal(liveReport.canCreateUniqueIndex, false);
    assert.equal(liveReport.uniqueIndexSynced, false);
    assert.equal(syncIndexesCalled, false);
    assert.equal(assignmentsDb.length, 2);
    assert.equal(grantsDb.length, 1);
    assert.equal(auditsDb.length, 0);
  });
});
