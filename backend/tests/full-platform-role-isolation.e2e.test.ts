import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  DelegationInvitationModel,
} from '../src/database/models/access-control';
import { UserModel } from '../src/database/models/users/User';
import { CityModel } from '../src/database/models/cities/City';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BuildingModel } from '../src/database/models/inventory/Building';
import { FloorModel } from '../src/database/models/inventory/Floor';
import { RoomModel } from '../src/database/models/inventory/Room';
import { BedModel } from '../src/database/models/inventory/Bed';
import { BookingModel } from '../src/database/models/bookings/Booking';
import { BookingEventModel } from '../src/database/models/bookings/BookingEvent';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { ComplaintModel } from '../src/database/models/operations/Complaint';
import { ComplaintEventModel } from '../src/database/models/operations/ComplaintEvent';
import { NotificationModel } from '../src/database/models/notifications/Notification';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ClerkInvitationService } from '../src/modules/delegation/services/clerk-invitation.service';
import { DelegationService } from '../src/modules/delegation/services/delegation.service';
import { UserService } from '../src/modules/users/services/user.service';
import { OwnerProfileService } from '../src/modules/owners/services/owner-profile.service';
import { setOwnerAssetVerifierForTesting } from '../src/modules/owners/validation/owner-kyc.validator';
import { PropertyService } from '../src/modules/properties/services/property.service';
import { InventoryService } from '../src/modules/properties/services/inventory.service';
import { VerificationOperationsService } from '../src/modules/operations/services/operations.service';
import { BookingService } from '../src/modules/bookings/services/booking.service';
import { TenantService } from '../src/modules/tenants/services/tenant.service';
import { AllocationService } from '../src/modules/tenants/services/allocation.service';
import {
  ComplaintService,
  UnauthorizedComplaintActionError,
} from '../src/modules/operations/services/complaint.service';
import { NotificationService } from '../src/modules/notifications/services/notification.service';
import { AdminDashboardService } from '../src/modules/admin/services/admin-dashboard.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Functionality 07: Full-Platform End-to-End Journey & Role Isolation Suite', () => {
  const runTag = new Types.ObjectId().toString().slice(-8);
  const saId = new Types.ObjectId();
  const pmId = new Types.ObjectId();
  const createdUserIds: Types.ObjectId[] = [saId, pmId];
  const createdPropIds: Types.ObjectId[] = [];
  const createdInvIds: Types.ObjectId[] = [];
  const createdComplaintIds: Types.ObjectId[] = [];

  let origCreateInv: typeof ClerkInvitationService.createInvitation;
  let origRevokeInv: typeof ClerkInvitationService.revokeInvitation;

  const saAssignmentSummary = {
    assignmentId: new Types.ObjectId().toString(),
    roleKey: ROLE_KEYS.SUPER_ADMIN,
    roleName: 'AV Platform Super Admin',
    scopeType: 'platform_all' as const,
    scopeIds: [],
  };

  const saCtx: UserAuthorizationContext = {
    clerkUserId: `clerk_sa_f7_${runTag}`,
    internalUserId: saId.toString(),
    email: `sa.f7.${runTag}@example.com`,
    displayName: 'F7 Super Admin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: saAssignmentSummary,
    availableRoleAssignments: [saAssignmentSummary],
    explicitGrants: new Map(),
  };

  const pmAssignmentSummary = {
    assignmentId: new Types.ObjectId().toString(),
    roleKey: ROLE_KEYS.PLATFORM_MANAGER,
    roleName: 'Platform Manager / Sub-Super Admin',
    scopeType: 'assigned_city' as const,
    scopeIds: ['Bengaluru'],
  };

  const pmCtx: UserAuthorizationContext = {
    clerkUserId: `clerk_pm_f7_${runTag}`,
    internalUserId: pmId.toString(),
    email: `pm.f7.${runTag}@example.com`,
    displayName: 'F7 Platform Manager',
    userStatus: 'active',
    activeRole: ROLE_KEYS.PLATFORM_MANAGER,
    activeRoleAssignment: pmAssignmentSummary,
    availableRoleAssignments: [pmAssignmentSummary],
    explicitGrants: new Map([
      [
        SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
        {
          permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
          effect: 'allow',
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
      ],
      [
        SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
        {
          permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
          effect: 'allow',
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
      ],
      [
        SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW,
        {
          permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW,
          effect: 'allow',
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
      ],
      [
        SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
        {
          permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
          effect: 'allow',
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
      ],
      [
        SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
        {
          permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
          effect: 'allow',
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
      ],
    ]),
  };

  async function buildLiveContext(userId: Types.ObjectId): Promise<UserAuthorizationContext> {
    const user = await UserModel.findById(userId).lean();
    const assignment = await UserRoleAssignmentModel.findOne({
      userId,
      isActive: true,
    })
      .populate('roleId')
      .lean();
    const roleKey = (assignment?.roleId as any)?.key || ROLE_KEYS.STUDENT_TENANT;
    const roleName = (assignment?.roleId as any)?.name || roleKey;
    const grants = assignment
      ? await PermissionGrantModel.find({
          userRoleAssignmentId: assignment._id,
          status: 'active',
        }).lean()
      : [];
    const explicitGrants = new Map<string, any>();
    for (const g of grants) {
      explicitGrants.set(g.permissionKey, {
        permissionKey: g.permissionKey,
        effect: g.effect,
        scopeType: g.scopeType,
        scopeIds: g.scopeIds || [],
      });
    }
    const activeRoleAssignment = {
      assignmentId: assignment?._id?.toString() || '',
      roleKey,
      roleName,
      scopeType: assignment?.scopeType || 'own_record',
      scopeIds: assignment?.scopeIds || [],
    };
    return {
      clerkUserId: user!.clerkUserId,
      internalUserId: user!._id.toString(),
      email: user!.email,
      displayName: user!.displayName,
      userStatus: user!.status,
      activeRole: roleKey,
      activeRoleAssignment,
      availableRoleAssignments: [activeRoleAssignment],
      explicitGrants,
    };
  }

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    setOwnerAssetVerifierForTesting(async (_assetId, ownerId) => ({
      exists: true,
      deleted: false,
      ownerUserId: ownerId,
    }));
    await connectDatabase();

    origCreateInv = ClerkInvitationService.createInvitation;
    origRevokeInv = ClerkInvitationService.revokeInvitation;
    (ClerkInvitationService as any).createInvitation = async ({ emailAddress }: any) => ({
      id: `cinv_f7_${new Types.ObjectId().toString().slice(-10)}`,
      emailAddress,
      status: 'pending',
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    (ClerkInvitationService as any).revokeInvitation = async () => {};

    for (const key of [
      ROLE_KEYS.SUPER_ADMIN,
      ROLE_KEYS.PLATFORM_MANAGER,
      ROLE_KEYS.HOSTEL_OWNER,
      ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      ROLE_KEYS.STUDENT_TENANT,
    ]) {
      await RoleModel.findOneAndUpdate(
        { key },
        { $setOnInsert: { key, name: key, description: `${key} role`, isSystemRole: true } },
        { upsert: true, returnDocument: 'after' }
      );
    }

    await CityModel.findOneAndUpdate(
      { normalizedName: 'bengaluru' },
      {
        $setOnInsert: {
          name: 'Bengaluru',
          normalizedName: 'bengaluru',
          state: 'Karnataka',
          country: 'India',
          status: 'active',
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    await UserModel.create([
      {
        _id: saId,
        clerkUserId: saCtx.clerkUserId!,
        email: saCtx.email,
        normalizedEmail: saCtx.email,
        displayName: 'F7 Super Admin',
        status: 'active',
      },
      {
        _id: pmId,
        clerkUserId: pmCtx.clerkUserId!,
        email: pmCtx.email,
        normalizedEmail: pmCtx.email,
        displayName: 'F7 Platform Manager',
        status: 'active',
      },
    ]);

    const [saRole, pmRole] = await Promise.all([
      RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }).lean(),
      RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER }).lean(),
    ]);
    await UserRoleAssignmentModel.create([
      {
        userId: saId,
        roleId: saRole!._id,
        scopeType: 'platform_all',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: pmId,
        roleId: pmRole!._id,
        scopeType: 'assigned_city',
        scopeIds: ['Bengaluru'],
        isActive: true,
      },
    ]);
  });

  after(async () => {
    ClerkInvitationService.createInvitation = origCreateInv;
    ClerkInvitationService.revokeInvitation = origRevokeInv;
    setOwnerAssetVerifierForTesting(null);
    setRequiredTransactionRunnerForTesting(null);

    await Promise.all([
      ComplaintEventModel.deleteMany({ complaintId: { $in: createdComplaintIds } }),
      ComplaintModel.deleteMany({ _id: { $in: createdComplaintIds } }),
      AllocationModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      TenantModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      BookingEventModel.deleteMany({}),
      BookingModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      BedModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      RoomModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      FloorModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      BuildingModel.deleteMany({ propertyId: { $in: createdPropIds } }),
      PropertyModel.deleteMany({ _id: { $in: createdPropIds } }),
      OwnerProfileModel.deleteMany({ userId: { $in: createdUserIds } }),
      DelegationInvitationModel.deleteMany({ _id: { $in: createdInvIds } }),
      PermissionGrantModel.deleteMany({ grantedBy: { $in: createdUserIds } }),
      UserRoleAssignmentModel.deleteMany({ userId: { $in: createdUserIds } }),
      NotificationModel.deleteMany({ recipientUserId: { $in: createdUserIds } }),
      UserModel.deleteMany({ _id: { $in: createdUserIds } }),
      AuditLogModel.deleteMany({ actorId: { $in: createdUserIds } }),
    ]);

    await mongoose.disconnect();
  });

  it('executes the complete multi-role platform journey from student & owner onboarding through booking, allocation, complaint resolution, warden revocation & super admin audit', async () => {
    // 1. Student self-registers and receives ONLY student_tenant role
    const studentEmail = `student.f7.${runTag}@example.com`;
    const studentUser = await UserService.reconcileOrCreateUser(`clerk_student_f7_${runTag}`, {
      email: studentEmail,
      email_verified: true,
      name: 'F7 Student',
    });
    createdUserIds.push(studentUser._id);
    const studentCtx = await buildLiveContext(studentUser._id);
    assert.strictEqual(studentCtx.activeRole, ROLE_KEYS.STUDENT_TENANT);

    // 2. Platform Manager invites a new Hostel Owner
    const ownerEmail = `owner.f7.${runTag}@example.com`;
    const ownerInv = await DelegationService.inviteHostelOwner(pmCtx, {
      email: ownerEmail,
      city: 'Bengaluru',
      businessName: `F7 Hostels ${runTag}`,
      reason: 'Full journey test',
    });
    createdInvIds.push(new Types.ObjectId(ownerInv.id));

    // 3. Owner accepts Clerk invitation via user.created webhook
    await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_f7_owner_${runTag}`,
      data: {
        id: `clerk_owner_f7_${runTag}`,
        primary_email_address_id: 'em_1',
        first_name: 'F7',
        last_name: 'Owner',
        email_addresses: [
          { id: 'em_1', email_address: ownerEmail, verification: { status: 'verified' } },
        ],
      },
    });
    const ownerUser = await UserModel.findOne({ normalizedEmail: ownerEmail }).lean();
    assert.ok(ownerUser);
    createdUserIds.push(ownerUser._id);
    const ownerCtx = await buildLiveContext(ownerUser._id);
    assert.strictEqual(ownerCtx.activeRole, ROLE_KEYS.HOSTEL_OWNER);

    // 4. Owner completes KYC & PM approves KYC
    const ownerProf = await OwnerProfileService.updateProfile(ownerUser._id.toString(), {
      businessName: `F7 Hostels ${runTag}`,
      contact: {
        phone: '9876543210',
        address: '100 Journey Way',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      },
      documentRefs: [
        {
          assetId: `owner-kyc/${ownerUser._id.toString()}/gov`,
          documentType: 'government_id',
        },
        {
          assetId: `owner-kyc/${ownerUser._id.toString()}/biz`,
          documentType: 'business_registration',
        },
      ],
    });
    const verifiedProf = await OwnerProfileService.reviewOwnerKyc(
      ownerProf.id,
      'verified',
      'Complete KYC',
      pmCtx
    );
    assert.strictEqual(verifiedProf.verificationStatus, 'verified');

    // 5. Owner creates property -> inventory hierarchy -> submits -> PM verifies
    const property = await PropertyService.createProperty(
      ownerUser._id.toString(),
      {
        name: `F7 Residency ${runTag}`,
        address: '42 Residency Rd',
        locality: 'Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
        propertyType: 'hostel',
        genderCategory: 'coed',
      }
    );
    createdPropIds.push(new Types.ObjectId(property.id));

    const building = await InventoryService.createBuilding(
      property.id,
      { name: 'Main Block', code: `MB-${runTag}` },
      ownerCtx
    );
    const floor = await InventoryService.createFloor(
      property.id,
      { buildingId: building.id, level: 1, name: 'Floor 1' },
      ownerCtx
    );
    const room = await InventoryService.createRoom(
      property.id,
      {
        buildingId: building.id,
        floorId: floor.id,
        roomNumber: `101-${runTag}`,
        sharingType: 'double',
        capacity: 2,
      },
      ownerCtx
    );
    const bed = await InventoryService.createBed(
      property.id,
      {
        roomId: room.id,
        bedCode: `B1-${runTag}`,
        status: 'available',
        rentAmountMinor: 900000,
        depositAmountMinor: 1800000,
      },
      ownerCtx
    );

    await PropertyService.submitPropertyForVerification(property.id, ownerCtx);
    await VerificationOperationsService.makeVerificationDecision(
      property.id,
      { decision: 'approve', reason: 'Verified for marketplace' },
      pmCtx
    );
    await PropertyModel.updateOne({ _id: property.id }, { $set: { status: 'active' } });

    // 6. Student books -> Owner accepts -> Student confirms
    const booking = await BookingService.createBooking(studentUser._id.toString(), {
      propertyId: property.id,
      bedId: bed.id,
      requestedStart: new Date(Date.now() + 2 * 86400000).toISOString(),
      requestedEnd: new Date(Date.now() + 92 * 86400000).toISOString(),
      idempotencyKey: `f7-idem-${runTag}`,
    });
    await BookingService.decideBooking(booking.id, { decision: 'accept' }, ownerCtx);
    await BookingService.confirmBooking(booking.id, {}, studentCtx);

    // 7. Owner creates Tenant + allocates Bed -> Student sees stay via getMyStay
    const tenant = await TenantService.createTenant(ownerCtx, {
      propertyId: property.id,
      userId: studentUser._id.toString(),
      bookingId: booking.id,
      profileSnapshot: {
        fullName: 'F7 Student',
        email: studentEmail,
        phone: '9876543211',
      },
    });
    const alloc = await AllocationService.createAllocation(ownerCtx, {
      tenantId: tenant.id,
      bedId: bed.id,
      startDate: new Date().toISOString(),
    });
    assert.strictEqual(alloc.status, 'active');

    const myStay = await TenantService.getMyStay(studentCtx);
    assert.strictEqual(myStay.tenant?.id, tenant.id);
    assert.strictEqual(myStay.activeAllocation?.bedId, bed.id);

    // 8. Owner invites Warden -> Warden accepts -> Warden receives property access
    const wardenEmail = `warden.f7.${runTag}@example.com`;
    const wardenInv = await DelegationService.inviteWarden(ownerCtx, {
      email: wardenEmail,
      propertyIds: [property.id],
    });
    createdInvIds.push(new Types.ObjectId(wardenInv.id));

    await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_f7_warden_${runTag}`,
      data: {
        id: `clerk_warden_f7_${runTag}`,
        primary_email_address_id: 'em_1',
        first_name: 'F7',
        last_name: 'Warden',
        email_addresses: [
          { id: 'em_1', email_address: wardenEmail, verification: { status: 'verified' } },
        ],
      },
    });
    const wardenUser = await UserModel.findOne({ normalizedEmail: wardenEmail }).lean();
    assert.ok(wardenUser);
    createdUserIds.push(wardenUser._id);
    const wardenCtx = await buildLiveContext(wardenUser._id);
    assert.strictEqual(wardenCtx.activeRole, ROLE_KEYS.PROPERTY_MANAGER_WARDEN);

    // 9. Student files complaint -> unauthorized assignee rejected -> Owner assigns to Warden -> Warden resolves
    const complaint = await ComplaintService.createComplaint(studentCtx, {
      propertyId: property.id,
      category: 'electrical',
      priority: 'high',
      title: 'AC cooling issue',
      description: 'Room 101 AC is not cooling properly.',
    });
    createdComplaintIds.push(new Types.ObjectId(complaint.id));

    // Reject assigning complaint to student (unauthorized staff)
    await assert.rejects(
      () =>
        ComplaintService.updateComplaint(ownerCtx, complaint.id, {
          assignedTo: studentUser._id.toString(),
        }),
      UnauthorizedComplaintActionError
    );

    await ComplaintService.updateComplaint(ownerCtx, complaint.id, {
      assignedTo: wardenUser._id.toString(),
    });
    const resolvedComplaint = await ComplaintService.updateComplaint(wardenCtx, complaint.id, {
      status: 'resolved',
      resolutionNotes: 'AC filter cleaned and gas refilled.',
    });
    assert.strictEqual(resolvedComplaint.status, 'resolved');

    // 10. Owner revokes Warden -> Warden immediately loses access
    await DelegationService.removeWarden(ownerCtx, wardenUser._id.toString());
    const revokedWardenCtx = await buildLiveContext(wardenUser._id);
    assert.strictEqual(revokedWardenCtx.activeRole, ROLE_KEYS.STUDENT_TENANT);

    // 11. Notifications & Super Admin dashboard telemetry reflect committed operations
    const ownerNotifs = await NotificationService.listUserNotifications(ownerUser._id.toString(), {
      page: 1,
      limit: 20,
    });
    assert.ok(ownerNotifs.notifications.length >= 2);

    const dash = await AdminDashboardService.getDashboardData();
    assert.ok(dash.kpis.properties.verified! >= 1);
    assert.ok(dash.recentAdministrativeActivities!.length > 0);
  });
});
