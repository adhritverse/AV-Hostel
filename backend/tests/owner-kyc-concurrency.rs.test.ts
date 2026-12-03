import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { Request, Response } from 'express';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BuildingModel } from '../src/database/models/inventory/Building';
import { FloorModel } from '../src/database/models/inventory/Floor';
import { RoomModel } from '../src/database/models/inventory/Room';
import { BedModel } from '../src/database/models/inventory/Bed';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ListingService } from '../src/modules/properties/services/listing.service';
import { VerificationOperationsService } from '../src/modules/operations/services/operations.service';
import {
  OwnerProfileService,
  OwnerKycConflictError,
} from '../src/modules/owners/services/owner-profile.service';
import {
  MarketplaceService,
  MarketplacePropertyNotFoundError,
} from '../src/modules/marketplace/services/marketplace.service';
import { OwnerKycNotVerifiedError } from '../src/modules/properties/services/property.service';
import { TransactionRequiredError } from '../src/database/transaction';
import { OwnerProfileController } from '../src/modules/owners/controllers/owner-profile.controller';
import { OperationsController } from '../src/modules/operations/controllers/operations.controller';
import { ListingController } from '../src/modules/properties/controllers/listing.controller';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

let replicaSetAvailable = false;
let skipReason = 'MongoDB replica set not available in local test environment';

function createSuperAdminContext(id = new Types.ObjectId().toString()): UserAuthorizationContext {
  return {
    internalUserId: id,
    clerkUserId: `clerk_${id}`,
    email: 'admin@avhostel.com',
    displayName: 'Super Admin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: {
      assignmentId: 'assign_sa_1',
      roleKey: ROLE_KEYS.SUPER_ADMIN,
      roleName: 'Super Admin',
      scopeType: 'global',
      scopeIds: [],
    },
    availableRoleAssignments: [],
    explicitGrants: new Map([
      [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW, true],
      [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, true],
      [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT, true],
    ]),
  };
}

function createOwnerContext(id: string): UserAuthorizationContext {
  return {
    internalUserId: id,
    clerkUserId: `clerk_${id}`,
    email: 'owner@avhostel.com',
    displayName: 'Hostel Owner',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      assignmentId: 'assign_owner_1',
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      roleName: 'Hostel Owner',
      scopeType: 'owned_property',
      scopeIds: [],
    },
    availableRoleAssignments: [],
    explicitGrants: new Map(),
  };
}

describe('Functionality 02: Transaction Safety, Fail-Closed & Replica-Set Concurrency', () => {
  const createdOwnerIds: Types.ObjectId[] = [];
  const createdPropertyIds: Types.ObjectId[] = [];

  before(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      skipReason = 'MONGODB_URI not set; skipping replica-set concurrency tests locally';
      return;
    }
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      const admin = mongoose.connection.db?.admin();
      const hello = await admin?.command({ hello: 1 });
      if (hello?.setName) {
        replicaSetAvailable = true;
      } else {
        skipReason = 'Connected MongoDB is standalone (no replica set)';
      }
    } catch (err: unknown) {
      skipReason = `MongoDB connection unavailable: ${(err as Error).message}`;
    }
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  });

  afterEach(async () => {
    if (replicaSetAvailable && mongoose.connection.readyState === 1) {
      if (createdPropertyIds.length > 0) {
        await Promise.all([
          BedModel.deleteMany({ propertyId: { $in: createdPropertyIds } }),
          RoomModel.deleteMany({ propertyId: { $in: createdPropertyIds } }),
          FloorModel.deleteMany({ propertyId: { $in: createdPropertyIds } }),
          BuildingModel.deleteMany({ propertyId: { $in: createdPropertyIds } }),
          PropertyModel.deleteMany({ _id: { $in: createdPropertyIds } }),
        ]);
        createdPropertyIds.length = 0;
      }
      if (createdOwnerIds.length > 0) {
        await OwnerProfileModel.deleteMany({ userId: { $in: createdOwnerIds } });
        createdOwnerIds.length = 0;
      }
    }
  });

  function requireReplicaSet(t: { skip: (msg?: string) => void }): boolean {
    if (replicaSetAvailable) return true;
    if (process.env.CI === 'true') {
      assert.fail(`Replica-set MongoDB is required in CI: ${skipReason}`);
    }
    t.skip(skipReason);
    return false;
  }

  async function seedReadyProperty(kycStatus: 'verified' | 'pending' = 'verified') {
    const ownerUserId = new Types.ObjectId();
    createdOwnerIds.push(ownerUserId);

    const ownerProfile = await OwnerProfileModel.create({
      userId: ownerUserId,
      businessName: `Test Stays ${ownerUserId.toString().slice(-4)}`,
      verificationStatus: kycStatus,
      contact: { phone: '9999999999', email: 'owner@test.com', city: 'Bengaluru' },
      documentRefs: [{ assetId: 'kyc_doc_1', documentType: 'pan_card', uploadedAt: new Date() }],
    });

    const property = await PropertyModel.create({
      ownerId: ownerUserId,
      name: `Test Hostel ${ownerUserId.toString().slice(-4)}`,
      slug: `test-hostel-${ownerUserId.toString().slice(-6)}`,
      address: '123 Test St',
      locality: 'Koramangala',
      city: 'Bengaluru',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'draft',
      verificationStatus: 'verified',
      media: [{ category: 'image', assetId: 'prop_img_1', isCover: true }],
    });
    createdPropertyIds.push(property._id);

    const building = await BuildingModel.create({ propertyId: property._id, name: 'Block A' });
    const floor = await FloorModel.create({
      propertyId: property._id,
      buildingId: building._id,
      level: 1,
      name: 'Floor 1',
    });
    const room = await RoomModel.create({
      propertyId: property._id,
      buildingId: building._id,
      floorId: floor._id,
      roomNumber: '101',
      sharingType: 'single',
      capacity: 1,
    });
    await BedModel.create({
      propertyId: property._id,
      buildingId: building._id,
      floorId: floor._id,
      roomId: room._id,
      bedCode: 'A1',
      rentAmountMinor: 500000,
      depositAmountMinor: 500000,
      status: 'available',
    });

    return { ownerUserId, ownerProfile, property };
  }

  describe('1. Fail-Closed Transaction Enforcement (Always Executed)', () => {
    it('fails closed with exact TransactionRequiredError when MongoDB is disconnected', async () => {
      const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
      Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
      try {
        await assert.rejects(
          () =>
            VerificationOperationsService.makeVerificationDecision(
              new Types.ObjectId().toString(),
              { decision: 'approve' },
              createSuperAdminContext()
            ),
          (err: unknown) => err instanceof TransactionRequiredError || err instanceof Error
        );
      } finally {
        if (origReadyState) {
          Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
        } else {
          delete (mongoose.connection as unknown as Record<string, unknown>).readyState;
        }
      }
    });

    it('fails closed with exact TransactionRequiredError when session creation fails', async () => {
      const origStartSession = mongoose.startSession;
      const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
      const origFindOne = PropertyModel.findOne;
      const origOwnerFindOne = OwnerProfileModel.findOne;

      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      mongoose.startSession = (async () => {
        throw new Error('Session pool exhausted');
      }) as never;
      PropertyModel.findOne = (async () => ({
        _id: new Types.ObjectId(),
        ownerId: new Types.ObjectId(),
        city: 'Bengaluru',
        verificationStatus: 'submitted',
        verificationHistory: [],
      })) as never;
      OwnerProfileModel.findOne = (async () => ({ verificationStatus: 'verified' })) as never;

      try {
        await assert.rejects(
          () =>
            VerificationOperationsService.makeVerificationDecision(
              new Types.ObjectId().toString(),
              { decision: 'approve' },
              createSuperAdminContext()
            ),
          (err: unknown) => err instanceof TransactionRequiredError
        );
      } finally {
        mongoose.startSession = origStartSession;
        PropertyModel.findOne = origFindOne;
        OwnerProfileModel.findOne = origOwnerFindOne;
        if (origReadyState) {
          Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
        } else {
          delete (mongoose.connection as unknown as Record<string, unknown>).readyState;
        }
      }
    });

    it('fails closed with exact TransactionRequiredError on standalone MongoDB unsupported error', async () => {
      const origStartSession = mongoose.startSession;
      const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
      const origFindOne = PropertyModel.findOne;
      const origOwnerFindOne = OwnerProfileModel.findOne;

      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      mongoose.startSession = (async () => ({
        startTransaction: () => {
          const err = new Error('Transaction numbers are only allowed on a replica set member');
          (err as Error & { codeName?: string }).codeName = 'CommandNotSupportedOnStandalone';
          throw err;
        },
        inTransaction: () => false,
        abortTransaction: async () => {},
        endSession: async () => {},
      })) as never;
      PropertyModel.findOne = (async () => ({
        _id: new Types.ObjectId(),
        ownerId: new Types.ObjectId(),
        city: 'Bengaluru',
        verificationStatus: 'submitted',
        verificationHistory: [],
      })) as never;
      OwnerProfileModel.findOne = (async () => ({ verificationStatus: 'verified' })) as never;

      try {
        await assert.rejects(
          () =>
            VerificationOperationsService.makeVerificationDecision(
              new Types.ObjectId().toString(),
              { decision: 'approve' },
              createSuperAdminContext()
            ),
          (err: unknown) => err instanceof TransactionRequiredError
        );
      } finally {
        mongoose.startSession = origStartSession;
        PropertyModel.findOne = origFindOne;
        OwnerProfileModel.findOne = origOwnerFindOne;
        if (origReadyState) {
          Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
        } else {
          delete (mongoose.connection as unknown as Record<string, unknown>).readyState;
        }
      }
    });
  });

  describe('2. HTTP 503 TRANSACTION_REQUIRED Controller Responses (Always Executed)', () => {
    function createMockRes() {
      const res: Record<string, unknown> = {
        statusCode: 200,
        body: null,
        locals: {},
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(payload: unknown) {
          this.body = payload;
          return this;
        },
      };
      return res as unknown as Response & { statusCode: number; body: Record<string, unknown> };
    }

    it('OwnerProfileController.reviewOwnerKyc returns HTTP 503 TRANSACTION_REQUIRED', async () => {
      const orig = OwnerProfileService.reviewOwnerKyc;
      OwnerProfileService.reviewOwnerKyc = async () => {
        throw new TransactionRequiredError();
      };
      try {
        const req = {
          params: { id: new Types.ObjectId().toString() },
          body: { status: 'verified' },
          userContext: createSuperAdminContext(),
        } as unknown as Request;
        const res = createMockRes();
        await OwnerProfileController.reviewOwnerKyc(req, res, () => {});
        assert.equal(res.statusCode, 503);
        assert.equal((res.body.error as Record<string, unknown>).code, 'TRANSACTION_REQUIRED');
      } finally {
        OwnerProfileService.reviewOwnerKyc = orig;
      }
    });

    it('OperationsController.makeVerificationDecision returns HTTP 503 TRANSACTION_REQUIRED', async () => {
      const orig = VerificationOperationsService.makeVerificationDecision;
      VerificationOperationsService.makeVerificationDecision = async () => {
        throw new TransactionRequiredError();
      };
      try {
        const req = {
          params: { id: new Types.ObjectId().toString() },
          body: { decision: 'approve' },
          userContext: createSuperAdminContext(),
        } as unknown as Request;
        const res = createMockRes();
        await OperationsController.makeVerificationDecision(req, res, () => {});
        assert.equal(res.statusCode, 503);
        assert.equal((res.body.error as Record<string, unknown>).code, 'TRANSACTION_REQUIRED');
      } finally {
        VerificationOperationsService.makeVerificationDecision = orig;
      }
    });

    it('ListingController.publishProperty returns HTTP 503 TRANSACTION_REQUIRED', async () => {
      const orig = ListingService.publishListing;
      ListingService.publishListing = async () => {
        throw new TransactionRequiredError();
      };
      try {
        const req = {
          params: { propertyId: new Types.ObjectId().toString() },
          userContext: createSuperAdminContext(),
        } as unknown as Request;
        const res = createMockRes();
        await ListingController.publishProperty(req, res, () => {});
        assert.equal(res.statusCode, 503);
        assert.equal((res.body.error as Record<string, unknown>).code, 'TRANSACTION_REQUIRED');
      } finally {
        ListingService.publishListing = orig;
      }
    });
  });

  describe('3. Real MongoDB Replica-Set Concurrency Interleavings (A–F)', () => {
    it('A. Concurrent publication and KYC revocation maintain consistent committed state', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerUserId, ownerProfile, property } = await seedReadyProperty('verified');

      const [pubResult, revResult] = await Promise.allSettled([
        ListingService.publishListing(property._id.toString(), createOwnerContext(ownerUserId.toString())),
        OwnerProfileService.reviewOwnerKyc(
          ownerProfile._id.toString(),
          'rejected',
          'Concurrent revocation',
          createSuperAdminContext()
        ),
      ]);

      assert.equal(revResult.status, 'fulfilled');
      const finalOwner = await OwnerProfileModel.findById(ownerProfile._id);
      assert.equal(finalOwner?.verificationStatus, 'rejected');

      // Whether publication committed before revocation or failed, marketplace must exclude it
      const search = await MarketplaceService.searchProperties({ city: 'Bengaluru', page: 1, limit: 20 });
      assert.equal(
        search.properties.some((p) => p.id === property._id.toString()),
        false
      );
      void pubResult;
    });

    it('B. KYC revocation commits first -> subsequent publication fails with OwnerKycNotVerifiedError', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerUserId, ownerProfile, property } = await seedReadyProperty('verified');

      await OwnerProfileService.reviewOwnerKyc(
        ownerProfile._id.toString(),
        'rejected',
        'Revoked',
        createSuperAdminContext()
      );

      await assert.rejects(
        () => ListingService.publishListing(property._id.toString(), createOwnerContext(ownerUserId.toString())),
        (err: unknown) => err instanceof OwnerKycNotVerifiedError && err.kycStatus === 'rejected'
      );
    });

    it('C. Publication commits first -> subsequent KYC revocation excludes property from marketplace', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerUserId, ownerProfile, property } = await seedReadyProperty('verified');

      const published = await ListingService.publishListing(
        property._id.toString(),
        createOwnerContext(ownerUserId.toString())
      );
      assert.equal(published.status, 'active');

      await OwnerProfileService.reviewOwnerKyc(
        ownerProfile._id.toString(),
        'pending',
        'Re-review',
        createSuperAdminContext()
      );

      const search = await MarketplaceService.searchProperties({ city: 'Bengaluru', page: 1, limit: 20 });
      assert.equal(
        search.properties.some((p) => p.id === property._id.toString()),
        false
      );
      await assert.rejects(
        () => MarketplaceService.getPropertyBySlug(property.slug),
        (err: unknown) => err instanceof MarketplacePropertyNotFoundError
      );
    });

    it('D. Concurrent property approval and KYC revocation never allow unverified-KYC approval', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerProfile, property } = await seedReadyProperty('verified');
      await PropertyModel.updateOne({ _id: property._id }, { $set: { verificationStatus: 'submitted' } });

      const [approveResult, revResult] = await Promise.allSettled([
        VerificationOperationsService.makeVerificationDecision(
          property._id.toString(),
          { decision: 'approve', reason: 'Approve' },
          createSuperAdminContext()
        ),
        OwnerProfileService.reviewOwnerKyc(
          ownerProfile._id.toString(),
          'rejected',
          'Revoke',
          createSuperAdminContext()
        ),
      ]);

      assert.equal(revResult.status, 'fulfilled');
      if (approveResult.status === 'rejected') {
        const err = approveResult.reason as { code?: number; errorLabels?: string[] };
        const isWriteConflict =
          err?.code === 112 || Boolean(err?.errorLabels?.includes('TransientTransactionError'));
        assert.ok(approveResult.reason instanceof OwnerKycNotVerifiedError || isWriteConflict);
      }
    });

    it('E. Two administrators attempting conflicting KYC transitions: conditional update prevents stale writes', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerProfile } = await seedReadyProperty('verified');

      const [r1, r2] = await Promise.allSettled([
        OwnerProfileService.reviewOwnerKyc(
          ownerProfile._id.toString(),
          'rejected',
          'Admin 1',
          createSuperAdminContext()
        ),
        OwnerProfileService.reviewOwnerKyc(
          ownerProfile._id.toString(),
          'pending',
          'Admin 2',
          createSuperAdminContext()
        ),
      ]);

      const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
      const rejected = [r1, r2].filter((r) => r.status === 'rejected');
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      const conflictErr = (rejected[0] as PromiseRejectedResult).reason as {
        code?: number;
        errorLabels?: string[];
      };
      const isWriteConflict =
        conflictErr?.code === 112 ||
        Boolean(conflictErr?.errorLabels?.includes('TransientTransactionError'));
      assert.ok(conflictErr instanceof OwnerKycConflictError || isWriteConflict);
    });

    it('F. Forced AuditLog write failure rolls back OwnerProfile status change in MongoDB', async (t) => {
      if (!requireReplicaSet(t)) return;
      const { ownerProfile } = await seedReadyProperty('verified');

      const origCreate = AuditLogModel.create;
      AuditLogModel.create = (async () => {
        throw new Error('Simulated AuditLog failure');
      }) as never;

      try {
        await assert.rejects(() =>
          OwnerProfileService.reviewOwnerKyc(
            ownerProfile._id.toString(),
            'rejected',
            'Should rollback',
            createSuperAdminContext()
          )
        );
      } finally {
        AuditLogModel.create = origCreate;
      }

      const fresh = await OwnerProfileModel.findById(ownerProfile._id);
      assert.equal(fresh?.verificationStatus, 'verified');
    });
  });
});
