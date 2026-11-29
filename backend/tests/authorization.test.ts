import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express, { Request, Response } from 'express';
import { sendSuccess } from '../src/shared/response';
import {
  ROLE_KEYS,
  SUPPORTED_SCOPES,
  SYSTEM_ROLES,
  UserAuthorizationContext,
} from '../src/authorization/types';
import {
  formatScopedPermission,
  isValidPermissionKey,
  parseScopedPermission,
  ROLE_BASELINE_PERMISSIONS,
  SYSTEM_PERMISSIONS,
} from '../src/authorization/permissions';
import { evaluateAuthorization } from '../src/authorization/evaluator';
import {
  loadUserContextMiddleware,
  requirePermission,
} from '../src/authorization/middleware';
import {
  AuthorizationService,
  AmbiguousRoleSelectionError,
  NoActiveRolesError,
  RoleNotAssignedError,
  UserAccountInactiveError,
  UserNotProvisionedError,
} from '../src/authorization/service';
import {
  UserModel,
  RoleModel,
  PermissionModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
} from '../src/models';

describe('AV-Hostel Access Control & Role/Scope Foundation', () => {
  describe('1. Role & Scope Model Definitions (SRS §2.1, §5.1)', () => {
    it('should define exactly the 5 primary system roles', () => {
      const keys = Object.values(ROLE_KEYS);
      assert.strictEqual(keys.length, 5);
      assert.ok(keys.includes('super_admin'));
      assert.ok(keys.includes('platform_manager'));
      assert.ok(keys.includes('hostel_owner'));
      assert.ok(keys.includes('student_tenant'));
      assert.ok(keys.includes('property_manager_warden'));
    });

    it('should define the 5 supported MVP authority scopes', () => {
      assert.strictEqual(SUPPORTED_SCOPES.length, 5);
      assert.ok(SUPPORTED_SCOPES.includes('platform_all'));
      assert.ok(SUPPORTED_SCOPES.includes('assigned_city'));
      assert.ok(SUPPORTED_SCOPES.includes('owned_property'));
      assert.ok(SUPPORTED_SCOPES.includes('assigned_property'));
      assert.ok(SUPPORTED_SCOPES.includes('own_record'));
    });

    it('should configure authoritative system role metadata and scope constraints', () => {
      // Super Admin: platform_all
      assert.strictEqual(SYSTEM_ROLES.super_admin.name, 'AV Platform Super Admin');
      assert.deepStrictEqual(SYSTEM_ROLES.super_admin.allowedScopes, ['platform_all']);

      // Platform Manager: assigned_city only (SRS §2.1: delegated city scope)
      assert.strictEqual(
        SYSTEM_ROLES.platform_manager.name,
        'Platform Manager / Sub-Super Admin'
      );
      assert.deepStrictEqual(SYSTEM_ROLES.platform_manager.allowedScopes, ['assigned_city']);

      // Hostel Owner: owned_property, own_record
      assert.strictEqual(SYSTEM_ROLES.hostel_owner.name, 'Hostel Owner');
      assert.deepStrictEqual(SYSTEM_ROLES.hostel_owner.allowedScopes, [
        'owned_property',
        'own_record',
      ]);

      // Student / Tenant: own_record only
      assert.strictEqual(SYSTEM_ROLES.student_tenant.name, 'Student / Tenant');
      assert.deepStrictEqual(SYSTEM_ROLES.student_tenant.allowedScopes, ['own_record']);

      // Property Manager / Warden: assigned_property only
      assert.strictEqual(
        SYSTEM_ROLES.property_manager_warden.name,
        'Property Manager / Warden'
      );
      assert.deepStrictEqual(SYSTEM_ROLES.property_manager_warden.allowedScopes, [
        'assigned_property',
      ]);
    });
  });

  describe('2. Permission Representation & Scoped String Parsing (SRS §5.1)', () => {
    it('should validate permission key format (module.resource.action)', () => {
      assert.strictEqual(isValidPermissionKey('property.verification.approve'), true);
      assert.strictEqual(isValidPermissionKey('platform.settings.manage'), true);
      assert.strictEqual(isValidPermissionKey('booking.request.view'), true);

      // Invalid formats
      assert.strictEqual(isValidPermissionKey('invalid'), false);
      assert.strictEqual(isValidPermissionKey('module.action'), false);
      assert.strictEqual(isValidPermissionKey('MODULE.RESOURCE.ACTION'), false);
      assert.strictEqual(isValidPermissionKey('module.resource.action.extra'), false);
    });

    it('should format scoped permission string as "module.resource.action + scope"', () => {
      const formatted = formatScopedPermission(
        'property.verification.approve',
        'assigned_city'
      );
      assert.strictEqual(formatted, 'property.verification.approve + assigned_city');
    });

    it('should parse scoped permission string cleanly', () => {
      const parsed = parseScopedPermission('property.verification.approve + assigned_city');
      assert.strictEqual(parsed.permissionKey, 'property.verification.approve');
      assert.strictEqual(parsed.scope, 'assigned_city');
    });

    it('should reject malformed scoped permission strings', () => {
      assert.throws(
        () => parseScopedPermission('property.verification.approve'),
        /Invalid scoped permission format/
      );
      assert.throws(
        () => parseScopedPermission('invalid.key + assigned_city'),
        /Invalid permission key/
      );
      assert.throws(
        () => parseScopedPermission('property.verification.approve + unsupported_scope'),
        /Invalid scope in permission string/
      );
    });
  });

  describe('3. Evaluator Authority Hierarchy & Critical Rules (SRS §2.2, §5.3)', () => {
    // Helper to generate mock user context
    function createMockUserContext(overrides?: Partial<UserAuthorizationContext>): UserAuthorizationContext {
      return {
        internalUserId: 'user-db-001',
        clerkUserId: 'user_clerk_001',
        email: 'user@example.com',
        displayName: 'Test User',
        userStatus: 'active',
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        activeRoleAssignment: {
          assignmentId: 'assign-001',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: ['prop-100', 'prop-101'],
        },
        availableRoleAssignments: [
          {
            assignmentId: 'assign-001',
            roleKey: ROLE_KEYS.HOSTEL_OWNER,
            roleName: 'Hostel Owner',
            scopeType: 'owned_property',
            scopeIds: ['prop-100', 'prop-101'],
          },
        ],
        explicitGrants: new Map(),
        ...overrides,
      };
    }

    it('Super Admin: should have global platform authority with platform_all scope', () => {
      const adminContext = createMockUserContext({
        activeRole: ROLE_KEYS.SUPER_ADMIN,
        activeRoleAssignment: {
          assignmentId: 'assign-admin',
          roleKey: ROLE_KEYS.SUPER_ADMIN,
          roleName: 'AV Platform Super Admin',
          scopeType: 'platform_all',
          scopeIds: [],
        },
      });

      const result = evaluateAuthorization({
        userContext: adminContext,
        permissionKey: SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE,
        resourceContext: { propertyId: 'any-property', cityId: 'any-city' },
        requiredScope: 'platform_all',
      });

      assert.strictEqual(result.allowed, true);
      assert.strictEqual(result.matchedScope, 'platform_all');
    });

    it('Platform Manager: should NEVER infer global authority and MUST have explicit grant', () => {
      const pmContext = createMockUserContext({
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          assignmentId: 'assign-pm',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager / Sub-Super Admin',
          scopeType: 'assigned_city',
          scopeIds: ['city-hyderabad'],
        },
        explicitGrants: new Map(), // No explicit grants
      });

      // Attempt platform-wide action
      const platformActionResult = evaluateAuthorization({
        userContext: pmContext,
        permissionKey: SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE,
        requiredScope: 'platform_all',
      });

      assert.strictEqual(platformActionResult.allowed, false);
      assert.strictEqual(platformActionResult.code, 'PERMISSION_NOT_GRANTED');

      // Attempt verification without explicit grant
      const verificationWithoutGrant = evaluateAuthorization({
        userContext: pmContext,
        permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
        resourceContext: { cityId: 'city-hyderabad' },
      });

      assert.strictEqual(verificationWithoutGrant.allowed, false);
      assert.strictEqual(verificationWithoutGrant.code, 'PERMISSION_NOT_GRANTED');
      assert.match(verificationWithoutGrant.reason || '', /requires an explicit permission grant/);

      // Now add explicit grant for city-hyderabad
      pmContext.explicitGrants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, {
        permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
        effect: 'allow',
      });

      // Allowed within assigned city
      const inScopeResult = evaluateAuthorization({
        userContext: pmContext,
        permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
        resourceContext: { cityId: 'city-hyderabad' },
      });
      assert.strictEqual(inScopeResult.allowed, true);

      // Denied outside assigned city (scope mismatch)
      const outOfScopeResult = evaluateAuthorization({
        userContext: pmContext,
        permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
        resourceContext: { cityId: 'city-bangalore' },
      });
      assert.strictEqual(outOfScopeResult.allowed, false);
      assert.strictEqual(outOfScopeResult.code, 'SCOPE_MISMATCH');
    });

    it('Multiple Roles: must NOT merge permissions silently across roles (SRS §2.1, §5.3)', () => {
      // User with both Hostel Owner (on prop-100) and Warden (on prop-200)
      const userContextWarden = createMockUserContext({
        activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        activeRoleAssignment: {
          assignmentId: 'assign-warden',
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          roleName: 'Property Manager / Warden',
          scopeType: 'assigned_property',
          scopeIds: ['prop-200'],
        },
        availableRoleAssignments: [
          {
            assignmentId: 'assign-owner',
            roleKey: ROLE_KEYS.HOSTEL_OWNER,
            roleName: 'Hostel Owner',
            scopeType: 'owned_property',
            scopeIds: ['prop-100'],
          },
          {
            assignmentId: 'assign-warden',
            roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
            roleName: 'Property Manager / Warden',
            scopeType: 'assigned_property',
            scopeIds: ['prop-200'],
          },
        ],
      });

      // Under Warden role: access to owned property prop-100 must be DENIED
      const accessProp100AsWarden = evaluateAuthorization({
        userContext: userContextWarden,
        permissionKey: SYSTEM_PERMISSIONS.INVENTORY_VIEW,
        resourceContext: { propertyId: 'prop-100' },
      });
      assert.strictEqual(accessProp100AsWarden.allowed, false);
      assert.strictEqual(accessProp100AsWarden.code, 'SCOPE_MISMATCH');

      // Under Warden role: owner-only permission (staff assignment) must be DENIED even on prop-200
      const ownerActionAsWarden = evaluateAuthorization({
        userContext: userContextWarden,
        permissionKey: SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE,
        resourceContext: { propertyId: 'prop-200' },
      });
      assert.strictEqual(ownerActionAsWarden.allowed, false);
      assert.strictEqual(ownerActionAsWarden.code, 'PERMISSION_NOT_GRANTED');

      // Now switch active role to Hostel Owner
      const userContextOwner = createMockUserContext({
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        activeRoleAssignment: {
          assignmentId: 'assign-owner',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: ['prop-100'],
        },
      });

      // Under Owner role: prop-100 allowed
      const accessProp100AsOwner = evaluateAuthorization({
        userContext: userContextOwner,
        permissionKey: SYSTEM_PERMISSIONS.INVENTORY_VIEW,
        resourceContext: { propertyId: 'prop-100' },
      });
      assert.strictEqual(accessProp100AsOwner.allowed, true);

      // Under Owner role: prop-200 (not owned) must be DENIED
      const accessProp200AsOwner = evaluateAuthorization({
        userContext: userContextOwner,
        permissionKey: SYSTEM_PERMISSIONS.INVENTORY_VIEW,
        resourceContext: { propertyId: 'prop-200' },
      });
      assert.strictEqual(accessProp200AsOwner.allowed, false);
      assert.strictEqual(accessProp200AsOwner.code, 'SCOPE_MISMATCH');
    });

    it('ID Guessing Mitigation: staff must be denied access to unassigned property IDs (SRS §5.3)', () => {
      const staffContext = createMockUserContext({
        activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        activeRoleAssignment: {
          assignmentId: 'assign-warden',
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          roleName: 'Property Manager / Warden',
          scopeType: 'assigned_property',
          scopeIds: ['prop-assigned-5'],
        },
      });

      // Attacker tries guessing unassigned property IDs
      const guessedResult = evaluateAuthorization({
        userContext: staffContext,
        permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
        resourceContext: { propertyId: 'prop-guessed-999' },
      });

      assert.strictEqual(guessedResult.allowed, false);
      assert.strictEqual(guessedResult.code, 'SCOPE_MISMATCH');
    });

    it('Student / Tenant: must be denied access to another student records (SRS §5.3)', () => {
      const studentContext = createMockUserContext({
        internalUserId: 'student-me-123',
        activeRole: ROLE_KEYS.STUDENT_TENANT,
        activeRoleAssignment: {
          assignmentId: 'assign-student',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student / Tenant',
          scopeType: 'own_record',
          scopeIds: [],
        },
      });

      // Access own complaint -> allowed
      const ownRecordResult = evaluateAuthorization({
        userContext: studentContext,
        permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
        resourceContext: { ownerId: 'student-me-123' },
      });
      assert.strictEqual(ownRecordResult.allowed, true);

      // Access another student's complaint -> denied
      const otherRecordResult = evaluateAuthorization({
        userContext: studentContext,
        permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
        resourceContext: { ownerId: 'student-other-456' },
      });
      assert.strictEqual(otherRecordResult.allowed, false);
      assert.strictEqual(otherRecordResult.code, 'SCOPE_MISMATCH');
    });

    it('Deny Overrides: explicit deny grant must override baseline permissions', () => {
      const ownerContext = createMockUserContext({
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        activeRoleAssignment: {
          assignmentId: 'assign-owner',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: ['prop-100'],
        },
        explicitGrants: new Map([
          [
            SYSTEM_PERMISSIONS.PROPERTY_PROFILE_DELETE,
            {
              permissionKey: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_DELETE,
              effect: 'deny',
            },
          ],
        ]),
      });

      const result = evaluateAuthorization({
        userContext: ownerContext,
        permissionKey: SYSTEM_PERMISSIONS.PROPERTY_PROFILE_DELETE,
        resourceContext: { propertyId: 'prop-100' },
      });

      assert.strictEqual(result.allowed, false);
      assert.strictEqual(result.code, 'PERMISSION_EXPLICITLY_DENIED');
    });

    it('Inactive Account: suspended or pending users must be rejected immediately', () => {
      const suspendedContext = createMockUserContext({
        userStatus: 'suspended',
      });

      const result = evaluateAuthorization({
        userContext: suspendedContext,
        permissionKey: SYSTEM_PERMISSIONS.INVENTORY_VIEW,
      });

      assert.strictEqual(result.allowed, false);
      assert.strictEqual(result.code, 'USER_INACTIVE');
    });
  });

  describe('4. Express Authorization Middleware Integration', () => {
    function createTestApp() {
      const app = express();
      app.use(express.json());

      // Helper mock auth injector
      return {
        app,
      };
    }

    it('requirePermission: should reject with HTTP 401 when user authorization context is missing', async () => {
      const { app } = createTestApp();

      app.get(
        '/api/v1/test/protected',
        requirePermission(SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW),
        (req: Request, res: Response) => {
          res.json({ ok: true });
        }
      );

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/test/protected`);
        assert.strictEqual(res.status, 401);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'UNAUTHORIZED');
      } finally {
        server.close();
      }
    });

    it('requirePermission: should reject with HTTP 403 when permission or scope is mismatched', async () => {
      const { app } = createTestApp();

      // Inject mock userContext before requirePermission
      app.use((req, res, next) => {
        req.userContext = {
          internalUserId: 'user-001',
          clerkUserId: 'clerk-001',
          email: 'test@example.com',
          displayName: 'Test',
          userStatus: 'active',
          activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          activeRoleAssignment: {
            assignmentId: 'assign-w1',
            roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
            roleName: 'Property Manager / Warden',
            scopeType: 'assigned_property',
            scopeIds: ['prop-allowed'],
          },
          availableRoleAssignments: [],
          explicitGrants: new Map(),
        };
        next();
      });

      app.get(
        '/api/v1/properties/:propertyId/inventory',
        requirePermission(SYSTEM_PERMISSIONS.INVENTORY_VIEW, {
          getResourceContext: (req) => ({ propertyId: req.params.propertyId }),
        }),
        (req: Request, res: Response) => {
          res.json({ success: true, propertyId: req.params.propertyId });
        }
      );

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        // Access allowed property
        const allowedRes = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/prop-allowed/inventory`
        );
        assert.strictEqual(allowedRes.status, 200);

        // Access forbidden unassigned property
        const forbiddenRes = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/prop-unassigned/inventory`
        );
        assert.strictEqual(forbiddenRes.status, 403);
        const forbiddenBody = (await forbiddenRes.json()) as any;
        assert.strictEqual(forbiddenBody.error?.code, 'SCOPE_MISMATCH');
      } finally {
        server.close();
      }
    });

    it('requirePermission: should return 404 when hideNotFound is enabled for non-existent records (SRS §5.3)', async () => {
      const { app } = createTestApp();

      app.use((req, res, next) => {
        req.userContext = {
          internalUserId: 'user-001',
          clerkUserId: 'clerk-001',
          email: 'test@example.com',
          displayName: 'Test',
          userStatus: 'active',
          activeRole: ROLE_KEYS.HOSTEL_OWNER,
          activeRoleAssignment: {
            assignmentId: 'assign-o1',
            roleKey: ROLE_KEYS.HOSTEL_OWNER,
            roleName: 'Hostel Owner',
            scopeType: 'owned_property',
            scopeIds: ['prop-mine'],
          },
          availableRoleAssignments: [],
          explicitGrants: new Map(),
        };
        next();
      });

      app.get(
        '/api/v1/properties/:propertyId',
        requirePermission(SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW, {
          getResourceContext: (req) => {
            const exists = req.params.propertyId === 'prop-mine';
            return {
              propertyId: req.params.propertyId,
              recordExists: exists,
            };
          },
          hideNotFound: true,
        }),
        (req: Request, res: Response) => {
          res.json({ success: true });
        }
      );

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        // Probing unknown property returns 404 rather than 403
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/prop-unknown-probe`);
        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'NOT_FOUND');
      } finally {
        server.close();
      }
    });

    it('loadUserContextMiddleware: should handle ambiguous active role when user has multiple roles', async () => {
      const { app } = createTestApp();

      // Mock requireAuth
      app.use((req, res, next) => {
        req.auth = {
          userId: 'user_clerk_multi',
          claims: {},
        };
        next();
      });

      // Mock AuthorizationService resolution throwing AmbiguousRoleSelectionError
      const originalResolver = AuthorizationService.resolveUserAuthorizationContext;
      AuthorizationService.resolveUserAuthorizationContext = async () => {
        throw new AmbiguousRoleSelectionError(['hostel_owner', 'property_manager_warden']);
      };

      try {
        app.get('/api/v1/context-test', loadUserContextMiddleware, (req, res) => {
          res.json({ ok: true });
        });

        const server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        const port = (server.address() as any).port;

        try {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/context-test`);
          assert.strictEqual(res.status, 403);
          const body = (await res.json()) as any;
          assert.strictEqual(body.error?.code, 'ACTIVE_ROLE_REQUIRED');
          assert.deepStrictEqual(body.error?.details?.availableRoles, [
            'hostel_owner',
            'property_manager_warden',
          ]);
        } finally {
          server.close();
        }
      } finally {
        AuthorizationService.resolveUserAuthorizationContext = originalResolver;
      }
    });

    it('loadUserContextMiddleware: should reject with 403 ROLE_NOT_ASSIGNED when requesting unassigned role', async () => {
      const { app } = createTestApp();

      app.use((req, res, next) => {
        req.auth = {
          userId: 'user_clerk_single',
          claims: {},
        };
        next();
      });

      const originalResolver = AuthorizationService.resolveUserAuthorizationContext;
      AuthorizationService.resolveUserAuthorizationContext = async (_uid, role) => {
        if (role !== 'hostel_owner') {
          throw new RoleNotAssignedError(role || '');
        }
        return {
          internalUserId: 'user-001',
          clerkUserId: 'user_clerk_single',
          email: 'single@example.com',
          displayName: 'Single Role User',
          userStatus: 'active',
          activeRole: ROLE_KEYS.HOSTEL_OWNER,
          activeRoleAssignment: {
            assignmentId: 'assign-1',
            roleKey: ROLE_KEYS.HOSTEL_OWNER,
            roleName: 'Hostel Owner',
            scopeType: 'owned_property',
            scopeIds: ['p1'],
          },
          availableRoleAssignments: [],
          explicitGrants: new Map(),
        };
      };

      try {
        app.get('/api/v1/context-role-test', loadUserContextMiddleware, (req, res) => {
          sendSuccess(res, { activeRole: req.userContext?.activeRole });
        });

        const server = app.listen(0);
        await new Promise((resolve) => server.once('listening', resolve));
        const port = (server.address() as any).port;

        try {
          // Request unassigned role
          const resBadRole = await fetch(`http://127.0.0.1:${port}/api/v1/context-role-test`, {
            headers: { 'X-Active-Role': 'super_admin' },
          });
          assert.strictEqual(resBadRole.status, 403);
          const bodyBadRole = (await resBadRole.json()) as any;
          assert.strictEqual(bodyBadRole.error?.code, 'ROLE_NOT_ASSIGNED');

          // Request assigned role
          const resGoodRole = await fetch(`http://127.0.0.1:${port}/api/v1/context-role-test`, {
            headers: { 'X-Active-Role': 'hostel_owner' },
          });
          assert.strictEqual(resGoodRole.status, 200);
          const bodyGoodRole = (await resGoodRole.json()) as any;
          assert.strictEqual(bodyGoodRole.data?.activeRole, 'hostel_owner');
        } finally {
          server.close();
        }
      } finally {
        AuthorizationService.resolveUserAuthorizationContext = originalResolver;
      }
    });
  });

  describe('5. Mongoose Models Schema Verification (SRS §9)', () => {
    it('UserModel: should require clerkUserId, email, and displayName', async () => {
      const doc = new UserModel({});
      await assert.rejects(
        async () => doc.validate(),
        (err: any) => {
          assert.ok(err?.errors['clerkUserId']);
          assert.ok(err?.errors['email']);
          assert.ok(err?.errors['displayName']);
          return true;
        }
      );
    });

    it('RoleModel: should validate key enum against system roles', async () => {
      const validRole = new RoleModel({
        key: ROLE_KEYS.SUPER_ADMIN,
        name: 'AV Platform Super Admin',
        description: 'Test',
      });
      await validRole.validate();

      const invalidRole = new RoleModel({
        key: 'invented_role',
        name: 'Invalid',
        description: 'Test',
      });
      await assert.rejects(
        async () => invalidRole.validate(),
        (err: any) => {
          assert.ok(err?.errors['key']);
          return true;
        }
      );
    });

    it('PermissionModel: should require key, module, resource, and action', async () => {
      const doc = new PermissionModel({});
      await assert.rejects(
        async () => doc.validate(),
        (err: any) => {
          assert.ok(err?.errors['key']);
          assert.ok(err?.errors['module']);
          assert.ok(err?.errors['resource']);
          assert.ok(err?.errors['action']);
          return true;
        }
      );
    });

    it('UserRoleAssignmentModel: should require userId, roleId, and validate scopeType', async () => {
      const doc = new UserRoleAssignmentModel({
        scopeType: 'invalid_scope',
      });
      await assert.rejects(
        async () => doc.validate(),
        (err: any) => {
          assert.ok(err?.errors['userId']);
          assert.ok(err?.errors['roleId']);
          assert.ok(err?.errors['scopeType']);
          return true;
        }
      );
    });

    it('PermissionGrantModel: should validate effect enum (allow/deny)', async () => {
      const validGrant = new PermissionGrantModel({
        roleAssignmentId: '507f1f77bcf86cd799439011',
        permissionKey: 'property.verification.approve',
        effect: 'allow',
      });
      await validGrant.validate();

      const invalidGrant = new PermissionGrantModel({
        roleAssignmentId: '507f1f77bcf86cd799439011',
        permissionKey: 'property.verification.approve',
        effect: 'invalid_effect',
      });
      await assert.rejects(
        async () => invalidGrant.validate(),
        (err: any) => {
          assert.ok(err?.errors['effect']);
          return true;
        }
      );
    });
  });
});
