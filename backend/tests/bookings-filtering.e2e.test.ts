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
import {
  RoleModel,
  UserRoleAssignmentModel,
} from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BuildingModel } from '../src/database/models/inventory/Building';
import { FloorModel } from '../src/database/models/inventory/Floor';
import { RoomModel } from '../src/database/models/inventory/Room';
import { BedModel } from '../src/database/models/inventory/Bed';
import { BookingModel } from '../src/database/models/bookings/Booking';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { bookingQuerySchema } from '../src/modules/bookings/validation/booking.validation';
import { ROLE_KEYS } from '../src/authorization/types';

interface JsonRes {
  status: number;
  body: any;
}

describe('Bookings & Demand Management — Backend Filtering, Sorting & Scope E2E', () => {
  const runSuffix = `bkf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const superAdminId = new Types.ObjectId();
  const ownerAId = new Types.ObjectId();
  const ownerBId = new Types.ObjectId();
  const pmBlrId = new Types.ObjectId();
  const wardenProp1Id = new Types.ObjectId();
  const student1Id = new Types.ObjectId();
  const student2Id = new Types.ObjectId();

  const propBlr1Id = new Types.ObjectId();
  const propBlr2Id = new Types.ObjectId();
  const propMumbaiId = new Types.ObjectId();

  const roomDoubleId = new Types.ObjectId();
  const roomSingleId = new Types.ObjectId();
  const roomTripleId = new Types.ObjectId();

  const bedDoubleId = new Types.ObjectId();
  const bedSingleId = new Types.ObjectId();
  const bedTripleId = new Types.ObjectId();

  const bConfirmedUpcomingId = new Types.ObjectId();
  const bCheckedInId = new Types.ObjectId();
  const bRequestedTripleId = new Types.ObjectId();
  const bCompletedCheckedOutId = new Types.ObjectId();
  const bForeignMumbaiId = new Types.ObjectId();
  const bCancelledId = new Types.ObjectId();

  const tenantCheckedInId = new Types.ObjectId();
  const allocationCheckedInId = new Types.ObjectId();

  const clerkIds = {
    superAdmin: `clerk_bk_sa_${runSuffix}`,
    ownerA: `clerk_bk_ownA_${runSuffix}`,
    ownerB: `clerk_bk_ownB_${runSuffix}`,
    pmBlr: `clerk_bk_pm_${runSuffix}`,
    warden1: `clerk_bk_wdn_${runSuffix}`,
    student1: `clerk_bk_stu1_${runSuffix}`,
    student2: `clerk_bk_stu2_${runSuffix}`,
  };

  function createAuthApp(actingClerkId: string) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.auth = { userId: actingClerkId, sessionId: '', claims: {} };
      next();
    });
    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  async function requestJson(
    app: express.Express,
    path: string,
    activeRole?: string
  ): Promise<JsonRes> {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    try {
      const headers: Record<string, string> = { Authorization: 'Bearer test_token' };
      if (activeRole) headers['X-Active-Role'] = activeRole;
      const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, { headers });
      const body = await res.json().catch(() => ({}));
      return { status: res.status, body };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  before(async () => {
    await connectDatabase();
    try {
      await AccessControlService.seedSystemRoles();
    } catch {
      // Ignore concurrent upsert race on fresh CI DB
    }

    const roles = await RoleModel.find({});
    const roleMap = new Map(roles.map((r) => [r.key, r._id]));

    await UserModel.create([
      {
        _id: superAdminId,
        clerkUserId: clerkIds.superAdmin,
        email: `bk.sa.${runSuffix}@av.test`,
        normalizedEmail: `bk.sa.${runSuffix}@av.test`,
        displayName: 'BK Super Admin',
        status: 'active',
      },
      {
        _id: ownerAId,
        clerkUserId: clerkIds.ownerA,
        email: `bk.owna.${runSuffix}@av.test`,
        normalizedEmail: `bk.owna.${runSuffix}@av.test`,
        displayName: 'BK Owner Alpha',
        status: 'active',
      },
      {
        _id: ownerBId,
        clerkUserId: clerkIds.ownerB,
        email: `bk.ownb.${runSuffix}@av.test`,
        normalizedEmail: `bk.ownb.${runSuffix}@av.test`,
        displayName: 'BK Owner Beta',
        status: 'active',
      },
      {
        _id: pmBlrId,
        clerkUserId: clerkIds.pmBlr,
        email: `bk.pm.${runSuffix}@av.test`,
        normalizedEmail: `bk.pm.${runSuffix}@av.test`,
        displayName: 'BK PM Bengaluru',
        status: 'active',
      },
      {
        _id: wardenProp1Id,
        clerkUserId: clerkIds.warden1,
        email: `bk.wdn.${runSuffix}@av.test`,
        normalizedEmail: `bk.wdn.${runSuffix}@av.test`,
        displayName: 'BK Warden One',
        status: 'active',
      },
      {
        _id: student1Id,
        clerkUserId: clerkIds.student1,
        email: `bk.stu1.${runSuffix}@av.test`,
        normalizedEmail: `bk.stu1.${runSuffix}@av.test`,
        displayName: `Aarav Filter ${runSuffix}`,
        status: 'active',
      },
      {
        _id: student2Id,
        clerkUserId: clerkIds.student2,
        email: `bk.stu2.${runSuffix}@av.test`,
        normalizedEmail: `bk.stu2.${runSuffix}@av.test`,
        displayName: `Diya Foreign ${runSuffix}`,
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
        scopeIds: [propBlr1Id.toString(), propBlr2Id.toString()],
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
        scopeIds: ['Bengaluru'],
        isActive: true,
      },
      {
        userId: wardenProp1Id,
        roleId: roleMap.get(ROLE_KEYS.PROPERTY_MANAGER_WARDEN)!,
        scopeType: 'assigned_property',
        scopeIds: [propBlr1Id.toString()],
        isActive: true,
      },
      {
        userId: student1Id,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: student2Id,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ]);

    await PropertyModel.create([
      {
        _id: propBlr1Id,
        ownerId: ownerAId,
        name: `Greenview Filter ${runSuffix}`,
        slug: `greenview-filter-${runSuffix}`,
        address: 'BTM 2nd Stage',
        locality: 'BTM Layout',
        city: 'Bengaluru',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
      },
      {
        _id: propBlr2Id,
        ownerId: ownerAId,
        name: `Sunrise Blr ${runSuffix}`,
        slug: `sunrise-blr-${runSuffix}`,
        address: 'Koramangala',
        locality: 'Koramangala',
        city: 'Bengaluru',
        propertyType: 'hostel',
        genderCategory: 'boys',
        status: 'active',
        verificationStatus: 'verified',
      },
      {
        _id: propMumbaiId,
        ownerId: ownerBId,
        name: `Marine Hostel ${runSuffix}`,
        slug: `marine-hostel-${runSuffix}`,
        address: 'Bandra West',
        locality: 'Bandra',
        city: 'Mumbai',
        propertyType: 'hostel',
        genderCategory: 'girls',
        status: 'active',
        verificationStatus: 'verified',
      },
    ]);

    const bld = await BuildingModel.create({ propertyId: propBlr1Id, name: 'Block A' });
    const flr = await FloorModel.create({
      propertyId: propBlr1Id,
      buildingId: bld._id,
      name: 'First Floor',
      level: 1,
    });

    await RoomModel.create([
      {
        _id: roomDoubleId,
        propertyId: propBlr1Id,
        buildingId: bld._id,
        floorId: flr._id,
        roomNumber: '201',
        sharingType: 'double',
        capacity: 2,
      },
      {
        _id: roomSingleId,
        propertyId: propBlr1Id,
        buildingId: bld._id,
        floorId: flr._id,
        roomNumber: '202',
        sharingType: 'single',
        capacity: 1,
      },
      {
        _id: roomTripleId,
        propertyId: propBlr2Id,
        buildingId: bld._id,
        floorId: flr._id,
        roomNumber: '301',
        sharingType: 'triple',
        capacity: 3,
      },
    ]);

    await BedModel.create([
      {
        _id: bedDoubleId,
        propertyId: propBlr1Id,
        roomId: roomDoubleId,
        bedCode: `D-${runSuffix}-1`,
        rentAmountMinor: 1400000, // Rs 14,000
        depositAmountMinor: 2800000,
        status: 'available',
      },
      {
        _id: bedSingleId,
        propertyId: propBlr1Id,
        roomId: roomSingleId,
        bedCode: `S-${runSuffix}-1`,
        rentAmountMinor: 2200000, // Rs 22,000
        depositAmountMinor: 4400000,
        status: 'occupied',
      },
      {
        _id: bedTripleId,
        propertyId: propBlr2Id,
        roomId: roomTripleId,
        bedCode: `T-${runSuffix}-1`,
        rentAmountMinor: 950000, // Rs 9,500
        depositAmountMinor: 1900000,
        status: 'available',
      },
    ]);

    const futureStart = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const futureEnd = new Date(Date.now() + 190 * 24 * 60 * 60 * 1000);
    const pastStart = new Date('2026-10-01T00:00:00.000Z');
    const pastEnd = new Date('2026-11-15T00:00:00.000Z');

    await BookingModel.create([
      {
        _id: bConfirmedUpcomingId,
        studentId: student1Id,
        ownerId: ownerAId,
        propertyId: propBlr1Id,
        bedId: bedDoubleId,
        requestedStart: futureStart,
        requestedEnd: futureEnd,
        status: 'confirmed',
        idempotencyKey: `idem_1_${runSuffix}`,
        createdAt: new Date('2026-11-28T10:00:00.000Z'),
      },
      {
        _id: bCheckedInId,
        studentId: student1Id,
        ownerId: ownerAId,
        propertyId: propBlr1Id,
        bedId: bedSingleId,
        requestedStart: new Date('2026-11-01T00:00:00.000Z'),
        requestedEnd: new Date('2027-04-01T00:00:00.000Z'),
        status: 'checked_in',
        idempotencyKey: `idem_2_${runSuffix}`,
        createdAt: new Date('2026-10-20T10:00:00.000Z'),
      },
      {
        _id: bRequestedTripleId,
        studentId: student2Id,
        ownerId: ownerAId,
        propertyId: propBlr2Id,
        bedId: bedTripleId,
        requestedStart: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
        requestedEnd: new Date(Date.now() + 205 * 24 * 60 * 60 * 1000),
        status: 'requested',
        idempotencyKey: `idem_3_${runSuffix}`,
        createdAt: new Date('2026-11-30T10:00:00.000Z'),
      },
      {
        _id: bCompletedCheckedOutId,
        studentId: student2Id,
        ownerId: ownerAId,
        propertyId: propBlr1Id,
        bedId: bedSingleId,
        requestedStart: pastStart,
        requestedEnd: pastEnd,
        status: 'completed',
        idempotencyKey: `idem_4_${runSuffix}`,
        createdAt: new Date('2026-09-15T10:00:00.000Z'),
      },
      {
        _id: bCancelledId,
        studentId: student1Id,
        ownerId: ownerAId,
        propertyId: propBlr2Id,
        bedId: bedTripleId,
        requestedStart: futureStart,
        requestedEnd: futureEnd,
        status: 'cancelled',
        cancellationReason: 'Plan changed',
        idempotencyKey: `idem_5_${runSuffix}`,
        createdAt: new Date('2026-11-10T10:00:00.000Z'),
      },
      {
        _id: bForeignMumbaiId,
        studentId: student2Id,
        ownerId: ownerBId,
        propertyId: propMumbaiId,
        bedId: bedSingleId,
        requestedStart: futureStart,
        requestedEnd: futureEnd,
        status: 'confirmed',
        idempotencyKey: `idem_6_${runSuffix}`,
        createdAt: new Date('2026-11-29T10:00:00.000Z'),
      },
    ]);

    await TenantModel.create({
      _id: tenantCheckedInId,
      userId: student1Id,
      propertyId: propBlr1Id,
      bookingId: bCheckedInId,
      profileSnapshot: {
        fullName: `Aarav Filter ${runSuffix}`,
        email: `bk.stu1.${runSuffix}@av.test`,
      },
      status: 'active',
    });

    await AllocationModel.create({
      _id: allocationCheckedInId,
      tenantId: tenantCheckedInId,
      propertyId: propBlr1Id,
      bedId: bedSingleId,
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      status: 'active',
      checkInAt: new Date('2026-11-01T12:00:00.000Z'),
    });
  });

  after(async () => {
    await AllocationModel.deleteMany({ _id: allocationCheckedInId });
    await TenantModel.deleteMany({ _id: tenantCheckedInId });
    await BookingModel.deleteMany({
      _id: {
        $in: [
          bConfirmedUpcomingId,
          bCheckedInId,
          bRequestedTripleId,
          bCompletedCheckedOutId,
          bCancelledId,
          bForeignMumbaiId,
        ],
      },
    });
    await BedModel.deleteMany({ _id: { $in: [bedDoubleId, bedSingleId, bedTripleId] } });
    await RoomModel.deleteMany({ _id: { $in: [roomDoubleId, roomSingleId, roomTripleId] } });
    await FloorModel.deleteMany({ propertyId: { $in: [propBlr1Id, propBlr2Id] } });
    await BuildingModel.deleteMany({ propertyId: { $in: [propBlr1Id, propBlr2Id] } });
    await PropertyModel.deleteMany({ _id: { $in: [propBlr1Id, propBlr2Id, propMumbaiId] } });
    await UserRoleAssignmentModel.deleteMany({
      userId: {
        $in: [
          superAdminId,
          ownerAId,
          ownerBId,
          pmBlrId,
          wardenProp1Id,
          student1Id,
          student2Id,
        ],
      },
    });
    await UserModel.deleteMany({
      _id: {
        $in: [
          superAdminId,
          ownerAId,
          ownerBId,
          pmBlrId,
          wardenProp1Id,
          student1Id,
          student2Id,
        ],
      },
    });
    await mongoose.disconnect();
  });

  describe('1. Query DTO Validation & Date Range Guards', () => {
    it('rejects unknown query params, invalid sortBy, invalid checkInStatus, and inverted date ranges', () => {
      assert.strictEqual(bookingQuerySchema.safeParse({ bogus: '1' }).success, false);
      assert.strictEqual(bookingQuerySchema.safeParse({ sortBy: 'random' }).success, false);
      assert.strictEqual(bookingQuerySchema.safeParse({ checkInStatus: 'invalid' }).success, false);
      assert.strictEqual(bookingQuerySchema.safeParse({ requestedFrom: 'not-a-date' }).success, false);
      assert.strictEqual(
        bookingQuerySchema.safeParse({
          checkInFrom: '2026-12-20',
          checkInTo: '2026-12-01',
        }).success,
        false
      );
      assert.strictEqual(
        bookingQuerySchema.safeParse({
          checkOutFrom: '2027-06-01',
          checkOutTo: '2027-01-01',
        }).success,
        false
      );
    });

    it('rejects HTTP 400 VALIDATION_ERROR for inverted date range query parameters', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const res = await requestJson(
        app,
        '/api/v1/bookings?requestedFrom=2026-12-25&requestedTo=2026-12-01',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('2. E2E Filtering, Check-in Derivation, Sorting & Pagination', () => {
    it('Scenario 1: finds all confirmed bookings for a single owned property', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const res = await requestJson(
        app,
        `/api/v1/bookings?propertyId=${propBlr1Id.toString()}&status=confirmed`,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.length, 1);
      assert.strictEqual(res.body.data[0].id, bConfirmedUpcomingId.toString());
      assert.strictEqual(res.body.data[0].checkInStatus, 'upcoming');
      assert.ok(res.body.meta.statusCounts);
      assert.ok(res.body.meta.filterOptions.properties.length === 2);
    });

    it('Scenario 2: finds upcoming check-ins within a scheduled date range', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const from = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const to = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const res = await requestJson(
        app,
        `/api/v1/bookings?checkInStatus=upcoming&checkInFrom=${from}&checkInTo=${to}`,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.length, 1);
      assert.strictEqual(res.body.data[0].id, bConfirmedUpcomingId.toString());
    });

    it('Scenario 3: finds physically checked-in residents and checked-out bookings', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const inRes = await requestJson(
        app,
        '/api/v1/bookings?checkInStatus=checked_in',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(inRes.status, 200);
      assert.strictEqual(inRes.body.data.length, 1);
      assert.strictEqual(inRes.body.data[0].id, bCheckedInId.toString());
      assert.strictEqual(inRes.body.data[0].checkInStatus, 'checked_in');

      const outRes = await requestJson(
        app,
        '/api/v1/bookings?checkInStatus=checked_out',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(outRes.status, 200);
      assert.strictEqual(outRes.body.data.length, 1);
      assert.strictEqual(outRes.body.data[0].id, bCompletedCheckedOutId.toString());
      assert.strictEqual(outRes.body.data[0].checkInStatus, 'checked_out');
    });

    it('Scenario 4: finds bookings matching a specific room sharing type', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const res = await requestJson(
        app,
        '/api/v1/bookings?roomType=triple',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 200);
      const ids = (res.body.data as any[]).map((b) => b.id);
      assert.ok(ids.includes(bRequestedTripleId.toString()));
      assert.ok(ids.includes(bCancelledId.toString()));
      assert.strictEqual(ids.includes(bConfirmedUpcomingId.toString()), false);
    });

    it('Scenario 5 & 6: combines multiple simultaneous filters and booking ID search', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const res = await requestJson(
        app,
        `/api/v1/bookings?status=confirmed&propertyId=${propBlr1Id.toString()}&checkInStatus=upcoming&roomType=double&search=${bConfirmedUpcomingId.toString()}`,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.length, 1);
      assert.strictEqual(res.body.data[0].id, bConfirmedUpcomingId.toString());
    });

    it('filters by request date range and check-out date range cleanly', async () => {
      const app = createAuthApp(clerkIds.ownerA);
      const reqRes = await requestJson(
        app,
        '/api/v1/bookings?requestedFrom=2026-11-29&requestedTo=2026-12-02',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(reqRes.status, 200);
      assert.strictEqual(reqRes.body.data.length, 1);
      assert.strictEqual(reqRes.body.data[0].id, bRequestedTripleId.toString());

      const outRangeRes = await requestJson(
        app,
        '/api/v1/bookings?checkOutFrom=2026-11-01&checkOutTo=2026-11-30',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(outRangeRes.status, 200);
      assert.strictEqual(outRangeRes.body.data.length, 1);
      assert.strictEqual(outRangeRes.body.data[0].id, bCompletedCheckedOutId.toString());
    });

    it('sorts accurately by rent_desc, rent_asc, checkin_asc, oldest, and paginates properly', async () => {
      const app = createAuthApp(clerkIds.ownerA);

      const rentDesc = await requestJson(
        app,
        '/api/v1/bookings?sortBy=rent_desc',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(rentDesc.status, 200);
      assert.strictEqual(rentDesc.body.data[0].bed.rentAmountMinor, 2200000);

      const rentAsc = await requestJson(
        app,
        '/api/v1/bookings?sortBy=rent_asc',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(rentAsc.status, 200);
      assert.strictEqual(rentAsc.body.data[0].bed.rentAmountMinor, 950000);

      const checkinAsc = await requestJson(
        app,
        '/api/v1/bookings?sortBy=checkin_asc',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(checkinAsc.status, 200);
      assert.strictEqual(checkinAsc.body.data[0].id, bCompletedCheckedOutId.toString());

      // Pagination check (limit=2, page=2)
      const page2 = await requestJson(
        app,
        '/api/v1/bookings?limit=2&page=2&sortBy=oldest',
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(page2.status, 200);
      assert.strictEqual(page2.body.data.length, 2);
      assert.strictEqual(page2.body.meta.pagination.total, 5);
      assert.strictEqual(page2.body.meta.pagination.totalPages, 3);
    });
  });

  describe('3. Scenario 7 & 8: Reset & Strict Cross-Role Authorization Scope', () => {
    it('never leaks unauthorized foreign properties to Owner A, PM Bengaluru, Warden, or Student', async () => {
      // Owner A attempts querying Owner B's Mumbai property explicitly
      const ownerApp = createAuthApp(clerkIds.ownerA);
      const foreignAttempt = await requestJson(
        ownerApp,
        `/api/v1/bookings?propertyId=${propMumbaiId.toString()}`,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(foreignAttempt.status, 200);
      assert.strictEqual(foreignAttempt.body.data.length, 0);

      // PM Bengaluru cannot see Mumbai bookings even when searching by Mumbai booking ID
      const pmApp = createAuthApp(clerkIds.pmBlr);
      const pmRes = await requestJson(
        pmApp,
        `/api/v1/bookings?search=${bForeignMumbaiId.toString()}`,
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(pmRes.status, 200);
      assert.strictEqual(pmRes.body.data.length, 0);

      // Warden assigned strictly to propBlr1 cannot see propBlr2 or Mumbai bookings
      const wardenApp = createAuthApp(clerkIds.warden1);
      const wRes = await requestJson(
        wardenApp,
        '/api/v1/bookings',
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN
      );
      assert.strictEqual(wRes.status, 200);
      const wardenIds = (wRes.body.data as any[]).map((b) => b.id);
      assert.ok(wardenIds.includes(bConfirmedUpcomingId.toString()));
      assert.strictEqual(wardenIds.includes(bRequestedTripleId.toString()), false);
      assert.strictEqual(wardenIds.includes(bForeignMumbaiId.toString()), false);

      // Student 1 sees only own bookings and never receives student contact PII from others
      const studentApp = createAuthApp(clerkIds.student1);
      const sRes = await requestJson(
        studentApp,
        `/api/v1/bookings?search=${encodeURIComponent(bRequestedTripleId.toString())}`,
        ROLE_KEYS.STUDENT_TENANT
      );
      assert.strictEqual(sRes.status, 200);
      assert.strictEqual(sRes.body.data.length, 0);

      // Reset (default query) returns full 5 bookings scoped to Owner A
      const resetRes = await requestJson(ownerApp, '/api/v1/bookings', ROLE_KEYS.HOSTEL_OWNER);
      assert.strictEqual(resetRes.status, 200);
      assert.strictEqual(resetRes.body.data.length, 5);
    });
  });
});
