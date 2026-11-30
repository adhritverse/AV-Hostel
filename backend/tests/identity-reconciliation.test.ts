import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel } from '../src/database/models/access-control';
import { UserService } from '../src/modules/users/services/user.service';
import { assignSuperAdmin } from '../scripts/assign-super-admin';
import { ROLE_KEYS } from '../src/authorization/types';

describe('Security & Identity Linking Reconciliation (Stage 1 Part 1.2 Review)', () => {
  beforeEach(async () => {
    // In-memory or stubbed mock check: If DB is connected in test runner or using memory model
    // Let's test reconcileOrCreateUser behavior directly with mock/live UserModel
  });

  it('reconcileOrCreateUser should reject linking if Clerk email is unverified', async () => {
    const originalFindOne = UserModel.findOne;
    const originalCreate = UserModel.create;

    try {
      const existingPreProvisioned = {
        _id: 'pre_prov_id_1',
        email: 'admin@avhostel.com',
        clerkUserId: 'pending_clerk_12345',
        status: 'active',
        save: async () => {},
      };

      (UserModel as any).findOne = async (query: any) => {
        if (query.clerkUserId === 'clerk_attacker_99') return null;
        if (query.email === 'admin@avhostel.com' || query.$or) return existingPreProvisioned;
        return null;
      };

      let createdUser: any = null;
      (UserModel as any).create = async (doc: any) => {
        createdUser = { ...doc, _id: 'new_unlinked_id', save: async () => {} };
        return createdUser;
      };

      const originalRoleFindOne = RoleModel.findOne;
      const originalAssignmentCreate = UserRoleAssignmentModel.create;
      (RoleModel as any).findOne = async () => ({ _id: 'role_student_id' });
      (UserRoleAssignmentModel as any).create = async () => ({});

      // Attacker attempts to claim pre-provisioned admin account with unverified email
      // Must throw IdentityConflictError (HTTP 409) to prevent linking or creating duplicate accounts
      await assert.rejects(
        async () => {
          await UserService.reconcileOrCreateUser('clerk_attacker_99', {
            email: 'admin@avhostel.com',
            email_verified: false,
          });
        },
        (err: any) => {
          assert.strictEqual(err.code, 'IDENTITY_CONFLICT');
          assert.strictEqual(err.statusCode, 409);
          return true;
        }
      );

      // Verification: Should NOT have linked to existingPreProvisioned
      assert.strictEqual(existingPreProvisioned.clerkUserId, 'pending_clerk_12345');

      (RoleModel as any).findOne = originalRoleFindOne;
      (UserRoleAssignmentModel as any).create = originalAssignmentCreate;
    } finally {
      (UserModel as any).findOne = originalFindOne;
      (UserModel as any).create = originalCreate;
    }
  });


  it('reconcileOrCreateUser should successfully link placeholder pre-provisioned user when email is verified', async () => {
    const originalFindOne = UserModel.findOne;
    let saved = false;

    try {
      const existingPreProvisioned: any = {
        _id: 'pre_prov_id_1',
        email: 'admin@avhostel.com',
        clerkUserId: 'pending_clerk_12345',
        status: 'active',
        displayName: 'Pre Admin',
        save: async () => {
          saved = true;
        },
      };

      (UserModel as any).findOne = async (query: any) => {
        if (query.clerkUserId === 'clerk_legit_admin') return null;
        if (query.email === 'admin@avhostel.com' || query.$or) return existingPreProvisioned;
        return null;
      };

      const user = await UserService.reconcileOrCreateUser('clerk_legit_admin', {
        email: 'admin@avhostel.com',
        email_verified: true,
        name: 'Legit Admin',
      });

      assert.strictEqual(saved, true);
      assert.strictEqual(user.clerkUserId, 'clerk_legit_admin');
      assert.strictEqual(user.displayName, 'Legit Admin');
    } finally {
      (UserModel as any).findOne = originalFindOne;
    }
  });

  it('reconcileOrCreateUser should reject account takeover if account already has an active non-placeholder Clerk ID', async () => {
    const originalFindOne = UserModel.findOne;
    const originalCreate = UserModel.create;
    const originalRoleFindOne = RoleModel.findOne;
    const originalAssignmentCreate = UserRoleAssignmentModel.create;

    try {
      const existingUser: any = {
        _id: 'user_active_id',
        email: 'owner@avhostel.com',
        clerkUserId: 'clerk_original_owner',
        status: 'active',
        save: async () => {},
      };

      (UserModel as any).findOne = async (query: any) => {
        if (query.clerkUserId === 'clerk_takeover_attacker') return null;
        if (query.email === 'owner@avhostel.com' || query.$or) return existingUser;
        return null;
      };

      let createdUser: any = null;
      (UserModel as any).create = async (doc: any) => {
        createdUser = { ...doc, _id: 'new_user_id', save: async () => {} };
        return createdUser;
      };
      (RoleModel as any).findOne = async () => ({ _id: 'role_student_id' });
      (UserRoleAssignmentModel as any).create = async () => ({});

      // Attacker has verified email somehow or claims same email but existing account is already owned
      // Must throw IdentityConflictError (HTTP 409) rather than overwriting or creating duplicate
      await assert.rejects(
        async () => {
          await UserService.reconcileOrCreateUser('clerk_takeover_attacker', {
            email: 'owner@avhostel.com',
            email_verified: true,
          });
        },
        (err: any) => {
          assert.strictEqual(err.code, 'IDENTITY_CONFLICT');
          assert.strictEqual(err.statusCode, 409);
          return true;
        }
      );

      // Must not overwrite existing account clerkUserId
      assert.strictEqual(existingUser.clerkUserId, 'clerk_original_owner');
    } finally {
      (UserModel as any).findOne = originalFindOne;
      (UserModel as any).create = originalCreate;
      (RoleModel as any).findOne = originalRoleFindOne;
      (UserRoleAssignmentModel as any).create = originalAssignmentCreate;
    }
  });


  it('reconcileOrCreateUser should preserve suspended account status during reconciliation', async () => {
    const originalFindOne = UserModel.findOne;

    try {
      const suspendedPreProvisioned: any = {
        _id: 'pre_prov_suspended',
        email: 'suspended.admin@avhostel.com',
        clerkUserId: 'pending_clerk_999',
        status: 'suspended',
        save: async () => {},
      };

      (UserModel as any).findOne = async (query: any) => {
        if (query.clerkUserId === 'clerk_suspended_user') return null;
        if (query.email === 'suspended.admin@avhostel.com' || query.$or) return suspendedPreProvisioned;
        return null;
      };

      const user = await UserService.reconcileOrCreateUser('clerk_suspended_user', {
        email: 'suspended.admin@avhostel.com',
        email_verified: true,
      });

      assert.strictEqual(user.status, 'suspended');
      assert.strictEqual(suspendedPreProvisioned.status, 'suspended');
    } finally {
      (UserModel as any).findOne = originalFindOne;
    }
  });
});
