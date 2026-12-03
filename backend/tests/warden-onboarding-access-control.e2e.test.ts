import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import {
  RoleModel,
  UserRoleAssignmentModel,
  DelegationInvitationModel,
} from '../src/database/models/access-control';
import { UserModel } from '../src/database/models/users/User';
import { PropertyModel } from '../src/database/models/properties/Property';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ClerkInvitationService } from '../src/modules/delegation/services/clerk-invitation.service';
import {
  DelegationService,
  DelegationForbiddenError,
  DelegationScopeError,
} from '../src/modules/delegation/services/delegation.service';
import {
  PropertyService,
  PropertyNotFoundError,
} from '../src/modules/properties/services/property.service';
import { UserService } from '../src/modules/users/services/user.service';
import { UserAccountInactiveError } from '../src/modules/access-control/services/access-control.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('Functionality 05: Warden Onboarding & Property-Level Access Control E2E Suite', () => {
  const runTag = new Types.ObjectId().toString().slice(-8);
  const ownerAId = new Types.ObjectId();
  const ownerBId = new Types.ObjectId();
  const studentUserId = new Types.ObjectId();
  const suspendedUserId = new Types.ObjectId();
  const propA1Id = new Types.ObjectId();
  const propA2Id = new Types.ObjectId();
  const propA3UnassignedId = new Types.ObjectId();
  const propB1Id = new Types.ObjectId();

  const createdUserIds: Types.ObjectId[] = [ownerAId, ownerBId, studentUserId, suspendedUserId];
  const createdPropIds: Types.ObjectId[] = [propA1Id, propA2Id, propA3UnassignedId, propB1Id];
  const createdInvIds: Types.ObjectId[] = [];

  let origCreateInv: typeof ClerkInvitationService.createInvitation;
  let origRevokeInv: typeof ClerkInvitationService.revokeInvitation;

  const ownerACtx: UserAuthorizationContext = {
    userId: `clerk_ownerA_f5_${runTag}`,
    internalUserId: ownerAId.toString(),
    email: `ownerA.f5.${runTag}@example.com`,
    displayName: 'Owner A',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
      scopeIds: [propA1Id.toString(), propA2Id.toString(), propA3UnassignedId.toString()],
    },
    permissions: [],
  };

  const ownerBCtx: UserAuthorizationContext = {
    userId: `clerk_ownerB_f5_${runTag}`,
    internalUserId: ownerBId.toString(),
    email: `ownerB.f5.${runTag}@example.com`,
    displayName: 'Owner B',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
      scopeIds: [propB1Id.toString()],
    },
    permissions: [],
  };

  async function buildLiveWardenContext(userId: Types.ObjectId): Promise<UserAuthorizationContext> {
    const user = await UserModel.findById(userId).lean();
    const assignment = await UserRoleAssignmentModel.findOne({
      userId,
      isActive: true,
    })
      .populate('roleId')
      .lean();
    const roleKey = (assignment?.roleId as any)?.key || ROLE_KEYS.STUDENT_TENANT;
    return {
      userId: user!.clerkUserId,
      internalUserId: user!._id.toString(),
      email: user!.email,
      displayName: user!.displayName,
      userStatus: user!.status,
      activeRole: roleKey,
      activeRoleAssignment: {
        roleId: (assignment?.roleId as any)?._id?.toString() || '',
        roleKey,
        scopeType: assignment?.scopeType || 'own_record',
        scopeIds: assignment?.scopeIds || [],
      },
      permissions: [],
    };
  }

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();

    origCreateInv = ClerkInvitationService.createInvitation;
    origRevokeInv = ClerkInvitationService.revokeInvitation;
    (ClerkInvitationService as any).createInvitation = async ({ emailAddress }: any) => ({
      id: `cinv_f5_${new Types.ObjectId().toString().slice(-10)}`,
      emailAddress,
      status: 'pending',
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    (ClerkInvitationService as any).revokeInvitation = async () => {};

    for (const key of [ROLE_KEYS.HOSTEL_OWNER, ROLE_KEYS.PROPERTY_MANAGER_WARDEN, ROLE_KEYS.STUDENT_TENANT]) {
      await RoleModel.findOneAndUpdate(
        { key },
        { $setOnInsert: { key, name: key, description: `${key} role`, isSystemRole: true } },
        { upsert: true, returnDocument: 'after' }
      );
    }

    await UserModel.create([
      {
        _id: ownerAId,
        clerkUserId: `clerk_ownerA_f5_${runTag}`,
        email: `ownerA.f5.${runTag}@example.com`,
        normalizedEmail: `ownera.f5.${runTag}@example.com`,
        displayName: 'Owner A',
        status: 'active',
      },
      {
        _id: ownerBId,
        clerkUserId: `clerk_ownerB_f5_${runTag}`,
        email: `ownerB.f5.${runTag}@example.com`,
        normalizedEmail: `ownerb.f5.${runTag}@example.com`,
        displayName: 'Owner B',
        status: 'active',
      },
      {
        _id: studentUserId,
        clerkUserId: `clerk_student_f5_${runTag}`,
        email: `student.f5.${runTag}@example.com`,
        normalizedEmail: `student.f5.${runTag}@example.com`,
        displayName: 'Candidate Warden',
        status: 'active',
      },
      {
        _id: suspendedUserId,
        clerkUserId: `clerk_susp_f5_${runTag}`,
        email: `susp.f5.${runTag}@example.com`,
        normalizedEmail: `susp.f5.${runTag}@example.com`,
        displayName: 'Suspended User',
        status: 'suspended',
      },
    ]);

    const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }).lean();
    const studentRole = await RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT }).lean();
    await UserRoleAssignmentModel.create([
      {
        userId: ownerAId,
        roleId: ownerRole!._id,
        scopeType: 'owned_property',
        scopeIds: [propA1Id.toString(), propA2Id.toString(), propA3UnassignedId.toString()],
        isActive: true,
      },
      {
        userId: ownerBId,
        roleId: ownerRole!._id,
        scopeType: 'owned_property',
        scopeIds: [propB1Id.toString()],
        isActive: true,
      },
      {
        userId: studentUserId,
        roleId: studentRole!._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: suspendedUserId,
        roleId: studentRole!._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ]);

    await PropertyModel.create([
      {
        _id: propA1Id,
        ownerId: ownerAId,
        name: `A1 Hostel ${runTag}`,
        slug: `a1-hostel-${runTag}`,
        address: '1 A St',
        locality: 'Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
        isDeleted: false,
      },
      {
        _id: propA2Id,
        ownerId: ownerAId,
        name: `A2 Hostel ${runTag}`,
        slug: `a2-hostel-${runTag}`,
        address: '2 A St',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
        isDeleted: false,
      },
      {
        _id: propA3UnassignedId,
        ownerId: ownerAId,
        name: `A3 Unassigned ${runTag}`,
        slug: `a3-unassigned-${runTag}`,
        address: '3 A St',
        locality: 'HSR',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560102',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
        isDeleted: false,
      },
      {
        _id: propB1Id,
        ownerId: ownerBId,
        name: `B1 Foreign ${runTag}`,
        slug: `b1-foreign-${runTag}`,
        address: '1 B St',
        locality: 'Whitefield',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560066',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
        isDeleted: false,
      },
    ]);
  });

  after(async () => {
    ClerkInvitationService.createInvitation = origCreateInv;
    ClerkInvitationService.revokeInvitation = origRevokeInv;
    setRequiredTransactionRunnerForTesting(null);

    await Promise.all([
      DelegationInvitationModel.deleteMany({ _id: { $in: createdInvIds } }),
      PropertyModel.deleteMany({ _id: { $in: createdPropIds } }),
      UserRoleAssignmentModel.deleteMany({ userId: { $in: createdUserIds } }),
      UserModel.deleteMany({ _id: { $in: createdUserIds } }),
      AuditLogModel.deleteMany({ actorId: { $in: createdUserIds } }),
    ]);
    await mongoose.disconnect();
  });

  it('supports existing user assignment to multiple properties, enforces property isolation, updates/removes properties, and revokes access immediately with audit logs', async () => {
    // 1. Search existing candidate
    const candidates = await DelegationService.searchCandidates({
      actorContext: ownerACtx,
      targetType: 'warden',
      query: {
        search: `student.f5.${runTag}`,
        limit: 10,
      },
    });
    assert.ok(candidates.some((c) => c.id === studentUserId.toString()));

    // 2. Assign existing user to multiple owned properties (propA1, propA2)
    const assigned = await DelegationService.assignWarden(ownerACtx, {
      userId: studentUserId.toString(),
      propertyIds: [propA1Id.toString(), propA2Id.toString()],
      reason: 'Multi-property warden onboarding',
    });
    assert.strictEqual(assigned.roleKey, ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
    assert.deepStrictEqual(
      assigned.assignedPropertyIds.sort(),
      [propA1Id.toString(), propA2Id.toString()].sort()
    );

    // 3. Warden can access assigned properties A1 & A2, but NOT unassigned A3 or Owner B's B1
    let wardenCtx = await buildLiveWardenContext(studentUserId);
    const p1 = await PropertyService.getPropertyById(propA1Id.toString(), wardenCtx);
    const p2 = await PropertyService.getPropertyById(propA2Id.toString(), wardenCtx);
    assert.strictEqual(p1.id, propA1Id.toString());
    assert.strictEqual(p2.id, propA2Id.toString());

    await assert.rejects(
      () => PropertyService.getPropertyById(propA3UnassignedId.toString(), wardenCtx),
      PropertyNotFoundError
    );
    await assert.rejects(
      () => PropertyService.getPropertyById(propB1Id.toString(), wardenCtx),
      PropertyNotFoundError
    );

    // 4. Cross-owner protection: Owner B cannot update or revoke Owner A's Warden or assign to A's property
    await assert.rejects(
      () =>
        DelegationService.assignWarden(ownerBCtx, {
          userId: studentUserId.toString(),
          propertyIds: [propA1Id.toString()],
        }),
      DelegationScopeError
    );
    await assert.rejects(
      () =>
        DelegationService.updateWardenProperties(ownerBCtx, studentUserId.toString(), {
          propertyIds: [propB1Id.toString()],
        }),
      DelegationScopeError
    );
    await assert.rejects(
      () => DelegationService.removeWarden(ownerBCtx, studentUserId.toString()),
      DelegationScopeError
    );

    // 5. Concurrent property assignment updates + property removal (remove propA2, keep propA1)
    await Promise.all([
      DelegationService.updateWardenProperties(ownerACtx, studentUserId.toString(), {
        propertyIds: [propA1Id.toString()],
        reason: 'Remove propA2 access',
      }),
      DelegationService.updateWardenProperties(ownerACtx, studentUserId.toString(), {
        propertyIds: [propA1Id.toString()],
        reason: 'Concurrent update',
      }),
    ]);

    wardenCtx = await buildLiveWardenContext(studentUserId);
    await PropertyService.getPropertyById(propA1Id.toString(), wardenCtx);
    await assert.rejects(
      () => PropertyService.getPropertyById(propA2Id.toString(), wardenCtx),
      PropertyNotFoundError
    );

    // 6. Revoke Warden access -> immediately invalidates access to propA1
    const revoked = await DelegationService.removeWarden(ownerACtx, studentUserId.toString());
    assert.strictEqual(revoked.revertedRoleKey, ROLE_KEYS.STUDENT_TENANT);

    const postRevokeCtx = await buildLiveWardenContext(studentUserId);
    assert.strictEqual(postRevokeCtx.activeRole, ROLE_KEYS.STUDENT_TENANT);
    assert.strictEqual(postRevokeCtx.activeRoleAssignment.scopeIds.length, 0);
    await assert.rejects(
      () => PropertyService.getPropertyById(propA1Id.toString(), postRevokeCtx),
      PropertyNotFoundError
    );

    // Verify audit logs recorded
    const auditActions = await AuditLogModel.find({
      actorId: ownerAId,
      entityId: studentUserId.toString(),
    })
      .select('action')
      .lean();
    const actionSet = new Set(auditActions.map((a) => a.action));
    assert.ok(actionSet.has('delegation.warden.assigned'));
    assert.ok(actionSet.has('delegation.warden.updated'));
    assert.ok(actionSet.has('delegation.warden.revoked'));
  });

  it('handles new Warden Clerk invitation, verified acceptance, duplicate replay, expired and revoked invitations', async () => {
    const newWardenEmail = `new.warden.f5.${runTag}@example.com`;
    const newWardenClerkId = `clerk_new_warden_${runTag}`;

    // 1. Owner invites new Warden for propA1 & propA2
    const invSummary = await DelegationService.inviteWarden(ownerACtx, {
      email: newWardenEmail,
      propertyIds: [propA1Id.toString(), propA2Id.toString()],
      reason: 'New night warden',
    });
    createdInvIds.push(new Types.ObjectId(invSummary.id));
    assert.strictEqual(invSummary.status, 'pending');

    // 2. Verified user.created webhook accepts invitation atomically
    const accepted = await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_w1_${runTag}`,
      data: {
        id: newWardenClerkId,
        primary_email_address_id: 'em_1',
        first_name: 'New',
        last_name: 'Warden',
        email_addresses: [
          { id: 'em_1', email_address: newWardenEmail, verification: { status: 'verified' } },
        ],
      },
    });
    assert.strictEqual(accepted.action, 'user_created_and_invitation_accepted');

    // 3. Duplicate invitation.accepted webhook is idempotent
    const dup = await DelegationService.processClerkWebhookEvent({
      eventType: 'invitation.accepted',
      eventId: `evt_w1_${runTag}`,
      data: { id: invSummary.clerkInvitationId, email_address: newWardenEmail },
    });
    assert.strictEqual(dup.action, 'idempotent_already_accepted');

    const newWardenUser = await UserModel.findOne({ clerkUserId: newWardenClerkId }).lean();
    assert.ok(newWardenUser);
    createdUserIds.push(newWardenUser._id);
    assert.strictEqual(
      await UserRoleAssignmentModel.countDocuments({ userId: newWardenUser._id }),
      1
    );

    // 4. Expired Warden invitation must persist as 'expired' and never grant Warden role
    const expEmail = `exp.warden.f5.${runTag}@example.com`;
    const expInv = await DelegationInvitationModel.create({
      email: expEmail,
      normalizedEmail: expEmail,
      clerkInvitationId: `cinv_exp_w_${runTag}`,
      invitedByUserId: ownerAId,
      intendedRoleKey: 'property_manager_warden',
      propertyIds: [propA1Id.toString()],
      status: 'pending',
      expiresAt: new Date(Date.now() - 60_000),
    });
    createdInvIds.push(expInv._id);

    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'user.created',
          data: {
            id: `clerk_exp_w_${runTag}`,
            primary_email_address_id: 'em_1',
            email_addresses: [
              { id: 'em_1', email_address: expEmail, verification: { status: 'verified' } },
            ],
          },
        }),
      DelegationForbiddenError
    );
    const expAfter = await DelegationInvitationModel.findById(expInv._id).lean();
    assert.strictEqual(expAfter?.status, 'expired');

    // 5. Revoked Warden invitation must never grant Warden role
    const revEmail = `rev.warden.f5.${runTag}@example.com`;
    const revInvSummary = await DelegationService.inviteWarden(ownerACtx, {
      email: revEmail,
      propertyIds: [propA1Id.toString()],
    });
    createdInvIds.push(new Types.ObjectId(revInvSummary.id));

    await DelegationService.revokeWardenInvitation(ownerACtx, revInvSummary.id);
    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: { id: revInvSummary.clerkInvitationId, email_address: revEmail },
        }),
      DelegationForbiddenError
    );
  });

  it('rejects suspended Warden accounts on assignment, update, and workspace access', async () => {
    await assert.rejects(
      () =>
        DelegationService.assignWarden(ownerACtx, {
          userId: suspendedUserId.toString(),
          propertyIds: [propA1Id.toString()],
        }),
      DelegationForbiddenError
    );

    await assert.rejects(
      () => UserService.getUserProfile(`clerk_susp_f5_${runTag}`),
      UserAccountInactiveError
    );
  });
});
