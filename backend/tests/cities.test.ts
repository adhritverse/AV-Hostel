import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express, { Express } from 'express';
import { Types } from 'mongoose';
import { adminRouter } from '../src/modules/admin/routes/admin.routes';
import { cityPublicRouter } from '../src/modules/cities/routes/city.routes';
import { CityModel, normalizeCityName } from '../src/database/models/cities/City';
import { PropertyModel } from '../src/database/models/properties/Property';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { CityService, CityDuplicateError, CityReferencedError } from '../src/modules/cities/services/city.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { errorHandler } from '../src/middleware/errorHandler';

describe('Centralized City Management System', () => {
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
    app.use('/api/v1/cities', cityPublicRouter);
    app.use(errorHandler);
    return app;
  }

  function createSuperAdminContext(): UserAuthorizationContext {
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
      availableRoleAssignments: [],
      explicitGrants: new Map(),
    };
  }

  function createStudentContext(): UserAuthorizationContext {
    return {
      internalUserId: 'student_user_001',
      clerkUserId: 'clerk_student_001',
      email: 'student@avhostel.com',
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
  }

  describe('1. Normalization & Duplicate Prevention (Unit)', () => {
    it('should correctly normalize city names (trim, lowercase, collapse spaces)', () => {
      assert.strictEqual(normalizeCityName('  New   Delhi  '), 'new delhi');
      assert.strictEqual(normalizeCityName('Jabalpur'), 'jabalpur');
      assert.strictEqual(normalizeCityName('  MUMBAI  '), 'mumbai');
    });

    it('should reject duplicate city creation with case variations', async () => {
      (CityModel.findOne as any) = async () => ({
        _id: new Types.ObjectId(),
        name: 'Jabalpur',
        normalizedName: 'jabalpur',
        state: 'Madhya Pradesh',
      });

      await assert.rejects(
        async () => {
          await CityService.createCity({
            name: '  jabalpur  ',
            state: 'Madhya Pradesh',
          });
        },
        (err: any) => {
          assert.ok(err instanceof CityDuplicateError);
          assert.match(err.message, /already exists/i);
          return true;
        }
      );
    });
  });

  describe('2. Super Admin Authorization & Role Boundaries (HTTP)', () => {
    it('Super Admin can list admin cities with counts (HTTP 200)', async () => {
      const app = createTestApp({
        userId: 'clerk_admin_001',
        userContext: createSuperAdminContext(),
      });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        (CityModel.find as any) = () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({
                  limit: async () => [
                    {
                      _id: new Types.ObjectId(),
                      name: 'Jabalpur',
                      normalizedName: 'jabalpur',
                      state: 'Madhya Pradesh',
                      country: 'India',
                      status: 'active',
                      createdAt: new Date(),
                      updatedAt: new Date(),
                    },
                  ],
                }),
              }),
            }),
          }),
        });
        (CityModel.countDocuments as any) = async () => 1;
        (PropertyModel.countDocuments as any) = async () => 5;
        (UserRoleAssignmentModel.countDocuments as any) = async () => 2;

        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/cities`);
        assert.strictEqual(res.status, 200);
        const json = (await res.json()) as any;
        assert.strictEqual(json.success, true);
        assert.strictEqual(json.data[0].name, 'Jabalpur');
        assert.strictEqual(json.data[0].propertyCount, 5);
        assert.strictEqual(json.data[0].platformManagerCount, 2);
      } finally {
        server.close();
      }
    });

    it('Unauthorized roles (Student / Tenant) cannot access admin city endpoints (HTTP 403)', async () => {
      const app = createTestApp({
        userId: 'clerk_student_001',
        userContext: createStudentContext(),
      });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/cities`);
        assert.strictEqual(res.status, 403);
      } finally {
        server.close();
      }
    });

    it('Super Admin can create a new city (HTTP 201)', async () => {
      const app = createTestApp({
        userId: 'clerk_admin_001',
        userContext: createSuperAdminContext(),
      });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        (CityModel.findOne as any) = async () => null; // No duplicate
        const fakeCityId = new Types.ObjectId();
        (CityModel.create as any) = async (data: any) => ({
          _id: fakeCityId,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/cities`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Indore',
            state: 'Madhya Pradesh',
            stateCode: 'MP',
            country: 'India',
          }),
        });

        assert.strictEqual(res.status, 201);
        const json = (await res.json()) as any;
        assert.strictEqual(json.success, true);
        assert.strictEqual(json.data.name, 'Indore');
      } finally {
        server.close();
      }
    });

    it('Super Admin can deactivate a city via status endpoint (HTTP 200)', async () => {
      const app = createTestApp({
        userId: 'clerk_admin_001',
        userContext: createSuperAdminContext(),
      });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const cityDoc: any = {
          _id: new Types.ObjectId(),
          name: 'Indore',
          status: 'active',
          save: async function () {
            return this;
          },
        };
        (CityModel.findById as any) = async () => cityDoc;

        const res = await fetch(`http://127.0.0.1:${port}/api/v1/admin/cities/${cityDoc._id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'inactive' }),
        });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(cityDoc.status, 'inactive');
      } finally {
        server.close();
      }
    });
  });

  describe('3. Public / Form Dropdown Listing API', () => {
    it('GET /api/v1/cities returns only active cities for forms (HTTP 200)', async () => {
      const app = createTestApp(); // No auth required for public cities dropdown
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        (CityModel.find as any) = () => ({
          sort: () => ({
            skip: () => ({
              limit: async () => [
                {
                  _id: new Types.ObjectId(),
                  name: 'Bhopal',
                  state: 'Madhya Pradesh',
                  country: 'India',
                  status: 'active',
                },
              ],
            }),
          }),
        });
        (CityModel.countDocuments as any) = async () => 1;

        const res = await fetch(`http://127.0.0.1:${port}/api/v1/cities`);
        assert.strictEqual(res.status, 200);
        const json = (await res.json()) as any;
        assert.strictEqual(json.success, true);
        assert.strictEqual(json.data.length, 1);
        assert.strictEqual(json.data[0].name, 'Bhopal');
        assert.strictEqual(json.data[0].status, 'active');
      } finally {
        server.close();
      }
    });
  });

  describe('4. Deletion Prevention for Referenced Cities', () => {
    it('should reject deletion of cities referenced by existing properties', async () => {
      const cityDoc: any = {
        _id: new Types.ObjectId(),
        name: 'Jabalpur',
        normalizedName: 'jabalpur',
      };
      (CityModel.findById as any) = async () => cityDoc;
      (PropertyModel.countDocuments as any) = async () => 3; // 3 properties reference this city

      await assert.rejects(
        async () => {
          await CityService.deleteCity(cityDoc._id.toString());
        },
        (err: any) => {
          assert.ok(err instanceof CityReferencedError);
          assert.match(err.message, /referenced by 3 property records/i);
          return true;
        }
      );
    });
  });
});
