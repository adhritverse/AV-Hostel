import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import {
  setRequiredTransactionRunnerForTesting,
  TransactionRequiredError,
} from '../src/database/transaction';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BuildingModel } from '../src/database/models/inventory/Building';
import { FloorModel } from '../src/database/models/inventory/Floor';
import { RoomModel } from '../src/database/models/inventory/Room';
import { BedModel } from '../src/database/models/inventory/Bed';
import { BookingModel } from '../src/database/models/bookings/Booking';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { UserModel } from '../src/database/models/users/User';
import { NotificationService } from '../src/modules/notifications/services/notification.service';
import {
  InventoryService,
  HierarchyConflictError,
  DeletionIntegrityError,
} from '../src/modules/properties/services/inventory.service';
import {
  BookingService,
  BedUnavailableError,
  BookingConflictError,
} from '../src/modules/bookings/services/booking.service';
import { AllocationService } from '../src/modules/tenants/services/allocation.service';
import { TenantService } from '../src/modules/tenants/services/tenant.service';
import { UserService } from '../src/modules/users/services/user.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('Inventory, Booking, Allocation & Reconciliation Deep Audit E2E Suite', () => {
  const runSuffix = new Types.ObjectId().toString().slice(-8);
  const ownerId = new Types.ObjectId();
  const student1Id = new Types.ObjectId();
  const student2Id = new Types.ObjectId();
  const pmId = new Types.ObjectId();
  const propertyId = new Types.ObjectId();
  const buildingId = new Types.ObjectId();
  const floorId = new Types.ObjectId();
  const roomId = new Types.ObjectId();

  const ownerCtx: UserAuthorizationContext = {
    userId: `clerk_owner_${runSuffix}`,
    internalUserId: ownerId.toString(),
    email: `owner.${runSuffix}@example.com`,
    displayName: 'Audit Owner',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
      scopeIds: [propertyId.toString()],
    },
    permissions: [],
  };

  const pmCityCtx: UserAuthorizationContext = {
    userId: `clerk_pm_${runSuffix}`,
    internalUserId: pmId.toString(),
    email: `pm.${runSuffix}@example.com`,
    displayName: 'Audit PM',
    userStatus: 'active',
    activeRole: ROLE_KEYS.PLATFORM_MANAGER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
      scopeIds: ['BENGALURU'],
    },
    permissions: [],
  };

  const student1Ctx: UserAuthorizationContext = {
    userId: `clerk_s1_${runSuffix}`,
    internalUserId: student1Id.toString(),
    email: `s1.${runSuffix}@example.com`,
    displayName: 'Audit Student 1',
    userStatus: 'active',
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      scopeType: 'own_record',
      scopeIds: [],
    },
    permissions: [],
  };

  let originalNotifyUser: typeof NotificationService.notifyUser;
  const capturedNotifications: Array<{ userId: string; type: string; title: string }> = [];

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();

    // Sync Bed indexes so partial unique index on (roomId, bedCode) is active
    await BedModel.syncIndexes();

    originalNotifyUser = NotificationService.notifyUser;
    (NotificationService as any).notifyUser = async (
      userId: any,
      type: string,
      title: string
    ) => {
      capturedNotifications.push({ userId: userId.toString(), type, title });
      return null;
    };

    await UserModel.create([
      {
        _id: ownerId,
        clerkUserId: `clerk_owner_${runSuffix}`,
        email: `owner.${runSuffix}@example.com`,
        displayName: 'Audit Owner',
        status: 'active',
      },
      {
        _id: student1Id,
        clerkUserId: `clerk_s1_${runSuffix}`,
        email: `s1.${runSuffix}@example.com`,
        displayName: 'Audit Student 1',
        status: 'active',
      },
      {
        _id: student2Id,
        clerkUserId: `clerk_s2_${runSuffix}`,
        email: `s2.${runSuffix}@example.com`,
        displayName: 'Audit Student 2',
        status: 'active',
      },
    ]);

    await PropertyModel.create({
      _id: propertyId,
      ownerId,
      name: `Audit Hostel ${runSuffix}`,
      slug: `audit-hostel-${runSuffix}`,
      address: '123 Audit Lane',
      locality: 'Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'active',
      verificationStatus: 'verified',
      isPublished: true,
      isDeleted: false,
    });

    await BuildingModel.create({
      _id: buildingId,
      propertyId,
      name: 'Block A',
      code: `BLK-${runSuffix}`,
      isDeleted: false,
    });

    await FloorModel.create({
      _id: floorId,
      propertyId,
      buildingId,
      level: 1,
      name: 'Floor 1',
      isDeleted: false,
    });

    await RoomModel.create({
      _id: roomId,
      propertyId,
      buildingId,
      floorId,
      roomNumber: `101-${runSuffix}`,
      sharingType: 'double',
      capacity: 2,
      isDeleted: false,
    });
  });

  after(async () => {
    NotificationService.notifyUser = originalNotifyUser;
    setRequiredTransactionRunnerForTesting(null);

    await Promise.all([
      AllocationModel.deleteMany({ propertyId }),
      BookingModel.deleteMany({ propertyId }),
      TenantModel.deleteMany({ propertyId }),
      BedModel.deleteMany({ propertyId }),
      RoomModel.deleteMany({ propertyId }),
      FloorModel.deleteMany({ propertyId }),
      BuildingModel.deleteMany({ propertyId }),
      PropertyModel.deleteMany({ _id: propertyId }),
      UserModel.deleteMany({ _id: { $in: [ownerId, student1Id, student2Id] } }),
      AuditLogModel.deleteMany({ actorId: { $in: [ownerId, student1Id, student2Id, pmId] } }),
    ]);

    await mongoose.disconnect();
  });

  it('enforces Bed/Room inventory integrity: capacity floor, unique bedCode, occupied protection & deletion guard', async () => {
    const bedA = await InventoryService.createBed(
      propertyId.toString(),
      {
        roomId: roomId.toString(),
        bedCode: `A1-${runSuffix}`,
        status: 'available',
        rentAmountMinor: 800000,
        depositAmountMinor: 1600000,
      },
      ownerCtx
    );

    const bedB = await InventoryService.createBed(
      propertyId.toString(),
      {
        roomId: roomId.toString(),
        bedCode: `A2-${runSuffix}`,
        status: 'available',
        rentAmountMinor: 800000,
        depositAmountMinor: 1600000,
      },
      ownerCtx
    );

    // 1. Duplicate bedCode in same room must fail with HierarchyConflictError
    await assert.rejects(
      () =>
        InventoryService.createBed(
          propertyId.toString(),
          {
            roomId: roomId.toString(),
            bedCode: `A1-${runSuffix}`,
            status: 'available',
            rentAmountMinor: 800000,
            depositAmountMinor: 1600000,
          },
          ownerCtx
        ),
      HierarchyConflictError
    );

    // 2. Room capacity cannot be reduced below existing 2 beds
    await assert.rejects(
      () =>
        InventoryService.updateRoom(
          propertyId.toString(),
          roomId.toString(),
          { capacity: 1 },
          ownerCtx
        ),
      HierarchyConflictError
    );

    // 3. Soft-delete bedB (available, no bookings/allocations) and verify bedCode can be reused
    await InventoryService.deleteBed(propertyId.toString(), bedB.id, ownerCtx);

    const bedBReused = await InventoryService.createBed(
      propertyId.toString(),
      {
        roomId: roomId.toString(),
        bedCode: `A2-${runSuffix}`,
        status: 'available',
        rentAmountMinor: 850000,
        depositAmountMinor: 1700000,
      },
      ownerCtx
    );
    assert.ok(bedBReused.id);

    // 4. Allocate bedA to a tenant -> bed becomes 'occupied'
    const tenant = await TenantModel.create({
      propertyId,
      ownerId,
      userId: student1Id,
      profileSnapshot: {
        fullName: 'Audit Student 1',
        email: `s1.${runSuffix}@example.com`,
        phone: '9876543210',
      },
      status: 'pending',
      invitationStatus: 'accepted',
      isDeleted: false,
    });

    const alloc = await AllocationService.createAllocation(ownerCtx, {
      tenantId: tenant._id.toString(),
      bedId: bedA.id,
      startDate: new Date().toISOString(),
    });

    // 5. Occupied bed status cannot be manually changed to available/maintenance
    await assert.rejects(
      () =>
        InventoryService.updateBed(
          propertyId.toString(),
          bedA.id,
          { status: 'available' },
          ownerCtx
        ),
      HierarchyConflictError
    );

    // 6. Rent/deposit update on occupied bed WITHOUT changing status succeeds
    const updatedRentBed = await InventoryService.updateBed(
      propertyId.toString(),
      bedA.id,
      { rentAmountMinor: 900000 },
      ownerCtx
    );
    assert.strictEqual(updatedRentBed.rentAmountMinor, 900000);
    assert.strictEqual(updatedRentBed.status, 'occupied');

    // 7. Occupied/allocated bed cannot be deleted
    await assert.rejects(
      () => InventoryService.deleteBed(propertyId.toString(), bedA.id, ownerCtx),
      DeletionIntegrityError
    );

    // Clean up allocation & bedA/bedBReused for subsequent tests
    await AllocationService.endAllocation(alloc.id, { notes: 'Cleanup' }, ownerCtx);
    await InventoryService.deleteBed(propertyId.toString(), bedA.id, ownerCtx);
    await InventoryService.deleteBed(propertyId.toString(), bedBReused.id, ownerCtx);
  });

  it('enforces Booking bed locking, PM case-insensitive city scope, release on cancel, and correct notification', async () => {
    const bed = await InventoryService.createBed(
      propertyId.toString(),
      {
        roomId: roomId.toString(),
        bedCode: `BK1-${runSuffix}`,
        status: 'available',
        rentAmountMinor: 750000,
        depositAmountMinor: 1500000,
      },
      ownerCtx
    );

    const start = new Date(Date.now() + 5 * 86400000).toISOString();
    const end = new Date(Date.now() + 95 * 86400000).toISOString();

    // 1. Idempotent booking creation
    const idemKey = `idem-${runSuffix}`;
    const booking1 = await BookingService.createBooking(student1Id.toString(), {
      propertyId: propertyId.toString(),
      bedId: bed.id,
      requestedStart: start,
      requestedEnd: end,
      idempotencyKey: idemKey,
    });
    const booking1Dup = await BookingService.createBooking(student1Id.toString(), {
      propertyId: propertyId.toString(),
      bedId: bed.id,
      requestedStart: start,
      requestedEnd: end,
      idempotencyKey: idemKey,
    });
    assert.strictEqual(booking1.id, booking1Dup.id);

    // 2. Overlapping booking for another student must reject with BookingConflictError
    await assert.rejects(
      () =>
        BookingService.createBooking(student2Id.toString(), {
          propertyId: propertyId.toString(),
          bedId: bed.id,
          requestedStart: start,
          requestedEnd: end,
          idempotencyKey: `idem-other-${runSuffix}`,
        }),
      BookingConflictError
    );

    // 3. PM with 'BENGALURU' (case-insensitive) can accept booking -> bed becomes 'booked'
    const accepted = await BookingService.decideBooking(
      booking1.id,
      { decision: 'accept', reason: 'PM approved' },
      pmCityCtx
    );
    assert.strictEqual(accepted.status, 'accepted');

    const bedAfterAccept = await BedModel.findById(bed.id).lean();
    assert.strictEqual(bedAfterAccept?.status, 'booked');

    // 4. Booked bed cannot be deleted
    await assert.rejects(
      () => InventoryService.deleteBed(propertyId.toString(), bed.id, ownerCtx),
      DeletionIntegrityError
    );

    // 5. Booked bed cannot be forced to maintenance while active booking exists
    await assert.rejects(
      () =>
        InventoryService.updateBed(
          propertyId.toString(),
          bed.id,
          { status: 'maintenance' },
          ownerCtx
        ),
      HierarchyConflictError
    );

    // 6. Student cancels booking -> bed released back to 'available' & notification is 'booking_cancelled'
    capturedNotifications.length = 0;
    const cancelled = await BookingService.cancelBooking(
      booking1.id,
      { reason: 'Changed plans' },
      student1Ctx
    );
    assert.strictEqual(cancelled.status, 'cancelled');

    const bedAfterCancel = await BedModel.findById(bed.id).lean();
    assert.strictEqual(bedAfterCancel?.status, 'available');

    assert.ok(
      capturedNotifications.some(
        (n) => n.type === 'booking_cancelled' && n.title.includes('Cancelled')
      ),
      'Expected booking_cancelled notification, not Booking Confirmed'
    );
    assert.ok(
      !capturedNotifications.some((n) => n.title.includes('Confirmed')),
      'Must NOT send Booking Confirmed notification on cancellation'
    );

    // 7. Unavailable bed cannot be booked
    await InventoryService.updateBed(
      propertyId.toString(),
      bed.id,
      { status: 'maintenance' },
      ownerCtx
    );
    await assert.rejects(
      () =>
        BookingService.createBooking(student2Id.toString(), {
          propertyId: propertyId.toString(),
          bedId: bed.id,
          requestedStart: start,
          requestedEnd: end,
        }),
      BedUnavailableError
    );
  });

  it('does not send allocation notification if transaction aborts, and fails closed when transactions unavailable', async () => {
    const bed = await InventoryService.createBed(
      propertyId.toString(),
      {
        roomId: roomId.toString(),
        bedCode: `TX1-${runSuffix}`,
        status: 'available',
        rentAmountMinor: 700000,
        depositAmountMinor: 1400000,
      },
      ownerCtx
    );

    const tenant = await TenantModel.create({
      propertyId,
      ownerId,
      userId: student2Id,
      profileSnapshot: {
        fullName: 'Audit Student 2',
        email: `s2.${runSuffix}@example.com`,
        phone: '9876543211',
      },
      status: 'pending',
      invitationStatus: 'accepted',
      isDeleted: false,
    });

    // Simulate AuditLogModel.create throwing inside transaction -> transaction aborts -> 0 notifications
    const origAuditCreate = AuditLogModel.create;
    (AuditLogModel as any).create = async () => {
      throw new Error('Simulated audit persistence failure');
    };
    capturedNotifications.length = 0;

    try {
      await assert.rejects(
        () =>
          AllocationService.createAllocation(ownerCtx, {
            tenantId: tenant._id.toString(),
            bedId: bed.id,
            startDate: new Date().toISOString(),
          }),
        /Simulated audit persistence failure/
      );
      assert.strictEqual(
        capturedNotifications.length,
        0,
        'No notifications may be emitted when allocation transaction fails'
      );
    } finally {
      AuditLogModel.create = origAuditCreate;
    }

    // Reset bed status (since test runner skips real transaction rollback) and verify fail-closed when transactions are unsupported
    await BedModel.updateOne({ _id: bed.id }, { $set: { status: 'available' } });
    setRequiredTransactionRunnerForTesting(null);
    const origStartSession = mongoose.startSession;
    (mongoose as any).startSession = async () => ({
      inTransaction: () => false,
      startTransaction: () => {
        throw new Error('Transaction numbers are only allowed on a replica set member or mongos');
      },
      abortTransaction: async () => {},
      commitTransaction: async () => {},
      endSession: async () => {},
    });
    try {
      await assert.rejects(
        () =>
          AllocationService.createAllocation(ownerCtx, {
            tenantId: tenant._id.toString(),
            bedId: bed.id,
            startDate: new Date().toISOString(),
          }),
        TransactionRequiredError
      );
    } finally {
      (mongoose as any).startSession = origStartSession;
      setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    }
  });

  it('reconciles tenant invitations only for verified emails using normalizeEmail', async () => {
    const invitedEmailCanonical = `audit.student+${runSuffix}@gmail.com`;
    const invitedTenant = await TenantModel.create({
      propertyId,
      ownerId,
      profileSnapshot: {
        fullName: 'Normalized Email Student',
        email: invitedEmailCanonical,
        phone: '9998887776',
      },
      status: 'pending',
      invitationStatus: 'pending',
      isDeleted: false,
    });

    const linkedUser = await UserModel.create({
      clerkUserId: `clerk_alias_${runSuffix}`,
      email: `Audit.Student+${runSuffix}@GMAIL.COM`,
      displayName: 'Alias User',
      status: 'active',
    });

    try {
      // Unverified user via UserService.reconcileOrCreateUser must NOT reconcile tenancies
      const unverifiedEmail = `unverified.student+${runSuffix}@gmail.com`;
      const unverifiedTenant = await TenantModel.create({
        propertyId,
        ownerId,
        profileSnapshot: {
          fullName: 'Unverified Student',
          email: unverifiedEmail,
          phone: '9998887775',
        },
        status: 'pending',
        invitationStatus: 'pending',
        isDeleted: false,
      });
      const unverifiedClerkId = `clerk_unverified_${runSuffix}`;
      await UserService.reconcileOrCreateUser(unverifiedClerkId, {
        email: unverifiedEmail,
        email_verified: false,
        name: 'Unverified User',
      });
      const stillPending = await TenantModel.findById(unverifiedTenant._id).lean();
      assert.strictEqual(stillPending?.invitationStatus, 'pending');
      assert.ok(!stillPending?.userId, 'Unverified email must not claim pending tenant record');

      // Direct reconcileUserTenancies with mixed-case/whitespace email must link via normalizeEmail
      const count = await TenantService.reconcileUserTenancies({
        _id: linkedUser._id,
        email: `  Audit.Student+${runSuffix}@GMAIL.COM  `,
      });
      assert.strictEqual(count, 1);

      const acceptedTenant = await TenantModel.findById(invitedTenant._id).lean();
      assert.strictEqual(acceptedTenant?.invitationStatus, 'accepted');
      assert.strictEqual(acceptedTenant?.userId?.toString(), linkedUser._id.toString());

      await UserModel.deleteMany({ clerkUserId: unverifiedClerkId });
    } finally {
      await UserModel.deleteMany({ _id: linkedUser._id });
    }
  });
});
