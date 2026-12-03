import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { runCompleteSeed } from '../src/database/seed';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import {
  AllocationService,
  TenantAlreadyAllocatedError,
  BedAlreadyAllocatedError,
  BedUnavailableError,
  InvalidAllocationStateError,
  UnauthorizedAllocationAccessError,
} from '../src/modules/tenants/services/allocation.service';
import { TenantService } from '../src/modules/tenants/services/tenant.service';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { BedModel } from '../src/database/models/inventory/Bed';
import { PropertyModel } from '../src/database/models/properties/Property';
import { UserModel } from '../src/database/models/users/User';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('Comprehensive Bed Allocation, Transfer, Concurrency & RBAC Test Suite', () => {
  let primaryProperty: any;
  let secondaryProperty: any;
  let wardenUser: any;
  let wardenContext: UserAuthorizationContext;
  let ownerUser: any;
  let ownerContext: UserAuthorizationContext;
  let unauthorizedWardenContext: UserAuthorizationContext;

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();
    await runCompleteSeed();

    primaryProperty = await PropertyModel.findOne({ slug: 'greenview-luxury-student-living-koramangala' });
    secondaryProperty = await PropertyModel.findOne({ slug: 'st-mary-elite-girls-residency-btm' });
    wardenUser = await UserModel.findOne({ email: 'sihk350@gmail.com' });
    ownerUser = await UserModel.findOne({ email: 'owner.sharma@avhostel.com' });

    const assignment: any = await UserRoleAssignmentModel.findOne({ userId: wardenUser._id, isActive: true }).populate('roleId');
    const ownerAssignment: any = await UserRoleAssignmentModel.findOne({ userId: ownerUser._id, isActive: true }).populate('roleId');

    wardenContext = {
      userId: wardenUser.clerkUserId,
      internalUserId: wardenUser._id.toString(),
      email: wardenUser.email,
      displayName: wardenUser.displayName,
      userStatus: 'active',
      activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      activeRoleAssignment: {
        roleId: assignment.roleId._id.toString(),
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        scopeType: assignment.scopeType,
        scopeIds: [primaryProperty._id.toString()],
      },
      permissions: [],
    };

    ownerContext = {
      userId: ownerUser.clerkUserId,
      internalUserId: ownerUser._id.toString(),
      email: ownerUser.email,
      displayName: ownerUser.displayName,
      userStatus: 'active',
      activeRole: ROLE_KEYS.HOSTEL_OWNER,
      activeRoleAssignment: {
        roleId: ownerAssignment.roleId._id.toString(),
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        scopeType: ownerAssignment.scopeType,
        scopeIds: [],
      },
      permissions: [],
    };

    unauthorizedWardenContext = {
      ...wardenContext,
      activeRoleAssignment: {
        ...wardenContext.activeRoleAssignment,
        scopeIds: [secondaryProperty._id.toString()], // Only has access to secondary property
      },
    };
  });

  after(async () => {
    setRequiredTransactionRunnerForTesting(null);
    const mongoose = await import('mongoose');
    await mongoose.default.disconnect();
  });

  describe('Scenario A: Allocate New Bed to Eligible Resident', () => {
    it('should successfully allocate an available bed to a tenant with no active allocation', async () => {
      // Find or create an eligible tenant with no active allocation
      const candidateTenant = await TenantModel.findOne({
        propertyId: primaryProperty._id,
        status: 'pending',
      });
      assert.ok(candidateTenant, 'Pending tenant must exist from seed');

      // Find an available bed
      const availableBed = await BedModel.findOne({
        propertyId: primaryProperty._id,
        status: 'available',
      });
      assert.ok(availableBed, 'Available bed must exist in primary property');

      const alloc = await AllocationService.createAllocation(wardenContext, {
        tenantId: candidateTenant._id.toString(),
        bedId: availableBed._id.toString(),
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 90 * 86400000).toISOString(),
        notes: 'Initial check-in allocation',
      });

      assert.ok(alloc.id);
      assert.strictEqual(alloc.status, 'active');

      // Verify bed became occupied
      const updatedBed = await BedModel.findById(availableBed._id);
      assert.strictEqual(updatedBed?.status, 'occupied');

      // Verify tenant became active
      const updatedTenant = await TenantModel.findById(candidateTenant._id);
      assert.strictEqual(updatedTenant?.status, 'active');

      // Verify exactly one active allocation exists
      const activeCount = await AllocationModel.countDocuments({
        tenantId: candidateTenant._id,
        status: 'active',
      });
      assert.strictEqual(activeCount, 1);
    });
  });

  describe('Scenario B: Duplicate Allocation Protection', () => {
    it('should reject new allocation for tenant who already has an active allocation with conflict', async () => {
      // Find tenant with active allocation
      const activeAlloc = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAlloc);

      const anotherAvailableBed = await BedModel.findOne({
        propertyId: primaryProperty._id,
        status: 'available',
      });
      assert.ok(anotherAvailableBed);

      await assert.rejects(
        async () => {
          await AllocationService.createAllocation(wardenContext, {
            tenantId: activeAlloc.tenantId.toString(),
            bedId: anotherAvailableBed._id.toString(),
            startDate: new Date().toISOString(),
          });
        },
        TenantAlreadyAllocatedError
      );

      // Verify bed is still available and not claimed
      const bedCheck = await BedModel.findById(anotherAvailableBed._id);
      assert.strictEqual(bedCheck?.status, 'available');
    });

    it('should reject allocating a bed that is not available (occupied, booked, maintenance)', async () => {
      const occupiedBed = await BedModel.findOne({
        propertyId: primaryProperty._id,
        status: 'occupied',
      });
      assert.ok(occupiedBed);

      const candidateTenant = await TenantModel.findOne({
        propertyId: primaryProperty._id,
        status: 'pending',
      });

      if (candidateTenant) {
        await assert.rejects(
          async () => {
            await AllocationService.createAllocation(wardenContext, {
              tenantId: candidateTenant._id.toString(),
              bedId: occupiedBed._id.toString(),
              startDate: new Date().toISOString(),
            });
          },
          BedUnavailableError
        );
      }
    });
  });

  describe('Scenario C: Atomic Bed Transfer Workflow', () => {
    it('should atomically transfer a resident from old bed to new available bed', async () => {
      // Find active allocation
      const activeAlloc = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAlloc);

      const oldBedId = activeAlloc.bedId;
      const targetAvailableBed = await BedModel.findOne({
        propertyId: primaryProperty._id,
        status: 'available',
      });
      assert.ok(targetAvailableBed);

      const transferred = await AllocationService.transferAllocation(
        activeAlloc._id.toString(),
        {
          newBedId: targetAvailableBed._id.toString(),
          transferDate: new Date().toISOString(),
          notes: 'Transferred to quieter room',
        },
        wardenContext
      );

      assert.ok(transferred.id);
      assert.strictEqual(transferred.status, 'active');
      assert.strictEqual(transferred.previousAllocationId, activeAlloc._id.toString());

      // Old allocation must be transferred
      const oldAllocCheck = await AllocationModel.findById(activeAlloc._id);
      assert.strictEqual(oldAllocCheck?.status, 'transferred');
      assert.ok(oldAllocCheck?.checkOutAt);

      // Old bed must be available
      const oldBedCheck = await BedModel.findById(oldBedId);
      assert.strictEqual(oldBedCheck?.status, 'available');

      // Target bed must be occupied
      const newBedCheck = await BedModel.findById(targetAvailableBed._id);
      assert.strictEqual(newBedCheck?.status, 'occupied');

      // Tenant must still have exactly 1 active allocation
      const activeCount = await AllocationModel.countDocuments({
        tenantId: activeAlloc.tenantId,
        status: 'active',
      });
      assert.strictEqual(activeCount, 1);
    });

    it('should reject transfer to the same bed', async () => {
      const activeAlloc = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAlloc);

      await assert.rejects(
        async () => {
          await AllocationService.transferAllocation(
            activeAlloc._id.toString(),
            {
              newBedId: activeAlloc.bedId.toString(),
            },
            wardenContext
          );
        },
        BedUnavailableError
      );
    });

    it('should reject transfer to a bed belonging to a different property', async () => {
      const activeAlloc = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAlloc);

      const foreignBed = await BedModel.findOne({
        propertyId: secondaryProperty._id,
        status: 'available',
      });
      assert.ok(foreignBed);

      await assert.rejects(
        async () => {
          await AllocationService.transferAllocation(
            activeAlloc._id.toString(),
            {
              newBedId: foreignBed._id.toString(),
            },
            wardenContext
          );
        },
        BedUnavailableError
      );
    });
  });

  describe('Scenario D: Check-Out and End Allocation', () => {
    it('should end allocation, release bed, and update tenant status atomically', async () => {
      const activeAlloc = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAlloc);

      const bedId = activeAlloc.bedId;
      const tenantId = activeAlloc.tenantId;

      const ended = await AllocationService.endAllocation(
        activeAlloc._id.toString(),
        {
          checkOutAt: new Date().toISOString(),
          notes: 'Graduated and completed stay',
        },
        wardenContext
      );

      assert.strictEqual(ended.status, 'completed');

      // Verify bed released to available
      const bedCheck = await BedModel.findById(bedId);
      assert.strictEqual(bedCheck?.status, 'available');

      // Verify tenant marked moved_out
      const tenantCheck = await TenantModel.findById(tenantId);
      assert.strictEqual(tenantCheck?.status, 'moved_out');
      assert.ok(tenantCheck?.actualMoveOutDate);
    });
  });

  describe('Scenario E: RBAC Property Scope Enforcement', () => {
    it('should forbid warden from allocating or transferring bed on unauthorized property', async () => {
      const activeAllocOnPrimary = await AllocationModel.findOne({
        propertyId: primaryProperty._id,
        status: 'active',
      });
      assert.ok(activeAllocOnPrimary);

      const availableBed = await BedModel.findOne({
        propertyId: primaryProperty._id,
        status: 'available',
      });
      assert.ok(availableBed);

      // unauthorizedWardenContext only has access to secondaryProperty
      await assert.rejects(
        async () => {
          await AllocationService.transferAllocation(
            activeAllocOnPrimary._id.toString(),
            {
              newBedId: availableBed._id.toString(),
            },
            unauthorizedWardenContext
          );
        },
        UnauthorizedAllocationAccessError
      );
    });
  });

  describe('Scenario F: Authoritative Eligible Tenant Query', () => {
    it('should return only tenants without an active allocation when withoutActiveAllocation is true', async () => {
      const result = await TenantService.listTenants(wardenContext, {
        propertyId: primaryProperty._id.toString(),
        withoutActiveAllocation: true,
        limit: 50,
      });

      for (const t of result.tenants) {
        const hasActiveAlloc = await AllocationModel.findOne({
          tenantId: t.id,
          status: 'active',
          isDeleted: { $ne: true },
        });
        assert.strictEqual(hasActiveAlloc, null, `Tenant ${t.profileSnapshot.fullName} must NOT have an active allocation`);
      }
    });
  });

  describe('Scenario G: Concurrency Protections', () => {
    it('should prevent concurrent transfer of two residents to the same target bed', async () => {
      const activeAllocs = await AllocationModel.find({
        propertyId: primaryProperty._id,
        status: 'active',
      }).limit(2);

      if (activeAllocs.length >= 2) {
        const targetBed = await BedModel.findOne({
          propertyId: primaryProperty._id,
          status: 'available',
        });
        assert.ok(targetBed);

        const results = await Promise.allSettled([
          AllocationService.transferAllocation(
            activeAllocs[0]._id.toString(),
            { newBedId: targetBed._id.toString() },
            wardenContext
          ),
          AllocationService.transferAllocation(
            activeAllocs[1]._id.toString(),
            { newBedId: targetBed._id.toString() },
            wardenContext
          ),
        ]);

        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected');

        // Exactly one should succeed, one must be rejected to prevent duplicate occupancy
        assert.strictEqual(fulfilled.length, 1, 'Exactly one concurrent transfer must succeed');
        assert.strictEqual(rejected.length, 1, 'The competing transfer must be rejected');
      }
    });
  });
});
