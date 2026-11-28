import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express, { Request, Response } from 'express';
import { adminRouter } from '../src/modules/admin/routes/admin.routes';
import { AdminUserService, UserNotFoundError, SelfSuspensionError } from '../src/modules/admin/services/admin-user.service';
import {
  PlatformManagerService,
  PlatformManagerNotFoundError,
  DuplicateRoleAssignmentError,
  InvalidPermissionGrantError,
  ScopeValidationError,
  InvalidOperationError,
} from '../src/modules/admin/services/platform-manager.service';
import { AdminDashboardService } from '../src/modules/admin/services/admin-dashboard.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel } from '../src/database/models/access-control';
import { errorHandler } from '../src/middleware/errorHandler';

describe('Admin User, Platform Manager & Dashboard APIs (Tasks 1.4 & 1.5)', () => {
  // Test Express application factory
  function createTestApp(authConfig?: {
    userId?: string;
    userContext?: UserAuthorizationContext;
  }) {
    const app = express();
    app.use(express.json());

    if (authConfig?.userId) {
      app.use((req, res, next) => {
        req.auth = {
          userId: authConfig.userId!,
          sessionId: 'test_session_admin',
          claims: {},
        };
        if (authConfig.userContext) {
          req.userContext = authConfig.userContext;
        }
        next();
      });
    }

    app.use('/api/v1/admin', adminRouter);
    app.use(errorHandler);
    return app;
  }

  // Helper for valid mock Super Admin context
  function createSuperAdminContext(overrides?: Partial<UserAuthorizationContext>): UserAuthorizationContext {
    return {
      internalUserId: 'admin_user_001',
      clerkUserId: 'clerk_admin_001',
      email: 'superadmin@avhostel.com',
      displayName: 'Super Admin',
      userStatus: 'active',
      activeRole: ROLE_KEYS.SUPER_ADMIN,
      activeRoleAssignment: {
        assignmentId: 'assign_sa_001',
        roleKey: ROLE_KEYS.SUPER_ADMIN,
        roleName: 'AV Platform Super Admin',
        scopeType: 'platform_all',
        scopeIds: [],
      },
      availableRoleAssignments: [
        {
          assignmentId: 'assign_sa_001',
          roleKey: ROLE_KEYS.SUPER_ADMIN,
          roleName: 'AV Platform Super Admin',
          scopeType: 'platform_all',
          scopeIds: [],
        },
      ],
      explicitGrants: new Map(),
      ...overrides,
    };
  }

  const validObjectId = '507f1f77bcf86cd799439011';
  const targetUserId = '609b1f77bcf86cd799439022';

  describe('1. Authentication & Super Admin Authorization Enforcement (SRS §4.2, §5.1, §7.3)', () => {
    it('should reject unauthenticated requests with HTTP 401 across all admin endpoints', async () => {
      const app = createTestApp(); // No auth
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const endpoints = [
          { method: 'GET', path: '/api/v1/admin/users' },
          { method: 'PATCH', path: `/api/v1/admin/users/${validObjectId}/status` },
          { method: 'GET', path: '/api/v1/admin/platform-managers' },
          { method: 'POST', path: '/api/v1/admin/platform-managers' },
          { method: 'PATCH', path: `/api/v1/admin/platform-managers/${validObjectId}` },
        ];

        for (const ep of endpoints) {
          const res = await fetch(`http://127.0.0.1:${port}${ep.path}`, {
            method: ep.method,
            headers: { 'Content-Type': 'application/json' },
            body: ep.method !== 'GET' ? JSON.stringify({ status: 'active' }) : undefined,
          });

          assert.strictEqual(res.status, 401, `Endpoint ${ep.method} ${ep.path} must reject unauthenticated with 401`);
          const body = (await res.json()) as any;
          assert.strictEqual(body.error?.code, 'UNAUTHORIZED');
        }
      } finally {
        server.close();
      }
    });

    it('should reject non-Super-Admin roles (e.g. Student / Tenant) with HTTP 403', async () => {
      const studentContext: UserAuthorizationContext = {
        internalUserId: 'student_001',
        clerkUserId: 'clerk_student_001',
        email: 'student@example.com',
        displayName: 'Student User',
        userStatus: 'active',
        activeRole: ROLE_KEYS.STUDENT_TENANT,
        activeRoleAssignment: {
          assignmentId: 'assign_st_001',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student / Tenant',
          scopeType: 'own_record',
          scopeIds: [],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const app = createTestApp({ userId: 'clerk_student_001', userContext: studentContext });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'FORBIDDEN');
      } finally {
        server.close();
      }
    });

    it('should reject Platform Manager role from accessing admin management endpoints with HTTP 403', async () => {
      const pmContext: UserAuthorizationContext = {
        internalUserId: 'pm_001',
        clerkUserId: 'clerk_pm_001',
        email: 'pm@example.com',
        displayName: 'Platform Manager',
        userStatus: 'active',
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          assignmentId: 'assign_pm_001',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager / Sub-Super Admin',
          scopeType: 'assigned_city',
          scopeIds: ['city_delhi'],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const app = createTestApp({ userId: 'clerk_pm_001', userContext: pmContext });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'FORBIDDEN');
      } finally {
        server.close();
      }
    });

    it('should reject suspended user accounts immediately with HTTP 403 USER_INACTIVE', async () => {
      const suspendedAdmin = createSuperAdminContext({ userStatus: 'suspended' });
      const app = createTestApp({ userId: 'clerk_admin_001', userContext: suspendedAdmin });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'USER_INACTIVE');
      } finally {
        server.close();
      }
    });
  });

  describe('2. Admin User Management: GET /api/v1/admin/users (SRS §6.2, §7.3)', () => {
    it('should return paginated and sanitized user list with role assignments for Super Admin', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalListUsers = AdminUserService.listUsers;
      AdminUserService.listUsers = async (query) => {
        return {
          users: [
            {
              id: 'user_1',
              clerkUserId: 'clerk_1',
              email: 'owner@example.com',
              displayName: 'Hostel Owner One',
              phone: '+919876543210',
              status: 'active',
              createdAt: new Date('2026-01-01'),
              updatedAt: new Date('2026-01-01'),
              roleAssignments: [
                {
                  id: 'assign_1',
                  roleKey: ROLE_KEYS.HOSTEL_OWNER,
                  roleName: 'Hostel Owner',
                  scopeType: 'owned_property',
                  scopeIds: ['prop_100'],
                  isActive: true,
                },
              ],
            },
          ],
          pagination: {
            page: query.page || 1,
            limit: query.limit || 20,
            total: 1,
            totalPages: 1,
          },
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users?page=1&limit=10`);
        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.length, 1);
        assert.strictEqual(body.data[0].email, 'owner@example.com');
        assert.strictEqual(body.data[0].roleAssignments[0].roleKey, 'hostel_owner');
        assert.strictEqual(body.meta.pagination.total, 1);
      } finally {
        server.close();
        AdminUserService.listUsers = originalListUsers;
      }
    });

    it('should validate query filters and reject unknown status with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users?status=invalid_status`);
        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });
  });

  describe('3. Admin User Status Management: PATCH /api/v1/admin/users/:id/status (SRS §7.3)', () => {
    it('should suspend user account successfully', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdateStatus = AdminUserService.updateUserStatus;
      AdminUserService.updateUserStatus = async (id, status, context) => {
        assert.strictEqual(id, targetUserId);
        assert.strictEqual(status, 'suspended');
        return {
          id: targetUserId,
          clerkUserId: 'clerk_target_user',
          email: 'target@example.com',
          displayName: 'Target User',
          status: 'suspended',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users/${targetUserId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.user.status, 'suspended');
      } finally {
        server.close();
        AdminUserService.updateUserStatus = originalUpdateStatus;
      }
    });

    it('should reactivate user account successfully', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdateStatus = AdminUserService.updateUserStatus;
      AdminUserService.updateUserStatus = async (id, status) => {
        assert.strictEqual(status, 'active');
        return {
          id: targetUserId,
          clerkUserId: 'clerk_target_user',
          email: 'target@example.com',
          displayName: 'Target User',
          status: 'active',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users/${targetUserId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'active' }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.user.status, 'active');
      } finally {
        server.close();
        AdminUserService.updateUserStatus = originalUpdateStatus;
      }
    });

    it('should reject invalid 24-character hexadecimal ObjectId with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users/invalid-id-format/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('should reject non-existent user with HTTP 404 USER_NOT_FOUND', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdateStatus = AdminUserService.updateUserStatus;
      AdminUserService.updateUserStatus = async () => {
        throw new UserNotFoundError('User not found.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users/${validObjectId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'USER_NOT_FOUND');
      } finally {
        server.close();
        AdminUserService.updateUserStatus = originalUpdateStatus;
      }
    });

    it('Self-Lockout Safeguard: Super Admin cannot suspend their own account (HTTP 400 CANNOT_SUSPEND_SELF)', async () => {
      const adminCtx = createSuperAdminContext({ internalUserId: validObjectId });
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdateStatus = AdminUserService.updateUserStatus;
      AdminUserService.updateUserStatus = async (id, status, ctx) => {
        if (id === ctx.internalUserId && status === 'suspended') {
          throw new SelfSuspensionError('Super Admin cannot suspend their own account.');
        }
        return {} as any;
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/users/${validObjectId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'CANNOT_SUSPEND_SELF');
      } finally {
        server.close();
        AdminUserService.updateUserStatus = originalUpdateStatus;
      }
    });
  });

  describe('4. Platform Manager Management: GET /api/v1/admin/platform-managers (SRS §7.3)', () => {
    it('should list Platform Managers with assigned city scope and explicit grants', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalListPM = PlatformManagerService.listPlatformManagers;
      PlatformManagerService.listPlatformManagers = async (query) => {
        return {
          managers: [
            {
              id: 'pm_user_1',
              clerkUserId: 'clerk_pm_1',
              email: 'manager@example.com',
              displayName: 'City Manager Delhi',
              status: 'active',
              createdAt: new Date(),
              updatedAt: new Date(),
              assignment: {
                id: 'assign_pm_1',
                roleKey: ROLE_KEYS.PLATFORM_MANAGER,
                scopeType: 'assigned_city',
                scopeIds: ['city_delhi'],
                isActive: true,
              },
              permissions: [
                {
                  id: 'grant_1',
                  permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
                  effect: 'allow',
                  cityId: 'city_delhi',
                },
              ],
            },
          ],
          pagination: {
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1,
          },
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`);
        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.length, 1);
        assert.strictEqual(body.data[0].assignment.roleKey, 'platform_manager');
        assert.strictEqual(body.data[0].assignment.scopeType, 'assigned_city');
        assert.strictEqual(body.data[0].permissions[0].permissionKey, 'property.verification.approve');
      } finally {
        server.close();
        PlatformManagerService.listPlatformManagers = originalListPM;
      }
    });
  });

  describe('5. Platform Manager Creation: POST /api/v1/admin/platform-managers (SRS §4.2, §5.3, §7.3)', () => {
    it('should create Platform Manager with assigned city scope and explicit permission grants', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalCreatePM = PlatformManagerService.createPlatformManager;
      PlatformManagerService.createPlatformManager = async (dto, ctx) => {
        assert.strictEqual(dto.email, 'newpm@example.com');
        assert.deepStrictEqual(dto.assignedCities, ['city_delhi']);
        return {
          id: 'new_pm_id',
          clerkUserId: 'pending_clerk_123',
          email: dto.email,
          displayName: dto.displayName,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
          assignment: {
            id: 'new_assign_id',
            roleKey: ROLE_KEYS.PLATFORM_MANAGER,
            scopeType: 'assigned_city',
            scopeIds: dto.assignedCities,
            isActive: true,
          },
          permissions: (dto.permissions || []).map((p, idx) => ({
            id: `grant_${idx}`,
            permissionKey: p.permissionKey,
            effect: p.effect || 'allow',
            cityId: p.cityId,
          })),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const payload = {
          email: 'newpm@example.com',
          displayName: 'New Platform Manager',
          assignedCities: ['city_delhi'],
          permissions: [
            {
              permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
              effect: 'allow',
              cityId: 'city_delhi',
            },
          ],
        };

        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.manager.email, 'newpm@example.com');
        assert.strictEqual(body.data.manager.assignment.scopeType, 'assigned_city');
        assert.strictEqual(body.data.manager.permissions.length, 1);
      } finally {
        server.close();
        PlatformManagerService.createPlatformManager = originalCreatePM;
      }
    });

    it('should reject Platform Manager creation missing assignedCities with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'invalid@example.com',
            displayName: 'Invalid PM',
            assignedCities: [], // empty cities list
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('Privilege Escalation Protection: should reject invalid or uncataloged permission keys with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalCreatePM = PlatformManagerService.createPlatformManager;
      PlatformManagerService.createPlatformManager = async () => {
        throw new InvalidPermissionGrantError(
          "Permission key 'arbitrary.custom.admin' does not exist in the authoritative permission catalog."
        );
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'malicious@example.com',
            displayName: 'Attacker PM',
            assignedCities: ['city_delhi'],
            permissions: [
              {
                permissionKey: 'arbitrary.custom.admin',
                effect: 'allow',
              },
            ],
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'INVALID_PERMISSION_GRANT');
      } finally {
        server.close();
        PlatformManagerService.createPlatformManager = originalCreatePM;
      }
    });

    it('Scope Integrity: should reject permission grant targeting city outside assignedCities with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalCreatePM = PlatformManagerService.createPlatformManager;
      PlatformManagerService.createPlatformManager = async () => {
        throw new ScopeValidationError(
          "Permission grant specifies cityId 'city_mumbai', which is not within assigned cities: city_delhi"
        );
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'pm@example.com',
            displayName: 'Delhi PM',
            assignedCities: ['city_delhi'],
            permissions: [
              {
                permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
                cityId: 'city_mumbai', // Not in assigned cities!
              },
            ],
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'CITY_NOT_IN_SCOPE');
      } finally {
        server.close();
        PlatformManagerService.createPlatformManager = originalCreatePM;
      }
    });

    it('Duplicate Role Assignment: should reject duplicate manager creation with HTTP 409', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalCreatePM = PlatformManagerService.createPlatformManager;
      PlatformManagerService.createPlatformManager = async () => {
        throw new DuplicateRoleAssignmentError(
          'User already has an active Platform Manager role assignment.'
        );
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'existingpm@example.com',
            displayName: 'Existing PM',
            assignedCities: ['city_delhi'],
          }),
        });

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'DUPLICATE_ROLE_ASSIGNMENT');
      } finally {
        server.close();
        PlatformManagerService.createPlatformManager = originalCreatePM;
      }
    });
  });

  describe('6. Platform Manager Update: PATCH /api/v1/admin/platform-managers/:id (SRS §7.3)', () => {
    it('should update Platform Manager scope, status, and permissions successfully', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdatePM = PlatformManagerService.updatePlatformManager;
      PlatformManagerService.updatePlatformManager = async (id, dto) => {
        return {
          id: targetUserId,
          clerkUserId: 'clerk_pm_updated',
          email: 'pm@example.com',
          displayName: 'Platform Manager',
          status: dto.status || 'active',
          createdAt: new Date(),
          updatedAt: new Date(),
          assignment: {
            id: 'assign_pm_updated',
            roleKey: ROLE_KEYS.PLATFORM_MANAGER,
            scopeType: 'assigned_city',
            scopeIds: dto.assignedCities || ['city_delhi', 'city_mumbai'],
            isActive: dto.isActive !== undefined ? dto.isActive : true,
          },
          permissions: [
            {
              id: 'grant_new_1',
              permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
              effect: 'allow',
              cityId: 'city_delhi',
            },
          ],
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers/${targetUserId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assignedCities: ['city_delhi', 'city_mumbai'],
            permissions: [
              {
                permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
                effect: 'allow',
                cityId: 'city_delhi',
              },
            ],
          }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.deepStrictEqual(body.data.manager.assignment.scopeIds, ['city_delhi', 'city_mumbai']);
        assert.strictEqual(body.data.manager.permissions[0].permissionKey, 'property.verification.reject');
      } finally {
        server.close();
        PlatformManagerService.updatePlatformManager = originalUpdatePM;
      }
    });

    it('should reject empty update request (no fields provided) with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers/${validObjectId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('should reject non-existent Platform Manager with HTTP 404 PLATFORM_MANAGER_NOT_FOUND', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdatePM = PlatformManagerService.updatePlatformManager;
      PlatformManagerService.updatePlatformManager = async () => {
        throw new PlatformManagerNotFoundError('Platform Manager not found.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers/${validObjectId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'PLATFORM_MANAGER_NOT_FOUND');
      } finally {
        server.close();
        PlatformManagerService.updatePlatformManager = originalUpdatePM;
      }
    });

    it('Privilege Escalation Protection: should reject attempt to manage Super Admin via Platform Manager endpoint with HTTP 400', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalUpdatePM = PlatformManagerService.updatePlatformManager;
      PlatformManagerService.updatePlatformManager = async () => {
        throw new InvalidOperationError(
          'Cannot manage Super Admin accounts via Platform Manager management endpoint.'
        );
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/platform-managers/${validObjectId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'suspended' }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'INVALID_OPERATION');
      } finally {
        server.close();
        PlatformManagerService.updatePlatformManager = originalUpdatePM;
      }
    });
  });

  describe('7. Super Admin Dashboard API: GET /api/v1/admin/dashboard (SRS §4.2, §6.2, §7.3)', () => {
    it('should reject unauthenticated request with HTTP 401', async () => {
      const app = createTestApp(); // No auth
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        assert.strictEqual(res.status, 401);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'UNAUTHORIZED');
      } finally {
        server.close();
      }
    });

    it('should reject non-Super-Admin roles (e.g. Platform Manager) with HTTP 403 FORBIDDEN', async () => {
      const pmContext: UserAuthorizationContext = {
        internalUserId: 'pm_user_001',
        clerkUserId: 'clerk_pm_001',
        email: 'pm@example.com',
        displayName: 'Platform Manager',
        userStatus: 'active',
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          assignmentId: 'assign_pm_001',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager / Sub-Super Admin',
          scopeType: 'assigned_city',
          scopeIds: ['city_delhi'],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const app = createTestApp({ userId: 'clerk_pm_001', userContext: pmContext });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'FORBIDDEN');
      } finally {
        server.close();
      }
    });

    it('should reject suspended Super Admin accounts with HTTP 403 USER_INACTIVE', async () => {
      const suspendedAdmin = createSuperAdminContext({ userStatus: 'suspended' });
      const app = createTestApp({ userId: 'clerk_admin_001', userContext: suspendedAdmin });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'USER_INACTIVE');
      } finally {
        server.close();
      }
    });

    it('should return complete dashboard payload with KPIs and pending queues for Super Admin', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalGetDashboard = AdminDashboardService.getDashboardData;
      AdminDashboardService.getDashboardData = async () => {
        return {
          kpis: {
            users: {
              total: 50,
              active: 45,
              suspended: 3,
              pending: 2,
              status: 'available',
            },
            owners: {
              total: 10,
              active: 8,
              status: 'available',
            },
            platformManagers: {
              total: 4,
              active: 4,
              status: 'available',
            },
            properties: {
              total: null,
              verified: null,
              status: 'unavailable',
              message: 'Property domain models and verification workflows are scheduled for Phase 2 implementation.',
            },
            beds: {
              total: null,
              occupied: null,
              available: null,
              status: 'unavailable',
              message: 'Inventory and bed allocation domain models are scheduled for Phase 2 implementation.',
            },
            bookings: {
              total: null,
              status: 'unavailable',
              message: 'Booking request workflow and data models are scheduled for Phase 3 implementation.',
            },
          },
          pendingQueues: {
            pendingUsers: {
              count: 2,
              status: 'available',
            },
            propertyVerifications: {
              count: null,
              status: 'unavailable',
              message: 'Property verification queue workflow is scheduled for Phase 2 implementation.',
            },
            ownerOnboarding: {
              count: null,
              status: 'unavailable',
              message: 'Owner onboarding verification queue is scheduled for Phase 2 implementation.',
            },
            bookingRequests: {
              count: null,
              status: 'unavailable',
              message: 'Booking request workflow is scheduled for Phase 3 implementation.',
            },
          },
          generatedAt: new Date().toISOString(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;

        assert.strictEqual(body.success, true);
        assert.ok(body.data.kpis, 'Must include kpis object');
        assert.ok(body.data.pendingQueues, 'Must include pendingQueues object');

        // Check available KPIs
        assert.strictEqual(body.data.kpis.users.status, 'available');
        assert.strictEqual(body.data.kpis.users.total, 50);
        assert.strictEqual(body.data.kpis.users.active, 45);
        assert.strictEqual(body.data.kpis.users.suspended, 3);
        assert.strictEqual(body.data.kpis.users.pending, 2);

        assert.strictEqual(body.data.kpis.owners.status, 'available');
        assert.strictEqual(body.data.kpis.owners.total, 10);
        assert.strictEqual(body.data.kpis.owners.active, 8);

        assert.strictEqual(body.data.kpis.platformManagers.status, 'available');
        assert.strictEqual(body.data.kpis.platformManagers.total, 4);

        // Check transparent unavailable future-phase KPIs
        assert.strictEqual(body.data.kpis.properties.status, 'unavailable');
        assert.strictEqual(body.data.kpis.properties.total, null);
        assert.match(body.data.kpis.properties.message, /Phase 2/);

        assert.strictEqual(body.data.kpis.beds.status, 'unavailable');
        assert.strictEqual(body.data.kpis.beds.total, null);
        assert.match(body.data.kpis.beds.message, /Phase 2/);

        assert.strictEqual(body.data.kpis.bookings.status, 'unavailable');
        assert.strictEqual(body.data.kpis.bookings.total, null);
        assert.match(body.data.kpis.bookings.message, /Phase 3/);

        // Check pending queues
        assert.strictEqual(body.data.pendingQueues.pendingUsers.status, 'available');
        assert.strictEqual(body.data.pendingQueues.pendingUsers.count, 2);

        assert.strictEqual(body.data.pendingQueues.propertyVerifications.status, 'unavailable');
        assert.strictEqual(body.data.pendingQueues.propertyVerifications.count, null);

        assert.strictEqual(body.data.pendingQueues.ownerOnboarding.status, 'unavailable');
        assert.strictEqual(body.data.pendingQueues.ownerOnboarding.count, null);

        assert.strictEqual(body.data.pendingQueues.bookingRequests.status, 'unavailable');
        assert.strictEqual(body.data.pendingQueues.bookingRequests.count, null);

        // Generated timestamp
        assert.ok(body.data.generatedAt);
      } finally {
        server.close();
        AdminDashboardService.getDashboardData = originalGetDashboard;
      }
    });

    it('Data Sanitization: dashboard response must not leak PII, passwords, emails or internal user IDs', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalGetDashboard = AdminDashboardService.getDashboardData;
      AdminDashboardService.getDashboardData = async () => {
        return {
          kpis: {
            users: { total: 10, active: 10, suspended: 0, pending: 0, status: 'available' },
            owners: { total: 2, active: 2, status: 'available' },
            platformManagers: { total: 1, active: 1, status: 'available' },
            properties: { total: null, verified: null, status: 'unavailable', message: 'Phase 2' },
            beds: { total: null, occupied: null, available: null, status: 'unavailable', message: 'Phase 2' },
            bookings: { total: null, status: 'unavailable', message: 'Phase 3' },
          },
          pendingQueues: {
            pendingUsers: { count: 0, status: 'available' },
            propertyVerifications: { count: null, status: 'unavailable', message: 'Phase 2' },
            ownerOnboarding: { count: null, status: 'unavailable', message: 'Phase 2' },
            bookingRequests: { count: null, status: 'unavailable', message: 'Phase 3' },
          },
          generatedAt: new Date().toISOString(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        const bodyStr = await res.text();

        // Must not contain any sensitive fields or PII patterns
        assert.strictEqual(bodyStr.includes('password'), false);
        assert.strictEqual(bodyStr.includes('clerkSecretKey'), false);
        assert.strictEqual(bodyStr.includes('clerkPublishableKey'), false);
        assert.strictEqual(bodyStr.includes('email'), false);
      } finally {
        server.close();
        AdminDashboardService.getDashboardData = originalGetDashboard;
      }
    });

    it('Service Aggregation Logic: accurately computes metrics from UserModel, UserRoleAssignmentModel, PropertyModel, BedModel, BookingModel aggregations', async () => {
      const originalUserAggregate = UserModel.aggregate;
      const originalRoleFind = RoleModel.find;
      const originalAssignmentAggregate = UserRoleAssignmentModel.aggregate;
      const { PropertyModel } = await import('../src/database/models/properties/Property');
      const { BedModel } = await import('../src/database/models/inventory/Bed');
      const { BookingModel } = await import('../src/database/models/bookings/Booking');
      const { OwnerProfileModel } = await import('../src/database/models/owners/OwnerProfile');
      const originalPropAggregate = PropertyModel.aggregate;
      const originalBedAggregate = BedModel.aggregate;
      const originalBookingAggregate = BookingModel.aggregate;
      const originalOwnerProfileAggregate = OwnerProfileModel.aggregate;

      try {
        // Mock UserModel.aggregate returning status counts
        UserModel.aggregate = (async () => {
          return [
            { _id: 'active', count: 12 },
            { _id: 'suspended', count: 2 },
            { _id: 'pending', count: 1 },
          ];
        }) as any;

        // Mock RoleModel.find returning role IDs
        const mockOwnerRoleId = { toString: () => 'role_owner_111' };
        const mockPmRoleId = { toString: () => 'role_pm_222' };

        RoleModel.find = (() => ({
          select: async () => [
            { _id: mockOwnerRoleId, key: ROLE_KEYS.HOSTEL_OWNER },
            { _id: mockPmRoleId, key: ROLE_KEYS.PLATFORM_MANAGER },
          ],
        })) as any;

        // Mock UserRoleAssignmentModel.aggregate returning counts
        UserRoleAssignmentModel.aggregate = (async () => {
          return [
            { _id: { roleId: mockOwnerRoleId, isActive: true }, userCount: 4 },
            { _id: { roleId: mockOwnerRoleId, isActive: false }, userCount: 1 },
            { _id: { roleId: mockPmRoleId, isActive: true }, userCount: 2 },
          ];
        }) as any;

        // Mock PropertyModel.aggregate
        PropertyModel.aggregate = (async () => {
          return [
            { _id: 'verified', count: 5 },
            { _id: 'submitted', count: 2 },
            { _id: 'unverified', count: 3 },
          ];
        }) as any;

        // Mock BedModel.aggregate
        BedModel.aggregate = (async () => {
          return [
            { _id: 'occupied', count: 20 },
            { _id: 'available', count: 30 },
          ];
        }) as any;

        // Mock BookingModel.aggregate
        BookingModel.aggregate = (async () => {
          return [
            { _id: 'requested', count: 4 },
            { _id: 'confirmed', count: 10 },
          ];
        }) as any;

        // Mock OwnerProfileModel.aggregate
        OwnerProfileModel.aggregate = (async () => {
          return [
            { _id: 'pending', count: 2 },
            { _id: 'verified', count: 6 },
          ];
        }) as any;

        const result = await AdminDashboardService.getDashboardData();

        // Users
        assert.strictEqual(result.kpis.users.total, 15);
        assert.strictEqual(result.kpis.users.active, 12);
        assert.strictEqual(result.kpis.users.suspended, 2);
        assert.strictEqual(result.kpis.users.pending, 1);

        // Owners
        assert.strictEqual(result.kpis.owners.total, 5); // 4 active + 1 inactive
        assert.strictEqual(result.kpis.owners.active, 4);

        // Platform Managers
        assert.strictEqual(result.kpis.platformManagers.total, 2);
        assert.strictEqual(result.kpis.platformManagers.active, 2);

        // Properties
        assert.strictEqual(result.kpis.properties.total, 10);
        assert.strictEqual(result.kpis.properties.verified, 5);

        // Beds
        assert.strictEqual(result.kpis.beds.total, 50);
        assert.strictEqual(result.kpis.beds.occupied, 20);
        assert.strictEqual(result.kpis.beds.available, 30);

        // Bookings
        assert.strictEqual(result.kpis.bookings.total, 14);

        // Pending Queues
        assert.strictEqual(result.pendingQueues.pendingUsers.count, 1);
        assert.strictEqual(result.pendingQueues.propertyVerifications.count, 2);
        assert.strictEqual(result.pendingQueues.ownerOnboarding.count, 2);
        assert.strictEqual(result.pendingQueues.bookingRequests.count, 4);
      } finally {
        UserModel.aggregate = originalUserAggregate;
        RoleModel.find = originalRoleFind;
        UserRoleAssignmentModel.aggregate = originalAssignmentAggregate;
        PropertyModel.aggregate = originalPropAggregate;
        BedModel.aggregate = originalBedAggregate;
        BookingModel.aggregate = originalBookingAggregate;
        OwnerProfileModel.aggregate = originalOwnerProfileAggregate;
      }
    });

    it('Database Error Handling: gracefully handles aggregation errors via centralized error handler', async () => {
      const adminCtx = createSuperAdminContext();
      const app = createTestApp({ userId: adminCtx.clerkUserId, userContext: adminCtx });

      const originalGetDashboard = AdminDashboardService.getDashboardData;
      AdminDashboardService.getDashboardData = async () => {
        throw new Error('MongoDB aggregation connection timeout');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/dashboard`);
        assert.strictEqual(res.status, 500);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, false);
        assert.strictEqual(body.error?.code, 'INTERNAL_SERVER_ERROR');
      } finally {
        server.close();
        AdminDashboardService.getDashboardData = originalGetDashboard;
      }
    });
  });
});
