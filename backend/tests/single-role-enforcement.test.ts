/**
 * Single Role Per User Architecture & Enforcement Tests
 * Enforces: ONE USER = EXACTLY ONE PRIMARY ROLE
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { AdminUserService, UserNotFoundError } from '../src/modules/admin/services/admin-user.service';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel, PermissionGrantModel } from '../src/database/models/access-control';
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
    const origAssignmentCreate = UserRoleAssignmentModel.create;
    const origAssignmentDeleteMany = UserRoleAssignmentModel.deleteMany;
    const origGrantDeleteMany = PermissionGrantModel.deleteMany;
    const origGetUserWithRoles = AdminUserService.getUserWithRoles;

    try {
      UserModel.findById = (async () => mockUser) as any;
      RoleModel.findOne = (async () => ({
        _id: new Types.ObjectId(),
        key: ROLE_KEYS.HOSTEL_OWNER,
        name: 'Hostel Owner',
      })) as any;

      UserRoleAssignmentModel.find = (async () => userRoleAssignments) as any;
      PermissionGrantModel.deleteMany = (async () => {
        permissionGrants = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.deleteMany = (async () => {
        userRoleAssignments = [];
        return { acknowledged: true, deletedCount: 1 };
      }) as any;
      UserRoleAssignmentModel.create = (async (doc: any) => {
        const newAssign = { _id: new Types.ObjectId(), ...doc };
        userRoleAssignments.push(newAssign);
        return newAssign;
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
      UserModel.findById = origUserFindById;
      RoleModel.findOne = origRoleFindOne;
      UserRoleAssignmentModel.find = origAssignmentFind;
      UserRoleAssignmentModel.create = origAssignmentCreate;
      UserRoleAssignmentModel.deleteMany = origAssignmentDeleteMany;
      PermissionGrantModel.deleteMany = origGrantDeleteMany;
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

    try {
      UserModel.findById = (async () => mockAdmin) as any;
      RoleModel.findOne = (async () => ({
        _id: new Types.ObjectId(),
        key: ROLE_KEYS.STUDENT_TENANT,
        name: 'Student / Tenant',
      })) as any;

      UserRoleAssignmentModel.findOne = (() => ({
        populate: async () => ({
          roleId: { key: ROLE_KEYS.SUPER_ADMIN },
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
    }
  });
});
