import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Types, ClientSession } from 'mongoose';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { PropertyModel } from '../src/database/models/properties/Property';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { PropertyService, InvalidPropertyWorkflowStateError, PropertyNotFoundError } from '../src/modules/properties/services/property.service';
import { VerificationOperationsService, UnauthorizedReviewerError } from '../src/modules/operations/services/operations.service';
import { OwnerProfileService, OwnerProfileAlreadyExistsError, UnauthorizedOwnerRoleError } from '../src/modules/owners/services/owner-profile.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { Types } from 'mongoose';

describe('Stage 1 Part 1.3: Owner Onboarding, Property Management & Verification Lifecycle', () => {
  beforeEach(() => {
    setRequiredTransactionRunnerForTesting(async (op) => op({} as ClientSession));
  });

  afterEach(() => {
    setRequiredTransactionRunnerForTesting(null);
  });
  const ownerUserId = '507f1f77bcf86cd799439011';
  const otherOwnerUserId = '609b1f77bcf86cd799439022';
  const pmUserId = '709b1f77bcf86cd799439033';
  const superAdminUserId = '809b1f77bcf86cd799439044';
  const propertyId = '507f1f77bcf86cd799439099';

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
      availableRoleAssignments: [
        {
          assignmentId: 'assign_owner_1',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: [],
        },
      ],
      explicitGrants: new Map(),
    };
  }

  function createPmContext(cities = ['Bengaluru']): UserAuthorizationContext {
    const grants = new Map();
    grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT, { effect: 'allow' });

    return {
      internalUserId: pmUserId,
      clerkUserId: 'clerk_pm_1',
      email: 'pm@avhostel.com',
      displayName: 'Platform Manager',
      userStatus: 'active',
      activeRole: ROLE_KEYS.PLATFORM_MANAGER,
      activeRoleAssignment: {
        assignmentId: 'assign_pm_1',
        roleKey: ROLE_KEYS.PLATFORM_MANAGER,
        roleName: 'Platform Manager',
        scopeType: 'assigned_city',
        scopeIds: cities,
      },
      availableRoleAssignments: [
        {
          assignmentId: 'assign_pm_1',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager',
          scopeType: 'assigned_city',
          scopeIds: cities,
        },
      ],
      explicitGrants: grants,
    };
  }

  describe('1. Owner Onboarding & Profile Verification', () => {
    it('should reject profile initialization if user lacks active hostel_owner role', async () => {
      const studentContext: UserAuthorizationContext = {
        ...createOwnerContext(),
        activeRole: ROLE_KEYS.STUDENT_TENANT,
        activeRoleAssignment: {
          assignmentId: 'assign_std_1',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student',
          scopeType: 'own_record',
          scopeIds: [],
        },
      };

      const originalFindOne = OwnerProfileModel.findOne;
      (OwnerProfileModel as any).findOne = async () => null;

      try {
        await assert.rejects(
          async () => {
            await OwnerProfileService.initializeProfile(
              ownerUserId,
              { businessName: 'Valid Hostel LLC' },
              studentContext
            );
          },
          (err: any) => err instanceof UnauthorizedOwnerRoleError
        );
      } finally {
        (OwnerProfileModel as any).findOne = originalFindOne;
      }
    });

    it('should reject duplicate profile initialization for the same owner user ID', async () => {
      const originalFindOne = OwnerProfileModel.findOne;
      const { RoleModel } = await import('../src/database/models/access-control');
      const originalRoleFindOne = RoleModel.findOne;
      (RoleModel as any).findOne = async () => null;
      (OwnerProfileModel as any).findOne = async () => ({ _id: 'existing_profile_id' });

      try {
        await assert.rejects(
          async () => {
            await OwnerProfileService.initializeProfile(
              ownerUserId,
              { businessName: 'Duplicate LLC' },
              createOwnerContext()
            );
          },
          (err: any) => err instanceof OwnerProfileAlreadyExistsError
        );
      } finally {
        (OwnerProfileModel as any).findOne = originalFindOne;
        (RoleModel as any).findOne = originalRoleFindOne;
      }
    });
  });

  describe('2. Property Verification Lifecycle & Resubmission', () => {
    it('should allow owner to submit unverified property and record verification history', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'Greenfield Hostel',
        city: 'Bengaluru',
        verificationStatus: 'unverified',
        verificationHistory: [],
        save: async () => {},
      };

      const originalFindOne = PropertyModel.findOne;
      const originalOwnerFindOne = OwnerProfileModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;
      (OwnerProfileModel as any).findOne = async () => ({ verificationStatus: 'verified' });

      try {
        const result = await PropertyService.submitPropertyForVerification(propertyId, createOwnerContext());
        assert.strictEqual(result.verificationStatus, 'submitted');
        assert.strictEqual(mockProperty.verificationStatus, 'submitted');
        assert.strictEqual(mockProperty.verificationHistory.length, 1);
        assert.strictEqual(mockProperty.verificationHistory[0].decision, 'submit');
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
        (OwnerProfileModel as any).findOne = originalOwnerFindOne;
      }
    });

    it('should allow owner to resubmit property after changes_requested or rejected with audit trail', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'Greenfield Hostel',
        city: 'Bengaluru',
        verificationStatus: 'changes_requested',
        verificationHistory: [
          {
            status: 'changes_requested',
            decision: 'request_changes',
            reason: 'Please upload fire safety certificate',
            actorId: new Types.ObjectId(pmUserId),
            occurredAt: new Date(),
          },
        ],
        save: async () => {},
      };

      const originalFindOne = PropertyModel.findOne;
      const originalOwnerFindOne = OwnerProfileModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;
      (OwnerProfileModel as any).findOne = async () => ({ verificationStatus: 'verified' });

      try {
        const result = await PropertyService.submitPropertyForVerification(propertyId, createOwnerContext());
        assert.strictEqual(result.verificationStatus, 'submitted');
        assert.strictEqual(mockProperty.verificationHistory.length, 2);
        assert.strictEqual(mockProperty.verificationHistory[1].decision, 'submit');
        assert.strictEqual(mockProperty.verificationHistory[1].reason, 'Resubmission after corrections');
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
        (OwnerProfileModel as any).findOne = originalOwnerFindOne;
      }
    });

    it('should prevent owner from submitting another owner property (anti-probing 404)', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(otherOwnerUserId),
        name: 'Other Owner Hostel',
        city: 'Bengaluru',
        verificationStatus: 'unverified',
      };

      const originalFindOne = PropertyModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;

      try {
        await assert.rejects(
          async () => {
            await PropertyService.submitPropertyForVerification(propertyId, createOwnerContext(ownerUserId));
          },
          (err: any) => err instanceof PropertyNotFoundError
        );
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
      }
    });
  });

  describe('3. Platform Manager City Scope & Decision Enforcement', () => {
    it('should allow Platform Manager to review and approve submitted property in assigned city', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'Bengaluru Central Hostel',
        city: 'Bengaluru',
        verificationStatus: 'submitted',
        verificationHistory: [],
        media: [],
        save: async () => {},
      };

      const originalFindOne = PropertyModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;
      const originalOwnerFindOne = OwnerProfileModel.findOne;
      const originalOwnerFindOneAndUpdate = OwnerProfileModel.findOneAndUpdate;
      (OwnerProfileModel as any).findOne = async () => ({
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(ownerUserId),
        businessName: 'Greenfield Stays',
        verificationStatus: 'verified',
        contact: { phone: '9999999999', email: 'owner@avhostel.com', city: 'Bengaluru' },
        documentRefs: [],
      });
      (OwnerProfileModel as any).findOneAndUpdate = async () => ({
        verificationStatus: 'verified',
      });
      const { AuditLogModel } = await import('../src/database/models/audit/AuditLog');
      const originalAuditCreate = AuditLogModel.create;
      (AuditLogModel as any).create = async () => ({});

      try {
        const result = await VerificationOperationsService.makeVerificationDecision(
          propertyId,
          { decision: 'approve', reason: 'Meets all municipal fire and safety criteria' },
          createPmContext(['Bengaluru'])
        );

        assert.strictEqual(mockProperty.verificationStatus, 'verified');
        assert.strictEqual(mockProperty.verificationDecision.decision, 'approve');
        assert.strictEqual(mockProperty.verificationHistory.length, 1);
        assert.strictEqual(mockProperty.verificationHistory[0].decision, 'approve');
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
        (OwnerProfileModel as any).findOne = originalOwnerFindOne;
        (OwnerProfileModel as any).findOneAndUpdate = originalOwnerFindOneAndUpdate;
        (AuditLogModel as any).create = originalAuditCreate;
      }
    });

    it('should reject Platform Manager decision on property located outside assigned city (anti-probing 404)', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'Mumbai Marine PG',
        city: 'Mumbai',
        verificationStatus: 'submitted',
        save: async () => {},
      };

      const originalFindOne = PropertyModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;

      try {
        await assert.rejects(
          async () => {
            await VerificationOperationsService.makeVerificationDecision(
              propertyId,
              { decision: 'approve' },
              createPmContext(['Bengaluru']) // Scoped only to Bengaluru
            );
          },
          (err: any) => err.name === 'PropertyNotFoundError'
        );
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
      }
    });

    it('should reject decision if property is not in submitted or under_review state', async () => {
      const mockProperty: any = {
        _id: new Types.ObjectId(propertyId),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'Bengaluru PG',
        city: 'Bengaluru',
        verificationStatus: 'verified', // already verified
        save: async () => {},
      };

      const originalFindOne = PropertyModel.findOne;
      (PropertyModel as any).findOne = async () => mockProperty;

      try {
        await assert.rejects(
          async () => {
            await VerificationOperationsService.makeVerificationDecision(
              propertyId,
              { decision: 'reject', reason: 'Cannot re-reject' },
              createPmContext(['Bengaluru'])
            );
          },
          (err: any) => err.name === 'InvalidPropertyWorkflowStateError'
        );
      } finally {
        (PropertyModel as any).findOne = originalFindOne;
      }
    });
  });
});
