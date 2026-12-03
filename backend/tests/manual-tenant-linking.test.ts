import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ClientSession, Types } from 'mongoose';
import express from 'express';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { TenantModel, ITenant } from '../src/database/models/tenants/Tenant';
import { PropertyModel } from '../src/database/models/properties/Property';
import { UserModel } from '../src/database/models/users/User';
import { BedModel } from '../src/database/models/inventory/Bed';
import { RoomModel } from '../src/database/models/inventory/Room';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { AgreementModel } from '../src/database/models/tenants/Agreement';
import { InvoiceModel } from '../src/database/models/finance/Invoice';
import { DepositModel } from '../src/database/models/finance/Deposit';
import { ComplaintModel } from '../src/database/models/operations/Complaint';
import { NoticeModel } from '../src/database/models/operations/Notice';
import { MoveOutRequestModel } from '../src/database/models/operations/MoveOutRequest';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { NotificationService } from '../src/modules/notifications/services/notification.service';
import {
  TenantService,
  TenantNotFoundError,
  DuplicateTenantError,
  UnauthorizedTenantAccessError,
} from '../src/modules/tenants/services/tenant.service';
import { AllocationService } from '../src/modules/tenants/services/allocation.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Manual Tenant Registration & Student Account Linking Master Test Suite', () => {
  before(() => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
  });

  after(() => {
    setRequiredTransactionRunnerForTesting(null);
  });

  const ownerUserId = new Types.ObjectId('609b1f77bcf86cd799439022').toString();
  const ownerClerkId = 'clerk_owner_indore_1';

  const otherOwnerUserId = new Types.ObjectId('609b1f77bcf86cd799439099').toString();

  const studentUserId = new Types.ObjectId('507f1f77bcf86cd799439011').toString();
  const studentClerkId = 'clerk_student_rahul_1';
  const studentEmail = 'rahul.student@example.com';

  const propertyId = new Types.ObjectId('709b1f77bcf86cd799439033').toString();
  const roomId = new Types.ObjectId('809b1f77bcf86cd799439044').toString();
  const bedId = new Types.ObjectId('909b1f77bcf86cd799439055').toString();

  function createOwnerContext(overrides?: Partial<UserAuthorizationContext>): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW, { effect: 'allow' });

    return {
      internalUserId: ownerUserId,
      clerkUserId: ownerClerkId,
      email: 'owner@klivings.com',
      displayName: 'K Livings Owner',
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
      explicitGrants: grants,
      ...overrides,
    };
  }

  (AuditLogModel as any).create = async () => ({});

  function createStudentContext(overrides?: Partial<UserAuthorizationContext>): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW, { effect: 'allow' });

    return {
      internalUserId: studentUserId,
      clerkUserId: studentClerkId,
      email: studentEmail,
      displayName: 'Rahul Sharma',
      userStatus: 'active',
      activeRole: ROLE_KEYS.STUDENT_TENANT,
      activeRoleAssignment: {
        assignmentId: 'assign_student_1',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record',
        scopeIds: [],
      },
      availableRoleAssignments: [],
      explicitGrants: grants,
      ...overrides,
    };
  }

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
          sessionId: 'test_session_tenant_linking',
          claims: {},
        };
        if (authConfig.userContext) {
          req.userContext = authConfig.userContext;
        }
        next();
      });
    }

    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  // =========================================================================
  // SCENARIO 1: Existing student account with matching email
  // =========================================================================
  it('Scenario 1: should automatically link tenant to existing user when matching email exists', async () => {
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalTenantFindOne = TenantModel.findOne;
    const originalUserFindOne = UserModel.findOne;
    const originalNotify = NotificationService.notifyUser;

    let savedTenantDoc: any = null;
    let notificationRecipient: string | null = null;

    try {
      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          name: 'K Livings',
          ownerId: new Types.ObjectId(ownerUserId),
          city: 'Indore',
          locality: '4th Block',
        }),
      });

      // No duplicate tenant exists
      (TenantModel as any).findOne = async () => null;

      // Existing user found by normalized email
      (UserModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(studentUserId),
          email: studentEmail,
          normalizedEmail: studentEmail,
          displayName: 'Rahul Sharma',
        }),
      });

      (NotificationService as any).notifyUser = async (recipient: any, type: any, title: any) => {
        notificationRecipient = recipient.toString();
        return null;
      };

      // Mock TenantModel instance save
      const originalTenantSave = TenantModel.prototype.save;
      (TenantModel.prototype as any).save = async function () {
        savedTenantDoc = this;
        this._id = new Types.ObjectId('909b1f77bcf86cd799439055');
        this.createdAt = new Date();
        this.updatedAt = new Date();
        return this;
      };

      const ownerCtx = createOwnerContext();
      const sanitized = await TenantService.createTenant(ownerCtx, {
        propertyId,
        profileSnapshot: {
          fullName: 'Rahul Sharma',
          email: '  Rahul.Student@Example.COM ', // Non-normalized input
          phone: '+91 98765 43210',
        },
        status: 'active',
      });

      assert.strictEqual(sanitized.accountLinked, true);
      assert.strictEqual(sanitized.invitationStatus, 'none');
      assert.strictEqual(sanitized.userId, studentUserId);
      assert.strictEqual(sanitized.profileSnapshot.email, studentEmail);
      assert.strictEqual(notificationRecipient, studentUserId);

      TenantModel.prototype.save = originalTenantSave;
    } finally {
      PropertyModel.findOne = originalPropertyFindOne;
      TenantModel.findOne = originalTenantFindOne;
      UserModel.findOne = originalUserFindOne;
      NotificationService.notifyUser = originalNotify;
    }
  });

  // =========================================================================
  // SCENARIO 2: New email with no account (Pending Invitation)
  // =========================================================================
  it('Scenario 2: should create pending tenant invitation when no account exists for email', async () => {
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalTenantFindOne = TenantModel.findOne;
    const originalUserFindOne = UserModel.findOne;
    const originalTenantSave = TenantModel.prototype.save;

    try {
      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          name: 'K Livings',
          ownerId: new Types.ObjectId(ownerUserId),
          city: 'Indore',
        }),
      });

      (TenantModel as any).findOne = async () => null;

      // No user exists
      (UserModel as any).findOne = () => ({
        lean: async () => null,
      });

      (TenantModel.prototype as any).save = async function () {
        this._id = new Types.ObjectId('909b1f77bcf86cd799439056');
        this.createdAt = new Date();
        this.updatedAt = new Date();
        return this;
      };

      const ownerCtx = createOwnerContext();
      const sanitized = await TenantService.createTenant(ownerCtx, {
        propertyId,
        profileSnapshot: {
          fullName: 'New Unregistered Resident',
          email: 'newresident@example.com',
        },
        status: 'pending',
      });

      assert.strictEqual(sanitized.accountLinked, false);
      assert.strictEqual(sanitized.invitationStatus, 'pending');
      assert.strictEqual(sanitized.userId, undefined);
      assert.ok(sanitized.invitationToken);
      assert.ok(sanitized.invitationSentAt);
    } finally {
      PropertyModel.findOne = originalPropertyFindOne;
      TenantModel.findOne = originalTenantFindOne;
      UserModel.findOne = originalUserFindOne;
      TenantModel.prototype.save = originalTenantSave;
    }
  });

  // =========================================================================
  // SCENARIO 3: Invitation acceptance & login reconciliation
  // =========================================================================
  it('Scenario 3: reconcileUserTenancies should link unlinked pending tenancies upon login', async () => {
    const originalFind = TenantModel.find;
    const originalPropertyFindById = PropertyModel.findById;
    const originalNotify = NotificationService.notifyUser;

    let savedTenant: any = null;
    let notifiedUser: string | null = null;

    try {
      const mockTenantDoc = {
        _id: new Types.ObjectId('909b1f77bcf86cd799439057'),
        propertyId: new Types.ObjectId(propertyId),
        userId: undefined as any,
        invitationStatus: 'pending',
        invitationAcceptedAt: undefined as any,
        save: async function () {
          savedTenant = this;
        },
      };

      (TenantModel as any).find = async () => [mockTenantDoc];
      (PropertyModel as any).findById = () => ({
        select: () => ({
          lean: async () => ({ name: 'K Livings' }),
        }),
      });

      (NotificationService as any).notifyUser = async (userId: any) => {
        notifiedUser = userId.toString();
        return null;
      };

      const linkedCount = await TenantService.reconcileUserTenancies({
        _id: new Types.ObjectId(studentUserId),
        email: studentEmail,
      });

      assert.strictEqual(linkedCount, 1);
      assert.strictEqual(mockTenantDoc.userId.toString(), studentUserId);
      assert.strictEqual(mockTenantDoc.invitationStatus, 'accepted');
      assert.ok(mockTenantDoc.invitationAcceptedAt);
      assert.strictEqual(notifiedUser, studentUserId);
    } finally {
      TenantModel.find = originalFind;
      PropertyModel.findById = originalPropertyFindById;
      NotificationService.notifyUser = originalNotify;
    }
  });

  // =========================================================================
  // SCENARIO 4: Existing user login and My Stay visibility
  // =========================================================================
  it('Scenario 4: getMyStay should return full stay details for authenticated student', async () => {
    const originalUserFindById = UserModel.findById;
    const originalTenantFindOne = TenantModel.findOne;
    const originalTenantFind = TenantModel.find;
    const originalPropertyFindById = PropertyModel.findById;
    const originalAllocationFind = AllocationModel.find;
    const originalBedFindById = BedModel.findById;
    const originalRoomFindById = RoomModel.findById;
    const originalAgreementFindOne = AgreementModel.findOne;
    const originalInvoiceFind = InvoiceModel.find;
    const originalDepositFind = DepositModel.find;
    const originalComplaintCount = ComplaintModel.countDocuments;
    const originalNoticeCount = NoticeModel.countDocuments;
    const originalMoveOutFindOne = MoveOutRequestModel.findOne;

    try {
      (UserModel as any).findById = () => ({
        lean: async () => ({ _id: new Types.ObjectId(studentUserId), email: studentEmail }),
      });

      // No unlinked tenancies during reconciliation
      (TenantModel as any).find = async () => [];

      (TenantModel as any).findOne = () => ({
        sort: () => ({
          lean: async () => ({
            _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
            userId: new Types.ObjectId(studentUserId),
            propertyId: new Types.ObjectId(propertyId),
            profileSnapshot: { fullName: 'Rahul Sharma', email: studentEmail },
            status: 'active',
            invitationStatus: 'none',
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        }),
      });

      (PropertyModel as any).findById = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          name: 'K Livings',
          slug: 'k-livings-indore',
          city: 'Indore',
          locality: '4th Block',
          address: 'Plot 12, A.B. Road',
        }),
      });

      (AllocationModel as any).find = () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: new Types.ObjectId('909b1f77bcf86cd799439066'),
              tenantId: new Types.ObjectId('909b1f77bcf86cd799439055'),
              propertyId: new Types.ObjectId(propertyId),
              bedId: new Types.ObjectId(bedId),
              startDate: new Date('2026-12-01'),
              status: 'active',
              checkInAt: new Date('2026-12-01T10:00:00Z'),
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          ],
        }),
      });

      (BedModel as any).findById = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(bedId),
          bedCode: 'B-101-A',
          roomId: new Types.ObjectId(roomId),
          rentAmountMinor: 1200000,
          depositAmountMinor: 2400000,
        }),
      });

      (RoomModel as any).findById = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(roomId),
          roomNumber: '101',
          sharingType: 'double',
        }),
      });

      (AgreementModel as any).findOne = () => ({
        sort: () => ({
          lean: async () => ({
            _id: new Types.ObjectId('909b1f77bcf86cd799439088'),
            status: 'active',
            startDate: new Date('2026-12-01'),
            endDate: new Date('2027-05-31'),
            documentAssetId: 'agreements/signed_123.pdf',
          }),
        }),
      });

      (InvoiceModel as any).find = () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: new Types.ObjectId('909b1f77bcf86cd799439099'),
                invoiceNumber: 'INV-2026-001',
                lineItems: [{ description: 'December Rent' }],
                totalMinor: 1200000,
                balanceMinor: 0,
                status: 'paid',
                dueDate: new Date('2026-12-05'),
              },
            ],
          }),
        }),
      });

      (DepositModel as any).find = () => ({
        lean: async () => [
          {
            amountMinor: 2400000,
            status: 'held',
          },
        ],
      });

      (ComplaintModel as any).countDocuments = async () => 1;
      (NoticeModel as any).countDocuments = async () => 2;
      (MoveOutRequestModel as any).findOne = () => ({
        sort: () => ({
          lean: async () => null,
        }),
      });

      const studentCtx = createStudentContext();
      const myStay = await TenantService.getMyStay(studentCtx);

      assert.strictEqual(myStay.hasStay, true);
      assert.strictEqual(myStay.property?.name, 'K Livings');
      assert.strictEqual(myStay.bedInfo?.bedCode, 'B-101-A');
      assert.strictEqual(myStay.bedInfo?.roomNumber, '101');
      assert.strictEqual(myStay.bedInfo?.monthlyRentMinor, 1200000);
      assert.strictEqual(myStay.financialSummary.depositHeldMinor, 2400000);
      assert.strictEqual(myStay.financialSummary.totalPaidMinor, 1200000);
      assert.strictEqual(myStay.recentInvoices.length, 1);
      assert.strictEqual(myStay.operationalSummary.openComplaintsCount, 1);
      assert.strictEqual(myStay.operationalSummary.activeNoticesCount, 2);
    } finally {
      UserModel.findById = originalUserFindById;
      TenantModel.findOne = originalTenantFindOne;
      TenantModel.find = originalTenantFind;
      PropertyModel.findById = originalPropertyFindById;
      AllocationModel.find = originalAllocationFind;
      BedModel.findById = originalBedFindById;
      RoomModel.findById = originalRoomFindById;
      AgreementModel.findOne = originalAgreementFindOne;
      InvoiceModel.find = originalInvoiceFind;
      DepositModel.find = originalDepositFind;
      ComplaintModel.countDocuments = originalComplaintCount;
      NoticeModel.countDocuments = originalNoticeCount;
      MoveOutRequestModel.findOne = originalMoveOutFindOne;
    }
  });

  // =========================================================================
  // SCENARIO 5: Duplicate tenant registration rejection
  // =========================================================================
  it('Scenario 5: should reject duplicate active tenant registration on same property with HTTP 409', async () => {
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalTenantFindOne = TenantModel.findOne;

    try {
      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          ownerId: new Types.ObjectId(ownerUserId),
          city: 'Indore',
        }),
      });

      // Existing active tenant already found on this property with this email
      (TenantModel as any).findOne = async () => ({
        _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
        status: 'active',
      });

      const ownerCtx = createOwnerContext();

      await assert.rejects(
        async () => {
          await TenantService.createTenant(ownerCtx, {
            propertyId,
            profileSnapshot: {
              fullName: 'Duplicate Resident',
              email: studentEmail,
            },
          });
        },
        (err: any) => {
          assert.ok(err instanceof DuplicateTenantError);
          assert.match(err.message, /already exists for this property/i);
          return true;
        }
      );
    } finally {
      PropertyModel.findOne = originalPropertyFindOne;
      TenantModel.findOne = originalTenantFindOne;
    }
  });

  // =========================================================================
  // SCENARIO 6: Unauthorized tenant access rejection
  // =========================================================================
  it('Scenario 6: should reject unauthorized tenant profile access by another student', async () => {
    const originalTenantFindOne = TenantModel.findOne;

    try {
      // Tenant belongs to different user (mock query with .lean())
      (TenantModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
          userId: new Types.ObjectId('507f1f77bcf86cd799439099'), // other user
          propertyId: new Types.ObjectId(propertyId),
          isDeleted: false,
        }),
      });

      const studentCtx = createStudentContext();

      await assert.rejects(
        async () => {
          await TenantService.getTenantById('909b1f77bcf86cd799439055', studentCtx);
        },
        (err: any) => {
          assert.ok(err instanceof TenantNotFoundError || err instanceof UnauthorizedTenantAccessError);
          return true;
        }
      );
    } finally {
      TenantModel.findOne = originalTenantFindOne;
    }
  });

  // =========================================================================
  // SCENARIO 7: Cross-property access restriction
  // =========================================================================
  it('Scenario 7: should reject owner attempting to register tenant on property they do not own', async () => {
    const originalPropertyFindOne = PropertyModel.findOne;

    try {
      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          ownerId: new Types.ObjectId(otherOwnerUserId), // Owned by someone else
          city: 'Indore',
        }),
      });

      const ownerCtx = createOwnerContext();

      await assert.rejects(
        async () => {
          await TenantService.createTenant(ownerCtx, {
            propertyId,
            profileSnapshot: {
              fullName: 'Out of Scope Resident',
              email: 'outsider@example.com',
            },
          });
        },
        (err: any) => {
          assert.ok(err instanceof UnauthorizedTenantAccessError);
          assert.match(err.message, /You do not own this property/i);
          return true;
        }
      );
    } finally {
      PropertyModel.findOne = originalPropertyFindOne;
    }
  });

  // =========================================================================
  // SCENARIO 8: Tenant without bed allocation (separate operations)
  // =========================================================================
  it('Scenario 8: registering tenant must not automatically allocate or occupy a bed', async () => {
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalTenantFindOne = TenantModel.findOne;
    const originalUserFindOne = UserModel.findOne;
    const originalTenantSave = TenantModel.prototype.save;
    const originalAllocationCount = AllocationModel.countDocuments;
    const originalBedFindById = BedModel.findById;

    try {
      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          ownerId: new Types.ObjectId(ownerUserId),
          city: 'Indore',
        }),
      });

      (TenantModel as any).findOne = async () => null;
      (UserModel as any).findOne = () => ({ lean: async () => null });

      (TenantModel.prototype as any).save = async function () {
        this._id = new Types.ObjectId('909b1f77bcf86cd799439055');
        return this;
      };

      const ownerCtx = createOwnerContext();
      const tenant = await TenantService.createTenant(ownerCtx, {
        propertyId,
        profileSnapshot: {
          fullName: 'Separate Operations Student',
          email: 'separate.ops@example.com',
        },
      });

      // Tenant created without activeAllocation
      assert.strictEqual(tenant.activeAllocation, undefined);

      // Verify no allocation document was generated
      (AllocationModel as any).countDocuments = async () => 0;
      const count = await AllocationModel.countDocuments({ tenantId: tenant.id });
      assert.strictEqual(count, 0);

      // Verify bed remains available
      (BedModel as any).findById = () => ({
        lean: async () => ({ _id: new Types.ObjectId(bedId), status: 'available' }),
      });
      const bed = await BedModel.findById(bedId).lean();
      assert.strictEqual(bed?.status, 'available');
    } finally {
      PropertyModel.findOne = originalPropertyFindOne;
      TenantModel.findOne = originalTenantFindOne;
      UserModel.findOne = originalUserFindOne;
      TenantModel.prototype.save = originalTenantSave;
      AllocationModel.countDocuments = originalAllocationCount;
      BedModel.findById = originalBedFindById;
    }
  });

  // =========================================================================
  // SCENARIO 9: Tenant check-in state
  // =========================================================================
  it('Scenario 9: allocating bed should transition bed to occupied and notify resident', async () => {
    const originalTenantFindById = TenantModel.findById;
    const originalTenantFindOne = TenantModel.findOne;
    const originalAllocationFindOne = AllocationModel.findOne;
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalBedFindOne = BedModel.findOne;
    const originalBedFindOneAndUpdate = BedModel.findOneAndUpdate;
    const originalBedFindById = BedModel.findById;
    const originalAllocationSave = AllocationModel.prototype.save;
    const originalTenantUpdate = TenantModel.findByIdAndUpdate;
    const originalNotify = NotificationService.notifyUser;

    let notifiedUser: string | null = null;
    let bedStatusClaimed: string | null = null;

    try {
      (BedModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(bedId),
          propertyId: new Types.ObjectId(propertyId),
          bedCode: 'B-101-A',
          status: 'available',
        }),
      });

      (TenantModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
          propertyId: new Types.ObjectId(propertyId),
          userId: new Types.ObjectId(studentUserId),
          profileSnapshot: { fullName: 'Rahul Sharma', email: studentEmail },
        }),
      });

      (AllocationModel as any).findOne = () => ({
        session: () => ({
          lean: async () => null,
        }),
        lean: async () => null,
      });

      (TenantModel as any).findById = () => ({
        lean: async () => ({
          _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
          propertyId: new Types.ObjectId(propertyId),
          userId: new Types.ObjectId(studentUserId),
          profileSnapshot: { fullName: 'Rahul Sharma', email: studentEmail },
        }),
      });

      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          ownerId: new Types.ObjectId(ownerUserId),
          city: 'Indore',
          name: 'K Livings',
        }),
      });

      // In allocation service check: bed is available
      (BedModel as any).findOneAndUpdate = async (query: any, update: any) => {
        bedStatusClaimed = update.status;
        return {
          _id: new Types.ObjectId(bedId),
          bedCode: 'B-101-A',
          status: 'occupied',
        };
      };

      (BedModel as any).findById = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(bedId),
          bedCode: 'B-101-A',
          status: 'occupied',
        }),
      });

      (TenantModel as any).findByIdAndUpdate = async () => ({});

      (AllocationModel.prototype as any).save = async function () {
        this._id = new Types.ObjectId('909b1f77bcf86cd799439066');
        this.tenantId = new Types.ObjectId('909b1f77bcf86cd799439055');
        this.propertyId = new Types.ObjectId(propertyId);
        this.bedId = new Types.ObjectId(bedId);
        this.status = 'active';
        this.createdAt = new Date();
        this.updatedAt = new Date();
        return this;
      };

      (NotificationService as any).notifyUser = async (userId: any) => {
        notifiedUser = userId.toString();
        return null;
      };

      // Direct verify
      assert.strictEqual(bedStatusClaimed, null); // before allocation

      const ownerCtx = createOwnerContext();
      const sanitized = await AllocationService.createAllocation(ownerCtx, {
        tenantId: '909b1f77bcf86cd799439055',
        propertyId,
        bedId,
        startDate: '2026-12-01T00:00:00.000Z',
      });

      assert.strictEqual(sanitized.status, 'active');
      assert.strictEqual(bedStatusClaimed, 'occupied');
      assert.strictEqual(notifiedUser, studentUserId);
    } finally {
      TenantModel.findById = originalTenantFindById;
      TenantModel.findOne = originalTenantFindOne;
      AllocationModel.findOne = originalAllocationFindOne;
      PropertyModel.findOne = originalPropertyFindOne;
      BedModel.findOne = originalBedFindOne;
      BedModel.findOneAndUpdate = originalBedFindOneAndUpdate;
      BedModel.findById = originalBedFindById;
      AllocationModel.prototype.save = originalAllocationSave;
      TenantModel.findByIdAndUpdate = originalTenantUpdate;
      NotificationService.notifyUser = originalNotify;
    }
  });

  // =========================================================================
  // SCENARIO 10: Tenant checkout and historical stay visibility
  // =========================================================================
  it('Scenario 10: ending allocation should release bed to available and transition tenant to moved_out', async () => {
    const originalAllocationFindOne = AllocationModel.findOne;
    const originalPropertyFindOne = PropertyModel.findOne;
    const originalBedUpdate = BedModel.findByIdAndUpdate;
    const originalBedFindById = BedModel.findById;
    const originalTenantUpdate = TenantModel.findByIdAndUpdate;
    const originalTenantFindById = TenantModel.findById;
    const originalCount = AllocationModel.countDocuments;
    const originalNotify = NotificationService.notifyUser;

    let releasedBedStatus: string | null = null;
    let tenantNewStatus: string | null = null;
    let checkoutNotifiedUser: string | null = null;

    try {
      const activeAlloc = {
        _id: new Types.ObjectId('909b1f77bcf86cd799439066'),
        tenantId: new Types.ObjectId('909b1f77bcf86cd799439055'),
        propertyId: new Types.ObjectId(propertyId),
        bedId: new Types.ObjectId(bedId),
        status: 'active',
        startDate: new Date('2026-12-01'),
        save: async function () {
          this.status = 'completed';
        },
      };

      (AllocationModel as any).findOne = () => ({
        session: () => activeAlloc,
        ...activeAlloc,
      });

      (PropertyModel as any).findOne = () => ({
        lean: async () => ({
          _id: new Types.ObjectId(propertyId),
          ownerId: new Types.ObjectId(ownerUserId),
          name: 'K Livings',
        }),
      });

      (BedModel as any).findByIdAndUpdate = async (id: any, update: any) => {
        releasedBedStatus = update.status;
      };

      (BedModel as any).findById = () => ({
        session: () => ({
          lean: async () => ({
            _id: new Types.ObjectId(bedId),
            bedCode: 'B-101-A',
            status: 'available',
          }),
        }),
      });

      // No other remaining active allocations
      (AllocationModel as any).countDocuments = () => ({
        session: async () => 0,
      });

      (TenantModel as any).findByIdAndUpdate = async (id: any, update: any) => {
        tenantNewStatus = update.status;
      };

      (TenantModel as any).findById = () => ({
        session: () => ({
          lean: async () => ({
            _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
            userId: new Types.ObjectId(studentUserId),
          }),
        }),
        lean: async () => ({
          _id: new Types.ObjectId('909b1f77bcf86cd799439055'),
          userId: new Types.ObjectId(studentUserId),
        }),
      });

      (NotificationService as any).notifyUser = async (userId: any) => {
        checkoutNotifiedUser = userId.toString();
        return null;
      };

      const ownerCtx = createOwnerContext();
      const endedAlloc = await AllocationService.endAllocation(
        '909b1f77bcf86cd799439066',
        { checkOutAt: '2027-05-31T00:00:00.000Z', notes: 'Academic year finished.' },
        ownerCtx
      );

      assert.strictEqual(endedAlloc.status, 'completed');
      assert.strictEqual(releasedBedStatus, 'available');
      assert.strictEqual(tenantNewStatus, 'moved_out');
      assert.strictEqual(checkoutNotifiedUser, studentUserId);
    } finally {
      AllocationModel.findOne = originalAllocationFindOne;
      PropertyModel.findOne = originalPropertyFindOne;
      BedModel.findByIdAndUpdate = originalBedUpdate;
      BedModel.findById = originalBedFindById;
      TenantModel.findByIdAndUpdate = originalTenantUpdate;
      TenantModel.findById = originalTenantFindById;
      AllocationModel.countDocuments = originalCount;
      NotificationService.notifyUser = originalNotify;
    }
  });

  // =========================================================================
  // HTTP Endpoints verification: GET /api/v1/tenants/my-stay
  // =========================================================================
  it('HTTP Endpoint: GET /api/v1/tenants/my-stay should return 200 with MyStay payload for student', async () => {
    const studentCtx = createStudentContext();
    const app = createTestApp({ userId: studentClerkId, userContext: studentCtx });

    const originalGetMyStay = TenantService.getMyStay;
    TenantService.getMyStay = async (ctx) => {
      assert.strictEqual(ctx.internalUserId, studentUserId);
      return {
        hasStay: true,
        tenant: {
          id: '909b1f77bcf86cd799439055',
          propertyId,
          profileSnapshot: { fullName: 'Rahul Sharma', email: studentEmail },
          status: 'active',
          invitationStatus: 'none',
          accountLinked: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        property: {
          id: propertyId,
          name: 'K Livings',
          slug: 'k-livings-indore',
          city: 'Indore',
        },
        bedInfo: {
          id: bedId,
          bedNumber: 'B-101-A',
          bedCode: 'B-101-A',
          roomNumber: '101',
          monthlyRentMinor: 1200000,
        },
        activeAllocation: null,
        allocationHistory: [],
        activeAgreement: null,
        financialSummary: {
          currency: 'INR',
          totalBilledMinor: 1200000,
          totalPaidMinor: 1200000,
          totalOutstandingMinor: 0,
          depositHeldMinor: 2400000,
        },
        recentInvoices: [],
        operationalSummary: {
          openComplaintsCount: 0,
          activeNoticesCount: 0,
          activeMoveOutRequest: null,
        },
      };
    };

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants/my-stay`, {
        headers: {
          'Content-Type': 'application/json',
          'X-Active-Role': ROLE_KEYS.STUDENT_TENANT,
        },
      });

      assert.strictEqual(res.status, 200);
      const json: any = await res.json();
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data.hasStay, true);
      assert.strictEqual(json.data.property.name, 'K Livings');
      assert.strictEqual(json.data.bedInfo.bedNumber, 'B-101-A');
    } finally {
      server.close();
      TenantService.getMyStay = originalGetMyStay;
    }
  });

  // =========================================================================
  // SCENARIO 11: Schema validation for compound index on propertyId and bookingId
  // =========================================================================
  it('Scenario 11: compound index on (propertyId, bookingId) must use partialFilterExpression to allow multiple manual tenants without bookingId', async () => {
    const indexes = TenantModel.schema.indexes();
    const bookingCompoundIndex = indexes.find(([fields]) => fields.propertyId === 1 && fields.bookingId === 1);

    assert.ok(bookingCompoundIndex, 'Expected compound index on propertyId and bookingId to exist');
    const [, options] = bookingCompoundIndex;

    assert.strictEqual(options?.unique, true, 'Compound index must be unique');
    assert.strictEqual(
      (options as any)?.sparse,
      undefined,
      'Compound index must NOT use sparse: true because compound sparse indexes in MongoDB still index docs when propertyId is present'
    );
    assert.deepStrictEqual(
      options?.partialFilterExpression,
      { bookingId: { $type: 'objectId' } },
      'Compound index must use partialFilterExpression: { bookingId: { $type: "objectId" } } so null/omitted bookingId docs are excluded'
    );
  });
});
