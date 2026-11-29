import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, isValidEmail } from '../src/shared/email-normalization.utils';
import { SessionService, SessionReplacedError, SessionRevokedError } from '../src/modules/sessions/services/session.service';
import { UserSessionModel } from '../src/database/models/sessions/UserSession';
import { UserModel } from '../src/database/models/users/User';
import { AdminUserService, SelfSuspensionError, UserNotFoundError } from '../src/modules/admin/services/admin-user.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('Security & User Management Core Verification', () => {
  describe('1. Email Normalization Logic (Requirement A1)', () => {
    it('normalizes email casing and trims whitespace', () => {
      assert.equal(normalizeEmail('  Admin.Hostel@Example.COM  '), 'admin.hostel@example.com');
      assert.equal(normalizeEmail('Student@DOMAIN.in'), 'student@domain.in');
    });

    it('preserves RFC valid + tags without truncation', () => {
      assert.equal(normalizeEmail('student+test1@domain.com'), 'student+test1@domain.com');
    });

    it('validates email correctly using isValidEmail helper', () => {
      assert.equal(isValidEmail('valid@avhostel.com'), true);
      assert.equal(isValidEmail('invalid-email'), false);
      assert.equal(isValidEmail(''), false);
    });

    it('throws on invalid email in normalizeEmail', () => {
      assert.throws(() => normalizeEmail('not_an_email'), /Invalid email format/);
    });
  });

  describe('2. Single Active Session Replacement Policy (Requirement E)', () => {
    it('SessionReplacedError has correct message and name', () => {
      const err = new SessionReplacedError();
      assert.equal(err.name, 'SessionReplacedError');
      assert.match(err.message, /another device/i);
    });

    it('SessionRevokedError has correct message and name', () => {
      const err = new SessionRevokedError('Admin revoked session');
      assert.equal(err.name, 'SessionRevokedError');
      assert.equal(err.message, 'Admin revoked session');
    });

    it('correctly validates active sessions in memory mock simulation', async () => {
      // Mock UserSessionModel.findOne
      const originalFindOne = UserSessionModel.findOne;
      try {
        UserSessionModel.findOne = (async (query: any) => {
          if (query?.clerkSessionId === 'revoked_sess') {
            return {
              isActive: false,
              revocationReason: 'REPLACED_BY_NEW_LOGIN',
            };
          }
          if (query?.clerkSessionId === 'active_sess') {
            return {
              isActive: true,
              lastSeenAt: new Date(),
              save: async () => {},
            };
          }
          return null;
        }) as any;

        // Revoked session throws SessionReplacedError
        await assert.rejects(async () => {
          await SessionService.validateActiveSession('user_123', 'revoked_sess');
        }, SessionReplacedError);

        // Active session returns active session
        const active = await SessionService.validateActiveSession('user_123', 'active_sess');
        assert.equal(active.isActive, true);
      } finally {
        UserSessionModel.findOne = originalFindOne;
      }
    });
  });

  describe('3. Super Admin Self-Suspension and Self-Lockout Safeguards (Requirement C4)', () => {
    it('throws SelfSuspensionError when Super Admin attempts to suspend themselves', async () => {
      const adminContext: UserAuthorizationContext = {
        clerkUserId: 'clerk_super_admin',
        internalUserId: '507f1f77bcf86cd799439011',
        displayName: 'Super Admin',
        email: 'admin@avhostel.com',
        userStatus: 'active',
        activeRole: {
          assignmentId: '507f1f77bcf86cd799439012',
          roleKey: ROLE_KEYS.SUPER_ADMIN,
          roleName: 'Super Admin',
          scopeType: 'platform_all',
          scopeIds: [],
          isActive: true,
        },
        availableRoles: [],
        permissions: [],
      };

      const originalFindById = UserModel.findById;
      try {
        UserModel.findById = (async (id: any) => {
          return {
            _id: { toString: () => '507f1f77bcf86cd799439011' },
            clerkUserId: 'clerk_super_admin',
            displayName: 'Super Admin',
            status: 'active',
            save: async () => {},
          };
        }) as any;

        await assert.rejects(async () => {
          await AdminUserService.updateUserStatus('507f1f77bcf86cd799439011', 'suspended', adminContext);
        }, SelfSuspensionError);
      } finally {
        UserModel.findById = originalFindById;
      }
    });
  });
});
