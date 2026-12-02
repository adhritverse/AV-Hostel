import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Types, ClientSession } from 'mongoose';
import {
  setRequiredTransactionRunnerForTesting,
  TransactionRequiredError,
} from '../src/database/transaction';
import { PropertyModel } from '../src/database/models/properties/Property';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { BuildingModel } from '../src/database/models/inventory/Building';
import { FloorModel } from '../src/database/models/inventory/Floor';
import { RoomModel } from '../src/database/models/inventory/Room';
import { BedModel } from '../src/database/models/inventory/Bed';
import {
  PropertyService,
  OwnerKycNotVerifiedError,
} from '../src/modules/properties/services/property.service';
import {
  VerificationOperationsService,
  PropertyNotFoundError,
} from '../src/modules/operations/services/operations.service';
import { ListingService } from '../src/modules/properties/services/listing.service';
import {
  MarketplaceService,
  MarketplacePropertyNotFoundError,
} from '../src/modules/marketplace/services/marketplace.service';
import {
  OwnerProfileService,
  OwnerKycConflictError,
} from '../src/modules/owners/services/owner-profile.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Functionality 02: Owner KYC + Property Verification & Listing Integration', () => {
  const ownerUserId = '507f1f77bcf86cd799439011';
  const pmUserId = '709b1f77bcf86cd799439033';
  const superAdminUserId = '809b1f77bcf86cd799439044';
  const propertyId = '507f1f77bcf86cd799439099';
  const ownerProfileId = '507f1f77bcf86cd799439055';

  const restores: Array<() => void> = [];
  function stubMethod<T extends object, K extends keyof T>(obj: T, key: K, impl: T[K]): void {
    const original = obj[key];
    obj[key] = impl;
    restores.push(() => {
      obj[key] = original;
    });
  }

  beforeEach(() => {
    setRequiredTransactionRunnerForTesting(async (op) => op({} as ClientSession));
  });

  afterEach(() => {
    setRequiredTransactionRunnerForTesting(null);
    while (restores.length > 0) {
      const restore = restores.pop();
      restore?.();
    }
  });

  function createOwnerContext(userId = ownerUserId): UserAuthorizationContext {
    return {
      internalUserId: userId,
      clerkUserId: `clerk_${userId}`,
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

  function createSuperAdminContext(): UserAuthorizationContext {
    return {
      internalUserId: superAdminUserId,
      clerkUserId: `clerk_${superAdminUserId}`,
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

  function createPmContext(scopeIds: string[]): UserAuthorizationContext {
    return {
      internalUserId: pmUserId,
      clerkUserId: `clerk_${pmUserId}`,
      email: 'pm@avhostel.com',
      displayName: 'Platform Manager',
      userStatus: 'active',
      activeRole: ROLE_KEYS.PLATFORM_MANAGER,
      activeRoleAssignment: {
        assignmentId: 'assign_pm_1',
        roleKey: ROLE_KEYS.PLATFORM_MANAGER,
        roleName: 'Platform Manager',
        scopeType: 'assigned_city',
        scopeIds,
      },
      availableRoleAssignments: [],
      explicitGrants: new Map([
        [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW, true],
        [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, true],
        [SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT, true],
      ]),
    };
  }

  function createMockProperty(overrides: Record<string, unknown> = {}) {
    const doc: Record<string, unknown> = {
      _id: new Types.ObjectId(propertyId),
      ownerId: new Types.ObjectId(ownerUserId),
      name: 'Sunrise Hostel',
      slug: 'sunrise-hostel',
      address: '123 Main St',
      locality: 'Koramangala',
      city: 'Bengaluru',
      propertyType: 'hostel',
      genderCategory: 'co_ed',
      status: 'draft',
      verificationStatus: 'unverified',
      verificationHistory: [],
      media: [{ _id: new Types.ObjectId(), category: 'image', assetId: 'img_1', isCover: true }],
      amenities: ['wifi'],
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => doc,
      ...overrides,
    };
    return doc;
  }

  function mockLeanQuery(result: unknown) {
    return Promise.resolve(result);
  }

  describe('1. Property Submission Gate', () => {
    it('allows verified KYC owner to submit property', async () => {
      const prop = createMockProperty({ verificationStatus: 'unverified' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery({ verificationStatus: 'verified' })) as never);

      const res = await PropertyService.submitPropertyForVerification(propertyId, createOwnerContext());
      assert.equal(res.verificationStatus, 'submitted');
    });

    it('blocks submission when OwnerProfile is missing', async () => {
      const prop = createMockProperty({ verificationStatus: 'unverified' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery(null)) as never);

      await assert.rejects(
        () => PropertyService.submitPropertyForVerification(propertyId, createOwnerContext()),
        (err: unknown) => err instanceof OwnerKycNotVerifiedError && err.kycStatus === 'missing'
      );
    });

    it('blocks submission when Owner KYC is pending or rejected', async () => {
      for (const status of ['pending', 'rejected'] as const) {
        const prop = createMockProperty({ verificationStatus: 'unverified' });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery({ verificationStatus: status })) as never);

        await assert.rejects(
          () => PropertyService.submitPropertyForVerification(propertyId, createOwnerContext()),
          (err: unknown) => err instanceof OwnerKycNotVerifiedError && err.kycStatus === status
        );
      }
    });

    it('blocks resubmission after changes_requested or rejected if Owner KYC is no longer verified', async () => {
      for (const propStatus of ['changes_requested', 'rejected'] as const) {
        const prop = createMockProperty({ verificationStatus: propStatus });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery({ verificationStatus: 'pending' })) as never);

        await assert.rejects(
          () => PropertyService.submitPropertyForVerification(propertyId, createOwnerContext()),
          (err: unknown) => err instanceof OwnerKycNotVerifiedError && err.kycStatus === 'pending'
        );
      }
    });
  });

  describe('2. Property Approval Gate & Audit', () => {
    it('approves property when Owner KYC is verified and records accurate before/after audit state', async () => {
      const prop = createMockProperty({ verificationStatus: 'submitted' });
      let capturedAudit: Record<string, unknown> | undefined;

      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', ((q: Record<string, unknown>) => {
        if (q && Object.keys(q).length === 1 && q.userId) {
          return Promise.resolve({
            _id: new Types.ObjectId(ownerProfileId),
            userId: new Types.ObjectId(ownerUserId),
            businessName: 'Sunrise Stays',
            verificationStatus: 'verified',
            contact: { phone: '9999999999', email: 'a@b.com', city: 'Bengaluru' },
            documentRefs: [],
          });
        }
        return Promise.resolve({ verificationStatus: 'verified' });
      }) as never);
      stubMethod(OwnerProfileModel, 'findOneAndUpdate', (async () => ({
        _id: new Types.ObjectId(ownerProfileId),
        userId: new Types.ObjectId(ownerUserId),
        verificationStatus: 'verified',
      })) as never);
      stubMethod(AuditLogModel, 'create', (async (docs: Array<Record<string, unknown>>) => {
        capturedAudit = docs[0];
        return docs;
      }) as never);

      const detail = await VerificationOperationsService.makeVerificationDecision(
        propertyId,
        { decision: 'approve', reason: 'Looks good' },
        createSuperAdminContext()
      );

      assert.equal(detail.property.verificationStatus, 'verified');
      assert.deepEqual(capturedAudit?.before, { verificationStatus: 'submitted' });
      assert.deepEqual(capturedAudit?.after, { verificationStatus: 'verified' });
    });

    it('blocks approval when OwnerProfile is missing, pending, or rejected', async () => {
      for (const state of [null, { verificationStatus: 'pending' }, { verificationStatus: 'rejected' }]) {
        const prop = createMockProperty({ verificationStatus: 'submitted' });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery(state)) as never);

        await assert.rejects(
          () =>
            VerificationOperationsService.makeVerificationDecision(
              propertyId,
              { decision: 'approve' },
              createSuperAdminContext()
            ),
          (err: unknown) => err instanceof OwnerKycNotVerifiedError
        );
      }
    });

    it('allows reject and request_changes even when Owner KYC is incomplete', async () => {
      for (const decision of ['reject', 'request_changes'] as const) {
        const prop = createMockProperty({ verificationStatus: 'submitted' });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (async () => null) as never);
        stubMethod(AuditLogModel, 'create', (async (docs: unknown[]) => docs) as never);

        const detail = await VerificationOperationsService.makeVerificationDecision(
          propertyId,
          { decision, reason: 'Incomplete' },
          createSuperAdminContext()
        );
        assert.equal(
          detail.property.verificationStatus,
          decision === 'reject' ? 'rejected' : 'changes_requested'
        );
      }
    });
  });

  describe('3. Review Workspace & Scope', () => {
    it('blocks Platform Manager from accessing out-of-scope property detail', async () => {
      const prop = createMockProperty({ city: 'Mumbai', verificationStatus: 'submitted' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(VerificationOperationsService as never, 'hasPermission', (() => true) as never);

      await assert.rejects(
        () =>
          VerificationOperationsService.getVerificationReviewDetail(
            propertyId,
            createPmContext(['Bengaluru'])
          ),
        (err: unknown) => err instanceof PropertyNotFoundError
      );
    });
  });

  describe('4. Listing Readiness & Publication Gate', () => {
    function stubReadyInventory() {
      stubMethod(BuildingModel, 'find', (async () => [{ _id: new Types.ObjectId() }]) as never);
      stubMethod(FloorModel, 'find', (async () => [{ _id: new Types.ObjectId() }]) as never);
      stubMethod(RoomModel, 'find', (async () => [{ _id: new Types.ObjectId() }]) as never);
      stubMethod(BedModel, 'find', (async () => [{ _id: new Types.ObjectId(), rentAmountMinor: 500000 }]) as never);
    }

    it('publishes when property and Owner KYC are both verified', async () => {
      const prop = createMockProperty({ verificationStatus: 'verified', status: 'draft' });
      const activeProp = createMockProperty({ verificationStatus: 'verified', status: 'active' });
      stubReadyInventory();
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery({ verificationStatus: 'verified' })) as never);
      stubMethod(OwnerProfileModel, 'findOneAndUpdate', (async () => ({
        _id: new Types.ObjectId(ownerProfileId),
        userId: new Types.ObjectId(ownerUserId),
        verificationStatus: 'verified',
      })) as never);
      stubMethod(PropertyModel, 'findOneAndUpdate', (async () => activeProp) as never);

      const res = await ListingService.publishListing(propertyId, createOwnerContext());
      assert.equal(res.status, 'active');
    });

    it('blocks publication for pending/rejected/missing Owner KYC, even for Super Admin', async () => {
      for (const state of [null, { verificationStatus: 'pending' }, { verificationStatus: 'rejected' }]) {
        const prop = createMockProperty({ verificationStatus: 'verified', status: 'draft' });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (() => mockLeanQuery(state)) as never);

        await assert.rejects(
          () => ListingService.publishListing(propertyId, createSuperAdminContext()),
          (err: unknown) => err instanceof OwnerKycNotVerifiedError
        );
      }
    });

    it('prevents publication on concurrent KYC revocation at final boundary', async () => {
      const prop = createMockProperty({ verificationStatus: 'verified', status: 'draft' });
      stubReadyInventory();
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);

      let currentKycStatus: 'verified' | 'pending' = 'verified';
      stubMethod(OwnerProfileModel, 'findOne', (() =>
        Object.assign(Promise.resolve({ verificationStatus: currentKycStatus }), {
          session: () => Promise.resolve({ verificationStatus: currentKycStatus }),
        })) as never);
      stubMethod(OwnerProfileModel, 'findOneAndUpdate', (async (filter: Record<string, unknown>) => {
        // Simulate concurrent revocation winning the CAS lock before publication
        currentKycStatus = 'pending';
        if (filter.verificationStatus === 'verified' && currentKycStatus !== 'verified') {
          return null;
        }
        return { verificationStatus: currentKycStatus };
      }) as never);

      await assert.rejects(
        () => ListingService.publishListing(propertyId, createOwnerContext()),
        (err: unknown) => err instanceof OwnerKycNotVerifiedError && err.kycStatus === 'pending'
      );
    });

    it('allows idempotent publish for already-active property when Owner KYC is verified', async () => {
      const prop = createMockProperty({ verificationStatus: 'verified', status: 'active' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', (async () => ({ verificationStatus: 'verified' })) as never);

      const res = await ListingService.publishListing(propertyId, createOwnerContext());
      assert.equal(res.status, 'active');
    });

    it('blocks already-active property publish when Owner KYC is missing, pending, or rejected', async () => {
      for (const state of [null, { verificationStatus: 'pending' }, { verificationStatus: 'rejected' }]) {
        const prop = createMockProperty({ verificationStatus: 'verified', status: 'active' });
        stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
        stubMethod(OwnerProfileModel, 'findOne', (async () => state) as never);

        await assert.rejects(
          () => ListingService.publishListing(propertyId, createOwnerContext()),
          (err: unknown) => err instanceof OwnerKycNotVerifiedError
        );
      }
    });
  });

  describe('5. KYC Revocation & Public Discovery', () => {
    it('blocks public discovery by slug when Owner KYC is not verified', async () => {
      const prop = createMockProperty({ verificationStatus: 'verified', status: 'active' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'exists', (async () => null) as never);

      await assert.rejects(
        () => MarketplaceService.getPropertyBySlug('sunrise-hostel'),
        (err: unknown) => err instanceof MarketplacePropertyNotFoundError
      );
    });

    it('records listing restriction audit event when Owner KYC is revoked', async () => {
      const profileDoc: Record<string, unknown> = {
        _id: new Types.ObjectId(ownerProfileId),
        userId: new Types.ObjectId(ownerUserId),
        businessName: 'Sunrise Stays',
        verificationStatus: 'verified',
        contact: { phone: '9999999999', email: 'a@b.com', city: 'Bengaluru' },
        documentRefs: [],
        save: async () => profileDoc,
      };
      const auditActions: string[] = [];

      stubMethod(OwnerProfileModel, 'findById', (async () => profileDoc) as never);
      stubMethod(OwnerProfileModel, 'findOneAndUpdate', (async () => ({
        ...profileDoc,
        verificationStatus: 'rejected',
      })) as never);
      stubMethod(AuditLogModel, 'create', (async (docs: Array<{ action: string }>) => {
        auditActions.push(...docs.map((d) => d.action));
        return docs;
      }) as never);

      await OwnerProfileService.reviewOwnerKyc(
        ownerProfileId,
        'rejected',
        'Document expired',
        createSuperAdminContext()
      );

      assert.ok(auditActions.includes('owner.kyc.rejected'));
      assert.ok(auditActions.includes('owner.kyc.listing_restriction'));
    });

    it('rejects concurrent KYC review updates via CAS conflict', async () => {
      const profileDoc: Record<string, unknown> = {
        _id: new Types.ObjectId(ownerProfileId),
        userId: new Types.ObjectId(ownerUserId),
        businessName: 'Sunrise Stays',
        verificationStatus: 'verified',
        contact: { phone: '9999999999', email: 'a@b.com', city: 'Bengaluru' },
        documentRefs: [],
      };
      stubMethod(OwnerProfileModel, 'findById', (async () => profileDoc) as never);
      stubMethod(OwnerProfileModel, 'findOneAndUpdate', (async () => null) as never);

      await assert.rejects(
        () =>
          OwnerProfileService.reviewOwnerKyc(
            ownerProfileId,
            'rejected',
            'Concurrent update',
            createSuperAdminContext()
          ),
        (err: unknown) => err instanceof OwnerKycConflictError
      );
    });

    it('enforces DB-side $lookup in MarketplaceService.searchProperties with accurate pagination', async () => {
      let capturedPipeline: Array<Record<string, unknown>> = [];
      stubMethod(PropertyModel, 'aggregate', (async (pipeline: Array<Record<string, unknown>>) => {
        capturedPipeline = pipeline;
        return [{ metadata: [{ total: 1 }], data: [createMockProperty({ status: 'active', verificationStatus: 'verified' })] }];
      }) as never);
      stubMethod(BedModel, 'find', (() => ({
        select: () => ({ lean: async () => [] }),
      })) as never);

      const res = await MarketplaceService.searchProperties({ page: 1, limit: 10 });
      assert.equal(res.pagination.total, 1);
      assert.equal(res.properties.length, 1);
      assert.ok(capturedPipeline.some((stage) => '$lookup' in stage));
    });

    it('fails closed with TransactionRequiredError when transactions are unavailable', async () => {
      setRequiredTransactionRunnerForTesting(null);
      const prop = createMockProperty({ verificationStatus: 'submitted', status: 'draft' });
      stubMethod(PropertyModel, 'findOne', (async () => prop) as never);
      stubMethod(OwnerProfileModel, 'findOne', (async () => ({ verificationStatus: 'verified' })) as never);

      await assert.rejects(
        () =>
          VerificationOperationsService.makeVerificationDecision(
            propertyId,
            { decision: 'approve' },
            createSuperAdminContext()
          ),
        (err: unknown) => err instanceof TransactionRequiredError
      );
    });
  });
});
