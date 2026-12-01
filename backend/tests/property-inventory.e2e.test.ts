import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose, { Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { AccessControlService } from '../src/modules/access-control/services/access-control.service';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel } from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BuildingModel, FloorModel, RoomModel, BedModel } from '../src/database/models/inventory';
import { ROLE_KEYS } from '../src/authorization/types';

interface JsonRes {
  status: number;
  body: any;
}

describe('Property Inventory Hierarchy & Setup — Backend & E2E Integration', () => {
  const runSuffix = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const superAdminId = new Types.ObjectId();
  const ownerAId = new Types.ObjectId();
  const ownerBId = new Types.ObjectId();
  const pmBlrId = new Types.ObjectId();
  const warden1Id = new Types.ObjectId();
  const studentId = new Types.ObjectId();

  const propWithInvId = new Types.ObjectId();
  const propEmptyInvId = new Types.ObjectId();
  const propMumbaiId = new Types.ObjectId();

  const buildingId = new Types.ObjectId();
  const floorId = new Types.ObjectId();
  const roomId = new Types.ObjectId();
  const bedId = new Types.ObjectId();

  const clerkIds = {
    superAdmin: `clerk_inv_sa_${runSuffix}`,
    ownerA: `clerk_inv_owna_${runSuffix}`,
    ownerB: `clerk_inv_ownb_${runSuffix}`,
    pmBlr: `clerk_inv_pm_${runSuffix}`,
    warden1: `clerk_inv_wdn_${runSuffix}`,
    student: `clerk_inv_stu_${runSuffix}`,
  };

  function createAuthApp(actingClerkId?: string) {
    const app = express();
    app.use(express.json());
    if (actingClerkId) {
      app.use((req, _res, next) => {
        req.auth = { userId: actingClerkId, sessionId: '', claims: {} };
        next();
      });
    }
    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  async function requestJson(
    app: express.Express,
    method: string,
    path: string,
    activeRole?: string,
    body?: unknown
  ): Promise<JsonRes> {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    try {
      const headers: Record<string, string> = {};
      if (activeRole !== undefined) {
        headers['Authorization'] = 'Bearer test_token';
        if (activeRole) headers['X-Active-Role'] = activeRole;
      }
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      return { status: res.status, body: json };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  before(async () => {
    await connectDatabase();
    try {
      await AccessControlService.seedSystemRoles();
    } catch {
      // Ignore concurrent upsert race across parallel CI workers
    }

    const roles = await RoleModel.find({});
    const roleMap = new Map(roles.map((r) => [r.key, r._id]));

    await UserModel.create([
      {
        _id: superAdminId,
        clerkUserId: clerkIds.superAdmin,
        email: `inv.sa.${runSuffix}@av.test`,
        normalizedEmail: `inv.sa.${runSuffix}@av.test`,
        displayName: 'Inv Super Admin',
        status: 'active',
      },
      {
        _id: ownerAId,
        clerkUserId: clerkIds.ownerA,
        email: `inv.owna.${runSuffix}@av.test`,
        normalizedEmail: `inv.owna.${runSuffix}@av.test`,
        displayName: 'Inv Owner A',
        status: 'active',
      },
      {
        _id: ownerBId,
        clerkUserId: clerkIds.ownerB,
        email: `inv.ownb.${runSuffix}@av.test`,
        normalizedEmail: `inv.ownb.${runSuffix}@av.test`,
        displayName: 'Inv Owner B',
        status: 'active',
      },
      {
        _id: pmBlrId,
        clerkUserId: clerkIds.pmBlr,
        email: `inv.pm.${runSuffix}@av.test`,
        normalizedEmail: `inv.pm.${runSuffix}@av.test`,
        displayName: 'Inv PM Bengaluru',
        status: 'active',
      },
      {
        _id: warden1Id,
        clerkUserId: clerkIds.warden1,
        email: `inv.wdn.${runSuffix}@av.test`,
        normalizedEmail: `inv.wdn.${runSuffix}@av.test`,
        displayName: 'Inv Warden 1',
        status: 'active',
      },
      {
        _id: studentId,
        clerkUserId: clerkIds.student,
        email: `inv.stu.${runSuffix}@av.test`,
        normalizedEmail: `inv.stu.${runSuffix}@av.test`,
        displayName: 'Inv Student',
        status: 'active',
      },
    ]);

    await UserRoleAssignmentModel.create([
      {
        userId: superAdminId,
        roleId: roleMap.get(ROLE_KEYS.SUPER_ADMIN)!,
        scopeType: 'platform_all',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: ownerAId,
        roleId: roleMap.get(ROLE_KEYS.HOSTEL_OWNER)!,
        scopeType: 'owned_property',
        scopeIds: [propWithInvId.toString(), propEmptyInvId.toString()],
        isActive: true,
      },
      {
        userId: ownerBId,
        roleId: roleMap.get(ROLE_KEYS.HOSTEL_OWNER)!,
        scopeType: 'owned_property',
        scopeIds: [propMumbaiId.toString()],
        isActive: true,
      },
      {
        userId: pmBlrId,
        roleId: roleMap.get(ROLE_KEYS.PLATFORM_MANAGER)!,
        scopeType: 'assigned_city',
        scopeIds: ['Bangalore'],
        isActive: true,
      },
      {
        userId: warden1Id,
        roleId: roleMap.get(ROLE_KEYS.PROPERTY_MANAGER_WARDEN)!,
        scopeType: 'assigned_property',
        scopeIds: [propWithInvId.toString()],
        isActive: true,
      },
      {
        userId: studentId,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ]);

    await PropertyModel.create([
      {
        _id: propWithInvId,
        ownerId: ownerAId,
        name: `Greenview Inv ${runSuffix}`,
        slug: `greenview-inv-${runSuffix}`,
        address: '100 Feet Road, BTM',
        locality: 'BTM Layout',
        city: 'Bengaluru',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
      },
      {
        _id: propEmptyInvId,
        ownerId: ownerAId,
        name: `Empty Inv ${runSuffix}`,
        slug: `empty-inv-${runSuffix}`,
        address: 'HSR Sector 2',
        locality: 'HSR Layout',
        city: 'Bengaluru',
        propertyType: 'pg',
        genderCategory: 'boys',
        status: 'draft',
        verificationStatus: 'unverified',
      },
      {
        _id: propMumbaiId,
        ownerId: ownerBId,
        name: `Mumbai Inv ${runSuffix}`,
        slug: `mumbai-inv-${runSuffix}`,
        address: 'Bandra West',
        locality: 'Bandra',
        city: 'Mumbai',
        propertyType: 'hostel',
        genderCategory: 'girls',
        status: 'active',
        verificationStatus: 'verified',
      },
    ]);

    await BuildingModel.create({
      _id: buildingId,
      propertyId: propWithInvId,
      name: 'Block Alpha',
      code: 'BLK-A',
    });

    await FloorModel.create({
      _id: floorId,
      propertyId: propWithInvId,
      buildingId,
      name: 'First Floor',
      level: 1,
    });

    await RoomModel.create({
      _id: roomId,
      propertyId: propWithInvId,
      buildingId,
      floorId,
      roomNumber: '101',
      sharingType: 'double',
      capacity: 2,
    });

    await BedModel.create({
      _id: bedId,
      propertyId: propWithInvId,
      roomId,
      bedCode: '101-A',
      status: 'available',
      rentAmountMinor: 1200000,
      depositAmountMinor: 2400000,
    });
  });

  after(async () => {
    await BedModel.deleteMany({ _id: bedId });
    await RoomModel.deleteMany({ _id: roomId });
    await FloorModel.deleteMany({ _id: floorId });
    await BuildingModel.deleteMany({ _id: buildingId });
    await PropertyModel.deleteMany({
      _id: { $in: [propWithInvId, propEmptyInvId, propMumbaiId] },
    });
    await UserRoleAssignmentModel.deleteMany({
      userId: { $in: [superAdminId, ownerAId, ownerBId, pmBlrId, warden1Id, studentId] },
    });
    await UserModel.deleteMany({
      _id: { $in: [superAdminId, ownerAId, ownerBId, pmBlrId, warden1Id, studentId] },
    });
    await mongoose.disconnect();
  });

  it('Super Admin E2E: lists properties, loads full Building -> Floor -> Room -> Bed hierarchy, and updates Property Setup', async () => {
    const saApp = createAuthApp(clerkIds.superAdmin);

    // 1. All Properties
    const listRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties?search=${encodeURIComponent(runSuffix)}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.body.data.some((p: any) => p.id === propWithInvId.toString()));

    // 2. Property Detail + Buildings + Floors + Rooms + Beds
    const propRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(propRes.status, 200);
    assert.strictEqual(propRes.body.data.id, propWithInvId.toString());

    const bldRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(bldRes.status, 200);
    assert.strictEqual(bldRes.body.data.length, 1);
    assert.strictEqual(bldRes.body.data[0].id, buildingId.toString());

    const flrRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/floors?buildingId=${buildingId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(flrRes.status, 200);
    assert.strictEqual(flrRes.body.data.length, 1);

    const rmRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/rooms?floorId=${floorId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(rmRes.status, 200);
    assert.strictEqual(rmRes.body.data.length, 1);

    const bedRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/beds?roomId=${roomId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(bedRes.status, 200);
    assert.strictEqual(bedRes.body.data.length, 1);
    assert.strictEqual(bedRes.body.data[0].bedCode, '101-A');

    // 3. Property Setup PATCH -> return to Inventory
    const setupRes = await requestJson(
      saApp,
      'PATCH',
      `/api/v1/properties/${propWithInvId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN,
      { description: 'Updated via Super Admin Setup' }
    );
    assert.strictEqual(setupRes.status, 200);
    assert.strictEqual(setupRes.body.data.property.description, 'Updated via Super Admin Setup');
  });

  it('returns empty array cleanly for a property with no inventory configured', async () => {
    const saApp = createAuthApp(clerkIds.superAdmin);
    const propRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propEmptyInvId.toString()}`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(propRes.status, 200);

    const bldRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propEmptyInvId.toString()}/buildings`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(bldRes.status, 200);
    assert.deepStrictEqual(bldRes.body.data, []);
  });

  it('handles invalid property ID (400), nonexistent property (404), unauthenticated (401), and student role (403)', async () => {
    const unauthApp = createAuthApp();
    const unauthRes = await requestJson(
      unauthApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`
    );
    assert.strictEqual(unauthRes.status, 401);

    const saApp = createAuthApp(clerkIds.superAdmin);
    const invalidIdRes = await requestJson(
      saApp,
      'GET',
      '/api/v1/properties/not-a-valid-id/buildings',
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(invalidIdRes.status, 400);

    const missingId = new Types.ObjectId().toString();
    const notFoundRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${missingId}/buildings`,
      ROLE_KEYS.SUPER_ADMIN
    );
    assert.strictEqual(notFoundRes.status, 404);

    // Super Admin sending wrong X-Active-Role ('hostel_owner') -> 403 ROLE_NOT_ASSIGNED
    const wrongRoleRes = await requestJson(
      saApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.HOSTEL_OWNER
    );
    assert.strictEqual(wrongRoleRes.status, 403);

    const stuApp = createAuthApp(clerkIds.student);
    const stuRes = await requestJson(
      stuApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.STUDENT_TENANT
    );
    assert.strictEqual(stuRes.status, 403);
  });

  it('enforces property-scope isolation for Owner, Platform Manager (alias-aware city), and Warden', async () => {
    // Owner B cannot inspect Owner A's Bengaluru property inventory (404 anti-probing)
    const ownerBApp = createAuthApp(clerkIds.ownerB);
    const foreignOwnerRes = await requestJson(
      ownerBApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.HOSTEL_OWNER
    );
    assert.strictEqual(foreignOwnerRes.status, 404);

    // PM with 'Bangalore' alias can inspect 'Bengaluru' property, blocked from 'Mumbai'
    const pmApp = createAuthApp(clerkIds.pmBlr);
    const pmBlrRes = await requestJson(
      pmApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.PLATFORM_MANAGER
    );
    assert.strictEqual(pmBlrRes.status, 200);
    assert.strictEqual(pmBlrRes.body.data.length, 1);

    const pmMumbaiRes = await requestJson(
      pmApp,
      'GET',
      `/api/v1/properties/${propMumbaiId.toString()}/buildings`,
      ROLE_KEYS.PLATFORM_MANAGER
    );
    assert.strictEqual(pmMumbaiRes.status, 404);

    // Warden can inspect assigned propWithInvId, blocked from unassigned propEmptyInvId
    const wardenApp = createAuthApp(clerkIds.warden1);
    const wardenAllowed = await requestJson(
      wardenApp,
      'GET',
      `/api/v1/properties/${propWithInvId.toString()}/buildings`,
      ROLE_KEYS.PROPERTY_MANAGER_WARDEN
    );
    assert.strictEqual(wardenAllowed.status, 200);

    const wardenBlocked = await requestJson(
      wardenApp,
      'GET',
      `/api/v1/properties/${propEmptyInvId.toString()}/buildings`,
      ROLE_KEYS.PROPERTY_MANAGER_WARDEN
    );
    assert.strictEqual(wardenBlocked.status, 404);
  });
});
