/**
 * Single Role Per User Architecture & Enforcement Tests
 * Enforces: ONE USER = EXACTLY ONE PRIMARY ROLE
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { AdminUserService } from '../src/modules/admin/services/admin-user.service';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel, PermissionGrantModel } from '../src/database/models/access-control';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { migrateToSingleRolePerUser } from '../src/database/migrations/single-role-migration';

describe('Enforce Strict Single Role Per User (One User = One Role)', () => {
  const superAdminContext: UserAuthorizationContext = {
    internalUserId: new Types.ObjectId().toString(),
    clerkUserId: 'admin_clerk_123',
    email: 'admin@avhostel.internal',
    displayName: 'Super Admin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: {
      assignmentId: 'assign-sa',
      roleKey: ROLE_KEYS.SUPER_ADMIN,
      roleName: 'Super Admin',
      scopeType: 'platform_all',
      scopeIds: [],
    },
    availableRoleAssignments: [],
    explicitGrants: new Map(),
  };

  it('1. Role replacement atomically removes previous role assignment and grants', async () => {
    const testUserId = new Types.ObjectId();
    const mockUser = {
      _id: testUserId,
      email: 'student@avhostel.internal',
      displayName: 'Test Student',
      clerkUserId: 'user_student_123',
    };

    let userRoleAssignments: any[] = [
      {
        _id: new Types.ObjectId(),
        userId: testUserId,
        roleId: new Types.ObjectId(),
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ];

    let permissionGrants: any[] = [
      {
        _id: new Types.ObjectId(),
        roleAssignmentId: userRoleAssignments[0]._id,
        permissionKey: 'booking.reservation.create',
      },
    ];

    // Mock models
    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFind = UserRoleAssignmentModel.find;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;
    const origAssignmentFindOneAndUpdate = UserRoleAssignmentModel.findOneAndUpdate;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;
    const origAuditCreate = AuditLogModel.create;
    const origGetUserWithRoles = AdminUserService.getUserWithRoles;

    const fakeSession = { id: 'session-1' } as any;
    setRequiredTransactionRunnerForTesting(async (op) => op(fakeSession));

    try {
      UserModel.findById = (() => ({
        session: async () => mockUser,
      })) as any;
      RoleModel.findOne = (() => ({
        session: async () => ({
          _id: new Types.ObjectId(),
          key: ROLE_KEYS.HOSTEL_OWNER,
          name: 'Hostel Owner',
        }),
      })) as any;

      UserRoleAssignmentModel.find = (() => ({
        session: async () => userRoleAssignments,
      })) as any;
      UserRoleAssignmentModel.findOne = (() => ({
        session: async () => null,
      })) as any;
      PermissionGrantModel.deleteMany = (async (_filter: any, opts: any) => {
        assert.strictEqual(opts?.session, fakeSession);
        permissionGrants = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.findOneAndUpdate = (async (_filter: any, update: any, opts: any) => {
        assert.strictEqual(opts?.session, fakeSession);
        const newAssign = {
          _id: userRoleAssignments[0]?._id || new Types.ObjectId(),
          userId: testUserId,
          ...update.$set,
        };
        userRoleAssignments = [newAssign];
        return newAssign;
      }) as any;
      AuditLogModel.create = (async (_docs: any, opts: any) => {
        assert.strictEqual(opts?.session, fakeSession);
        return _docs;
      }) as any;

      AdminUserService.getUserWithRoles = (async () => ({
        id: testUserId.toString(),
        displayName: mockUser.displayName,
        email: mockUser.email,
        roleAssignments: [
          {
            id: userRoleAssignments[0]._id.toString(),
            roleKey: ROLE_KEYS.HOSTEL_OWNER,
            roleName: 'Hostel Owner',
            scopeType: 'owned_property',
            scopeIds: [],
            isActive: true,
          },
        ],
      })) as any;

      const updated = await AdminUserService.assignRole(
        testUserId.toString(),
        ROLE_KEYS.HOSTEL_OWNER,
        'owned_property',
        [],
        superAdminContext
      );

      // Verify exact single role returned
      assert.strictEqual(updated.roleAssignments.length, 1);
      assert.strictEqual(updated.roleAssignments[0].roleKey, ROLE_KEYS.HOSTEL_OWNER);
      assert.strictEqual(userRoleAssignments.length, 1);
      assert.strictEqual(permissionGrants.length, 0); // old grants cleared
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
      UserRoleAssignmentModel.findOneAndUpdate = origAssignmentFindOneAndUpdate;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
      AuditLogModel.create = origAuditCreate;
      AdminUserService.getUserWithRoles = origGetUserWithRoles;
    }
  });

  it('2. Self-lockout safeguard: Super Admin cannot demote their own account', async () => {
    const adminUserId = new Types.ObjectId(superAdminContext.internalUserId);
    const mockAdmin = {
      _id: adminUserId,
      email: 'admin@avhostel.internal',
      clerkUserId: superAdminContext.clerkUserId,
      displayName: 'Super Admin',
    };

    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;

    setRequiredTransactionRunnerForTesting(async (op) => op({ id: 'session-2' } as any));

    try {
      UserModel.findById = (() => ({
        session: async () => mockAdmin,
      })) as any;
      RoleModel.findOne = (() => ({
        session: async () => ({
          _id: new Types.ObjectId(),
          key: ROLE_KEYS.STUDENT_TENANT,
          name: 'Student / Tenant',
        }),
      })) as any;

      UserRoleAssignmentModel.findOne = (() => ({
        populate: () => ({
          session: async () => ({
            roleId: { key: ROLE_KEYS.SUPER_ADMIN },
          }),
        }),
      })) as any;

      await assert.rejects(
        async () => {
          await AdminUserService.assignRole(
            adminUserId.toString(),
            ROLE_KEYS.STUDENT_TENANT,
            'own_record',
            [],
            superAdminContext
          );
        },
        /Self-lockout safeguard: Super Admin cannot demote their own account/
      );
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
    }
  });

  it('3. Migration script identifies and resolves multi-role users to primary hierarchy', async () => {
    const multiUserId = new Types.ObjectId();
    const mockUsers = [
      {
        _id: multiUserId,
        email: 'conflicted@avhostel.internal',
        displayName: 'Conflicted User',
      },
    ];

    const mockRoles = [
      { _id: new Types.ObjectId(), key: ROLE_KEYS.STUDENT_TENANT, name: 'Student' },
      { _id: new Types.ObjectId(), key: ROLE_KEYS.HOSTEL_OWNER, name: 'Owner' },
    ];

    const mockAssignments = [
      {
        _id: new Types.ObjectId(),
        userId: multiUserId,
        roleId: mockRoles[0], // student
        updatedAt: new Date(Date.now() - 5000),
        isActive: true,
      },
      {
        _id: new Types.ObjectId(),
        userId: multiUserId,
        roleId: mockRoles[1], // owner (higher hierarchy)
        updatedAt: new Date(),
        isActive: true,
      },
    ];

    const origUserFind = UserModel.find;
    const origRoleFind = RoleModel.find;
    const origAssignmentFind = UserRoleAssignmentModel.find;
    const origAssignmentDeleteMany = UserRoleAssignmentModel.deleteMany;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;
    const origSyncIndexes = UserRoleAssignmentModel.syncIndexes;
    const origAuditCreate = AuditLogModel.create;

    try {
      UserModel.find = (() => ({
        lean: async () => mockUsers,
      })) as any;

      RoleModel.find = (() => ({
        lean: async () => mockRoles,
      })) as any;

      UserRoleAssignmentModel.find = (() => ({
        populate: () => ({
          sort: async () => mockAssignments,
        }),
      })) as any;

      let deletedAssignmentIds: any[] = [];
      UserRoleAssignmentModel.deleteMany = (async (filter: any) => {
        deletedAssignmentIds = filter._id.$in;
        return { acknowledged: true, deletedCount: deletedAssignmentIds.length };
      }) as any;

      PermissionGrantModel.deleteMany = (async () => ({ acknowledged: true, deletedCount: 0 })) as any;
      UserRoleAssignmentModel.syncIndexes = (async () => ({})) as any;
      AuditLogModel.create = (async (docs: any) => docs) as any;
      setRequiredTransactionRunnerForTesting(async (op) => op({} as any));

      const report = await migrateToSingleRolePerUser();

      assert.strictEqual(report.usersWithMultipleRoles, 1);
      assert.strictEqual(report.resolvedMultiRoleUsers.length, 1);
      assert.strictEqual(report.resolvedMultiRoleUsers[0].retainedRole, ROLE_KEYS.HOSTEL_OWNER);
      assert.strictEqual(report.redundantAssignmentsRemoved, 1);
      assert.strictEqual(deletedAssignmentIds[0], mockAssignments[0]._id); // student assignment removed
    } finally {
      UserModel.find = origUserFind;
      RoleModel.find = origRoleFind;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.deleteMany = origAssignmentDeleteMany;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
      UserRoleAssignmentModel.syncIndexes = origSyncIndexes;
      AuditLogModel.create = origAuditCreate;
      setRequiredTransactionRunnerForTesting(null);
    }
  });

  it('4. Rollback on assignment failure preserves original role and grants', async () => {
    const testUserId = new Types.ObjectId();
    const originalRoleId = new Types.ObjectId();
    const originalAssignId = new Types.ObjectId();

    let committedAssignments = [
      { _id: originalAssignId, userId: testUserId, roleId: originalRoleId, scopeType: 'own_record', isActive: true },
    ];
    let committedGrants = [
      { _id: new Types.ObjectId(), roleAssignmentId: originalAssignId, permissionKey: 'booking.reservation.create' },
    ];

    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFind = UserRoleAssignmentModel.find;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;
    const origAssignmentFindOneAndUpdate = UserRoleAssignmentModel.findOneAndUpdate;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;

    setRequiredTransactionRunnerForTesting(async (op) => {
      const snapAssignments = [...committedAssignments];
      const snapGrants = [...committedGrants];
      try {
        return await op({ id: 'session-rollback-assign' } as any);
      } catch (err) {
        committedAssignments = snapAssignments;
        committedGrants = snapGrants;
        throw err;
      }
    });

    try {
      UserModel.findById = (() => ({ session: async () => ({ _id: testUserId, clerkUserId: 'c1' }) })) as any;
      RoleModel.findOne = (() => ({
        session: async () => ({ _id: new Types.ObjectId(), key: ROLE_KEYS.HOSTEL_OWNER, name: 'Hostel Owner' }),
      })) as any;
      UserRoleAssignmentModel.find = (() => ({ session: async () => committedAssignments })) as any;
      UserRoleAssignmentModel.findOne = (() => ({ session: async () => null })) as any;
      PermissionGrantModel.deleteMany = (async () => {
        committedGrants = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.findOneAndUpdate = (async () => {
        throw new Error('Simulated assignment write failure');
      }) as any;

      await assert.rejects(
        () =>
          AdminUserService.assignRole(
            testUserId.toString(),
            ROLE_KEYS.HOSTEL_OWNER,
            'owned_property',
            [],
            superAdminContext
          ),
        /Simulated assignment write failure/
      );

      assert.strictEqual(committedAssignments.length, 1);
      assert.strictEqual(committedAssignments[0].roleId, originalRoleId);
      assert.strictEqual(committedGrants.length, 1);
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
      UserRoleAssignmentModel.findOneAndUpdate = origAssignmentFindOneAndUpdate;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
    }
  });

  it('5. Rollback on permission creation failure preserves original role and grants', async () => {
    const testUserId = new Types.ObjectId();
    const originalRoleId = new Types.ObjectId();
    const originalAssignId = new Types.ObjectId();

    let committedAssignments = [
      { _id: originalAssignId, userId: testUserId, roleId: originalRoleId, scopeType: 'own_record', isActive: true },
    ];
    let committedGrants = [
      { _id: new Types.ObjectId(), roleAssignmentId: originalAssignId, permissionKey: 'booking.reservation.create' },
    ];

    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFind = UserRoleAssignmentModel.find;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;
    const origAssignmentFindOneAndUpdate = UserRoleAssignmentModel.findOneAndUpdate;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;
    const origGrantFindOneAndUpdate = PermissionGrantModel.findOneAndUpdate;

    setRequiredTransactionRunnerForTesting(async (op) => {
      const snapAssignments = [...committedAssignments];
      const snapGrants = [...committedGrants];
      try {
        return await op({ id: 'session-rollback-perm' } as any);
      } catch (err) {
        committedAssignments = snapAssignments;
        committedGrants = snapGrants;
        throw err;
      }
    });

    try {
      UserModel.findById = (() => ({ session: async () => ({ _id: testUserId, clerkUserId: 'c2' }) })) as any;
      RoleModel.findOne = (() => ({
        session: async () => ({ _id: new Types.ObjectId(), key: ROLE_KEYS.PLATFORM_MANAGER, name: 'Platform Manager' }),
      })) as any;
      UserRoleAssignmentModel.find = (() => ({ session: async () => committedAssignments })) as any;
      UserRoleAssignmentModel.findOne = (() => ({ session: async () => null })) as any;
      PermissionGrantModel.deleteMany = (async () => {
        committedGrants = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.findOneAndUpdate = (async (_f: any, u: any) => {
        const updated = { _id: originalAssignId, userId: testUserId, ...u.$set };
        committedAssignments = [updated];
        return updated;
      }) as any;
      PermissionGrantModel.findOneAndUpdate = (async () => {
        throw new Error('Simulated permission grant failure');
      }) as any;

      await assert.rejects(
        () =>
          AdminUserService.assignRole(
            testUserId.toString(),
            ROLE_KEYS.PLATFORM_MANAGER,
            'assigned_city',
            ['city-1'],
            superAdminContext
          ),
        /Simulated permission grant failure/
      );

      assert.strictEqual(committedAssignments.length, 1);
      assert.strictEqual(committedAssignments[0].roleId, originalRoleId);
      assert.strictEqual(committedGrants.length, 1);
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
      UserRoleAssignmentModel.findOneAndUpdate = origAssignmentFindOneAndUpdate;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
      PermissionGrantModel.findOneAndUpdate = origGrantFindOneAndUpdate;
    }
  });

  it('6. Rollback on audit persistence failure preserves original role and grants', async () => {
    const testUserId = new Types.ObjectId();
    const originalRoleId = new Types.ObjectId();
    const originalAssignId = new Types.ObjectId();

    let committedAssignments = [
      { _id: originalAssignId, userId: testUserId, roleId: originalRoleId, scopeType: 'own_record', isActive: true },
    ];
    let committedGrants = [
      { _id: new Types.ObjectId(), roleAssignmentId: originalAssignId, permissionKey: 'booking.reservation.create' },
    ];

    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFind = UserRoleAssignmentModel.find;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;
    const origAssignmentFindOneAndUpdate = UserRoleAssignmentModel.findOneAndUpdate;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;
    const origAuditCreate = AuditLogModel.create;

    setRequiredTransactionRunnerForTesting(async (op) => {
      const snapAssignments = [...committedAssignments];
      const snapGrants = [...committedGrants];
      try {
        return await op({ id: 'session-rollback-audit' } as any);
      } catch (err) {
        committedAssignments = snapAssignments;
        committedGrants = snapGrants;
        throw err;
      }
    });

    try {
      UserModel.findById = (() => ({ session: async () => ({ _id: testUserId, clerkUserId: 'c3' }) })) as any;
      RoleModel.findOne = (() => ({
        session: async () => ({ _id: new Types.ObjectId(), key: ROLE_KEYS.HOSTEL_OWNER, name: 'Hostel Owner' }),
      })) as any;
      UserRoleAssignmentModel.find = (() => ({ session: async () => committedAssignments })) as any;
      UserRoleAssignmentModel.findOne = (() => ({ session: async () => null })) as any;
      PermissionGrantModel.deleteMany = (async () => {
        committedGrants = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.findOneAndUpdate = (async (_f: any, u: any) => {
        const updated = { _id: originalAssignId, userId: testUserId, ...u.$set };
        committedAssignments = [updated];
        return updated;
      }) as any;
      AuditLogModel.create = (async () => {
        throw new Error('Simulated audit log failure');
      }) as any;

      await assert.rejects(
        () =>
          AdminUserService.assignRole(
            testUserId.toString(),
            ROLE_KEYS.HOSTEL_OWNER,
            'owned_property',
            [],
            superAdminContext
          ),
        /Simulated audit log failure/
      );

      assert.strictEqual(committedAssignments.length, 1);
      assert.strictEqual(committedAssignments[0].roleId, originalRoleId);
      assert.strictEqual(committedGrants.length, 1);
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
      UserRoleAssignmentModel.findOneAndUpdate = origAssignmentFindOneAndUpdate;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
      AuditLogModel.create = origAuditCreate;
    }
  });

  it('7. Last-active-Super-Admin safeguard: cannot demote the last remaining active Super Admin', async () => {
    const targetSuperAdminId = new Types.ObjectId();
    const superAdminRoleId = new Types.ObjectId();

    const origUserFindById = UserModel.findById;
    const origRoleFindOne = RoleModel.findOne;
    const origAssignmentFindOne = UserRoleAssignmentModel.findOne;
    const origAssignmentFind = UserRoleAssignmentModel.find;

    setRequiredTransactionRunnerForTesting(async (op) => op({ id: 'session-last-sa' } as any));

    try {
      UserModel.findById = (() => ({
        session: async () => ({ _id: targetSuperAdminId, clerkUserId: 'other_sa_clerk' }),
      })) as any;

      RoleModel.findOne = ((filter: any) => ({
        session: async () =>
          filter.key === ROLE_KEYS.SUPER_ADMIN
            ? { _id: superAdminRoleId, key: ROLE_KEYS.SUPER_ADMIN, name: 'Super Admin' }
            : { _id: new Types.ObjectId(), key: ROLE_KEYS.STUDENT_TENANT, name: 'Student / Tenant' },
      })) as any;

      UserRoleAssignmentModel.findOne = (() => ({
        session: async () => ({
          _id: new Types.ObjectId(),
          userId: targetSuperAdminId,
          roleId: superAdminRoleId,
          isActive: true,
        }),
      })) as any;

      UserRoleAssignmentModel.find = (() => ({
        select: () => ({
          session: () => ({
            lean: async () => [],
          }),
        }),
      })) as any;

      await assert.rejects(
        () =>
          AdminUserService.assignRole(
            targetSuperAdminId.toString(),
            ROLE_KEYS.STUDENT_TENANT,
            'own_record',
            [],
            superAdminContext
          ),
        /Safety safeguard: Cannot suspend, delete, or demote the last remaining active Super Admin/
      );
    } finally {
      setRequiredTransactionRunnerForTesting(null);
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.findOne = origAssignmentFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
    }
  });
});
