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
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import {
  DelegationService,
  DelegationForbiddenError,
  DelegationScopeError,
} from '../src/modules/delegation/services/delegation.service';
import { UserService, IdentityConflictError } from '../src/modules/users/services/user.service';
import { ROLE_KEYS } from '../src/authorization/types';

describe('Functionality 04: Hostel Owner Invitation Acceptance & Account Activation E2E Suite', () => {
  const runTag = new Types.ObjectId().toString().slice(-8);
  const pmUserId = new Types.ObjectId();
  const existingOtherOwnerId = new Types.ObjectId();
  const createdUserIds: Types.ObjectId[] = [pmUserId, existingOtherOwnerId];
  const createdInvIds: Types.ObjectId[] = [];
  const createdPropIds: Types.ObjectId[] = [];

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();

    // Ensure roles exist
    for (const key of [
      ROLE_KEYS.SUPER_ADMIN,
      ROLE_KEYS.PLATFORM_MANAGER,
      ROLE_KEYS.HOSTEL_OWNER,
      ROLE_KEYS.STUDENT_TENANT,
    ]) {
      await RoleModel.findOneAndUpdate(
        { key },
        {
          $setOnInsert: {
            key,
            name: key,
            description: `${key} role`,
            isSystemRole: true,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    await UserModel.create([
      {
        _id: pmUserId,
        clerkUserId: `clerk_pm_f4_${runTag}`,
        email: `pm.f4.${runTag}@example.com`,
        normalizedEmail: `pm.f4.${runTag}@example.com`,
        displayName: 'F4 Platform Manager',
        status: 'active',
      },
      {
        _id: existingOtherOwnerId,
        clerkUserId: `clerk_other_owner_${runTag}`,
        email: `other.owner.${runTag}@example.com`,
        normalizedEmail: `other.owner.${runTag}@example.com`,
        displayName: 'Existing Owner',
        status: 'active',
      },
    ]);

    const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }).lean();
    const pmRole = await RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER }).lean();
    await UserRoleAssignmentModel.create([
      {
        userId: pmUserId,
        roleId: pmRole!._id,
        scopeType: 'assigned_city',
        scopeIds: ['Bengaluru'],
        isActive: true,
      },
      {
        userId: existingOtherOwnerId,
        roleId: ownerRole!._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
    ]);
  });

  after(async () => {
    setRequiredTransactionRunnerForTesting(null);
    await Promise.all([
      DelegationInvitationModel.deleteMany({ _id: { $in: createdInvIds } }),
      PropertyModel.deleteMany({ _id: { $in: createdPropIds } }),
      OwnerProfileModel.deleteMany({ userId: { $in: createdUserIds } }),
      UserRoleAssignmentModel.deleteMany({ userId: { $in: createdUserIds } }),
      UserModel.deleteMany({ _id: { $in: createdUserIds } }),
      AuditLogModel.deleteMany({ actorId: { $in: createdUserIds } }),
    ]);
    await mongoose.disconnect();
  });

  async function createInvitation(overrides: Record<string, any> = {}) {
    const email = overrides.email || `invitee.${new Types.ObjectId().toString().slice(-6)}@example.com`;
    const inv = await DelegationInvitationModel.create({
      email,
      normalizedEmail: email.toLowerCase().trim(),
      clerkInvitationId: `cinv_${new Types.ObjectId().toString().slice(-10)}`,
      invitedByUserId: pmUserId,
      intendedRoleKey: 'hostel_owner',
      city: 'Bengaluru',
      propertyIds: [],
      businessName: 'F4 Hostels',
      status: 'pending',
      expiresAt: new Date(Date.now() + 3 * 86400000),
      ...overrides,
    });
    createdInvIds.push(inv._id);
    return inv;
  }

  it('1 & 13. Accepts Owner invitation via webhook, assigns Hostel Owner role, initializes single pending KYC OwnerProfile, and exposes ownerInvitationState', async () => {
    const email = `owner.ok.${runTag}@example.com`;
    const clerkUserId = `clerk_ok_${runTag}`;
    const inv = await createInvitation({ email });

    const res = await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_ok_${runTag}`,
      data: {
        id: clerkUserId,
        primary_email_address_id: 'em_1',
        first_name: 'Owner',
        last_name: 'One',
        email_addresses: [
          { id: 'em_1', email_address: email, verification: { status: 'verified' } },
        ],
      },
    });
    assert.strictEqual(res.handled, true);
    assert.strictEqual(res.action, 'user_created_and_invitation_accepted');

    const user = await UserModel.findOne({ clerkUserId }).lean();
    assert.ok(user);
    createdUserIds.push(user._id);

    const profile = await OwnerProfileModel.findOne({ userId: user._id }).lean();
    assert.ok(profile, 'OwnerProfile must be created');
    assert.strictEqual(profile.verificationStatus, 'pending');

    const me = await UserService.getUserProfile(clerkUserId);
    assert.strictEqual(me.activeWorkspace?.roleKey, ROLE_KEYS.HOSTEL_OWNER);
    assert.strictEqual(me.ownerInvitationState?.status, 'accepted');
  });

  it('2. Rejects verified email mismatch on invitation.accepted webhook', async () => {
    const inv = await createInvitation({ email: `expected.${runTag}@example.com` });
    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: {
            id: inv.clerkInvitationId,
            email_address: `wrong.${runTag}@example.com`,
          },
        }),
      DelegationForbiddenError
    );
  });

  it('3. Ignores unverified email on user.created webhook and does not reconcile on unverified login', async () => {
    const email = `unverified.${runTag}@example.com`;
    const inv = await createInvitation({ email });

    const webhookRes = await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      data: {
        id: `clerk_unv_${runTag}`,
        primary_email_address_id: 'em_1',
        email_addresses: [
          { id: 'em_1', email_address: email, verification: { status: 'unverified' } },
        ],
      },
    });
    assert.strictEqual(webhookRes.handled, false);
    assert.strictEqual(webhookRes.action, 'unverified_or_missing_email');

    const user = await UserService.reconcileOrCreateUser(`clerk_unv_login_${runTag}`, {
      email,
      email_verified: false,
      name: 'Unverified Login',
    });
    createdUserIds.push(user._id);

    const invAfter = await DelegationInvitationModel.findById(inv._id).lean();
    assert.strictEqual(invAfter?.status, 'pending');
    const me = await UserService.getUserProfile(user.clerkUserId);
    assert.strictEqual(me.activeWorkspace?.roleKey, ROLE_KEYS.STUDENT_TENANT);
  });

  it('4. Persists expired invitation as expired outside aborted transaction without granting role', async () => {
    const email = `expired.${runTag}@example.com`;
    const clerkUserId = `clerk_exp_${runTag}`;
    const inv = await createInvitation({
      email,
      expiresAt: new Date(Date.now() - 60_000),
    });

    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: { id: inv.clerkInvitationId, email_address: email },
        }),
      DelegationForbiddenError
    );

    const invAfterWebhook = await DelegationInvitationModel.findById(inv._id).lean();
    assert.strictEqual(invAfterWebhook?.status, 'expired');

    // First login fallback also must not grant role for expired invitation
    const user = await UserService.reconcileOrCreateUser(clerkUserId, {
      email,
      email_verified: true,
      name: 'Expired Invitee',
    });
    createdUserIds.push(user._id);
    const me = await UserService.getUserProfile(clerkUserId);
    assert.strictEqual(me.activeWorkspace?.roleKey, ROLE_KEYS.STUDENT_TENANT);
    assert.strictEqual(me.ownerInvitationState?.status, 'expired');
  });

  it('5. Handles invitation.revoked webhook and rejects subsequent acceptance', async () => {
    const email = `revoked.${runTag}@example.com`;
    const inv = await createInvitation({ email });

    const revRes = await DelegationService.processClerkWebhookEvent({
      eventType: 'invitation.revoked',
      data: { id: inv.clerkInvitationId },
    });
    assert.strictEqual(revRes.handled, true);
    assert.strictEqual(revRes.action, 'invitation_revoked');

    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: { id: inv.clerkInvitationId, email_address: email },
        }),
      DelegationForbiddenError
    );
  });

  it('6 & 7. Supports duplicate webhook delivery and both webhook event orderings idempotently', async () => {
    // Ordering A: invitation.accepted BEFORE user.created
    const emailA = `order.a.${runTag}@example.com`;
    const clerkA = `clerk_ord_a_${runTag}`;
    const invA = await createInvitation({ email: emailA });

    const accFirst = await DelegationService.processClerkWebhookEvent({
      eventType: 'invitation.accepted',
      eventId: `evt_a1_${runTag}`,
      data: { id: invA.clerkInvitationId, email_address: emailA },
    });
    assert.strictEqual(accFirst.action, 'awaiting_user_creation');

    const createdSecond = await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_a2_${runTag}`,
      data: {
        id: clerkA,
        primary_email_address_id: 'em_1',
        email_addresses: [{ id: 'em_1', email_address: emailA, verification: { status: 'verified' } }],
      },
    });
    assert.strictEqual(createdSecond.action, 'user_created_and_invitation_accepted');

    // Duplicate invitation.accepted replay
    const replay = await DelegationService.processClerkWebhookEvent({
      eventType: 'invitation.accepted',
      eventId: `evt_a1_${runTag}`,
      data: { id: invA.clerkInvitationId, email_address: emailA },
    });
    assert.strictEqual(replay.action, 'idempotent_already_accepted');

    const userA = await UserModel.findOne({ clerkUserId: clerkA }).lean();
    createdUserIds.push(userA!._id);
    assert.strictEqual(await OwnerProfileModel.countDocuments({ userId: userA!._id }), 1);

    // Ordering B: user.created BEFORE invitation.accepted
    const emailB = `order.b.${runTag}@example.com`;
    const clerkB = `clerk_ord_b_${runTag}`;
    const invB = await createInvitation({ email: emailB });

    const createdFirst = await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      eventId: `evt_b1_${runTag}`,
      data: {
        id: clerkB,
        primary_email_address_id: 'em_1',
        email_addresses: [{ id: 'em_1', email_address: emailB, verification: { status: 'verified' } }],
      },
    });
    assert.strictEqual(createdFirst.action, 'user_created_and_invitation_accepted');

    const accSecond = await DelegationService.processClerkWebhookEvent({
      eventType: 'invitation.accepted',
      eventId: `evt_b2_${runTag}`,
      data: { id: invB.clerkInvitationId, email_address: emailB },
    });
    assert.strictEqual(accSecond.action, 'idempotent_already_accepted');

    const userB = await UserModel.findOne({ clerkUserId: clerkB }).lean();
    createdUserIds.push(userB!._id);
  });

  it('8. Activates Owner role on first verified login fallback (including pending_clerk_ placeholder) when webhook is delayed', async () => {
    const email = `fallback.${runTag}@example.com`;
    const realClerkId = `clerk_fallback_${runTag}`;
    const inv = await createInvitation({ email });

    const placeholderUser = await UserModel.create({
      clerkUserId: `pending_clerk_${runTag}`,
      email,
      normalizedEmail: email,
      displayName: 'Pending Clerk User',
      status: 'active',
    });
    createdUserIds.push(placeholderUser._id);

    const reconciled = await UserService.reconcileOrCreateUser(realClerkId, {
      email,
      email_verified: true,
      name: 'Fallback Owner',
    });
    assert.strictEqual(reconciled.clerkUserId, realClerkId);

    const me = await UserService.getUserProfile(realClerkId);
    assert.strictEqual(me.activeWorkspace?.roleKey, ROLE_KEYS.HOSTEL_OWNER);
    const invAfter = await DelegationInvitationModel.findById(inv._id).lean();
    assert.strictEqual(invAfter?.status, 'accepted');
  });

  it('9. Rejects existing Clerk identity conflict on user.created webhook and login reconciliation', async () => {
    const email = `conflict.${runTag}@example.com`;
    await createInvitation({ email });

    const existingUser = await UserModel.create({
      clerkUserId: `clerk_original_${runTag}`,
      email,
      normalizedEmail: email,
      displayName: 'Original User',
      status: 'active',
    });
    createdUserIds.push(existingUser._id);

    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'user.created',
          data: {
            id: `clerk_attacker_${runTag}`,
            primary_email_address_id: 'em_1',
            email_addresses: [{ id: 'em_1', email_address: email, verification: { status: 'verified' } }],
          },
        }),
      DelegationForbiddenError
    );

    await assert.rejects(
      () =>
        UserService.reconcileOrCreateUser(`clerk_attacker_${runTag}`, {
          email,
          email_verified: true,
        }),
      IdentityConflictError
    );
  });

  it('10 & 11. Rejects suspended users and protects Super Admin / Platform Manager roles from overwrite', async () => {
    const suspEmail = `suspended.${runTag}@example.com`;
    const suspInv = await createInvitation({ email: suspEmail });
    const suspUser = await UserModel.create({
      clerkUserId: `clerk_susp_${runTag}`,
      email: suspEmail,
      normalizedEmail: suspEmail,
      displayName: 'Suspended User',
      status: 'suspended',
    });
    createdUserIds.push(suspUser._id);

    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: { id: suspInv.clerkInvitationId, email_address: suspEmail },
        }),
      DelegationForbiddenError
    );

    const pmEmail = `pm.f4.${runTag}@example.com`;
    const pmInv = await createInvitation({ email: pmEmail });
    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'invitation.accepted',
          data: { id: pmInv.clerkInvitationId, email_address: pmEmail },
        }),
      DelegationForbiddenError
    );
  });

  it('12. Handles concurrent invitation acceptance safely with single role assignment & single OwnerProfile', async () => {
    const email = `concurrent.${runTag}@example.com`;
    const clerkUserId = `clerk_conc_${runTag}`;
    const inv = await createInvitation({ email });

    const user = await UserModel.create({
      clerkUserId,
      email,
      normalizedEmail: email,
      displayName: 'Concurrent Owner',
      status: 'active',
    });
    createdUserIds.push(user._id);

    await Promise.all([
      DelegationService.acceptPendingInvitationForVerifiedUser(user),
      DelegationService.processClerkWebhookEvent({
        eventType: 'invitation.accepted',
        eventId: `evt_conc_${runTag}`,
        data: { id: inv.clerkInvitationId, email_address: email },
      }),
    ]);

    assert.strictEqual(await UserRoleAssignmentModel.countDocuments({ userId: user._id }), 1);
    assert.strictEqual(await OwnerProfileModel.countDocuments({ userId: user._id }), 1);
  });

  it('14. Enforces secure property binding: rejects missing/out-of-scope/already-owned properties and binds valid property', async () => {
    const validProp = await PropertyModel.create({
      ownerId: pmUserId,
      name: `Valid Prop ${runTag}`,
      slug: `valid-prop-${runTag}`,
      address: '100 Valid St',
      locality: 'Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'draft',
      verificationStatus: 'unverified',
      isDeleted: false,
    });
    const outOfCityProp = await PropertyModel.create({
      ownerId: pmUserId,
      name: `Wrong City Prop ${runTag}`,
      slug: `wrong-city-prop-${runTag}`,
      address: '200 Other St',
      locality: 'Bandra',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'draft',
      verificationStatus: 'unverified',
      isDeleted: false,
    });
    const otherOwnerProp = await PropertyModel.create({
      ownerId: existingOtherOwnerId,
      name: `Other Owner Prop ${runTag}`,
      slug: `other-owner-prop-${runTag}`,
      address: '300 Owned St',
      locality: 'HSR',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560102',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'draft',
      verificationStatus: 'unverified',
      isDeleted: false,
    });
    createdPropIds.push(validProp._id, outOfCityProp._id, otherOwnerProp._id);

    // Out-of-scope city property rejected
    const badCityEmail = `badcity.${runTag}@example.com`;
    const badCityInv = await createInvitation({
      email: badCityEmail,
      city: 'Bengaluru',
      propertyIds: [outOfCityProp._id.toString()],
    });
    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'user.created',
          data: {
            id: `clerk_badcity_${runTag}`,
            primary_email_address_id: 'em_1',
            email_addresses: [{ id: 'em_1', email_address: badCityEmail, verification: { status: 'verified' } }],
          },
        }),
      DelegationScopeError
    );

    // Already-owned property rejected
    const stolenEmail = `stolen.${runTag}@example.com`;
    await createInvitation({
      email: stolenEmail,
      city: 'Bengaluru',
      propertyIds: [otherOwnerProp._id.toString()],
    });
    await assert.rejects(
      () =>
        DelegationService.processClerkWebhookEvent({
          eventType: 'user.created',
          data: {
            id: `clerk_stolen_${runTag}`,
            primary_email_address_id: 'em_1',
            email_addresses: [{ id: 'em_1', email_address: stolenEmail, verification: { status: 'verified' } }],
          },
        }),
      DelegationForbiddenError
    );

    // Valid property bound cleanly
    const goodEmail = `goodprop.${runTag}@example.com`;
    const goodClerk = `clerk_goodprop_${runTag}`;
    await createInvitation({
      email: goodEmail,
      city: 'Bengaluru',
      propertyIds: [validProp._id.toString()],
    });
    await DelegationService.processClerkWebhookEvent({
      eventType: 'user.created',
      data: {
        id: goodClerk,
        primary_email_address_id: 'em_1',
        email_addresses: [{ id: 'em_1', email_address: goodEmail, verification: { status: 'verified' } }],
      },
    });

    const goodUser = await UserModel.findOne({ clerkUserId: goodClerk }).lean();
    createdUserIds.push(goodUser!._id);
    const updatedProp = await PropertyModel.findById(validProp._id).lean();
    assert.strictEqual(updatedProp?.ownerId?.toString(), goodUser!._id.toString());

    const assignment = await UserRoleAssignmentModel.findOne({ userId: goodUser!._id }).lean();
    assert.ok(assignment?.scopeIds.includes(validProp._id.toString()));
    assert.ok(badCityInv._id);
  });

  it('15 & 16. Marks transient activation failure as failed and recovers cleanly via retryPendingInvitation', async () => {
    const email = `retry.${runTag}@example.com`;
    const clerkUserId = `clerk_retry_${runTag}`;
    const inv = await createInvitation({ email });

    const user = await UserModel.create({
      clerkUserId,
      email,
      normalizedEmail: email,
      displayName: 'Retry Owner',
      status: 'active',
    });
    createdUserIds.push(user._id);

    const origCreateProfile = OwnerProfileModel.create;
    (OwnerProfileModel as any).create = async () => {
      throw new Error('Simulated transient OwnerProfile write error');
    };

    try {
      await assert.rejects(
        () => DelegationService.acceptPendingInvitationForVerifiedUser(user),
        /Simulated transient OwnerProfile write error/
      );
    } finally {
      OwnerProfileModel.create = origCreateProfile;
    }

    const failedInv = await DelegationInvitationModel.findById(inv._id).lean();
    assert.strictEqual(failedInv?.status, 'failed');
    assert.ok(failedInv?.lastError?.includes('Simulated transient OwnerProfile write error'));

    const retryResult = await UserService.retryPendingInvitation(clerkUserId, {
      email_verified: true,
    });
    assert.strictEqual(retryResult.accepted, true);
    assert.strictEqual(retryResult.profile.activeWorkspace?.roleKey, ROLE_KEYS.HOSTEL_OWNER);
    assert.strictEqual(retryResult.profile.ownerInvitationState?.status, 'accepted');
  });
});
