import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import mongoose, { ClientSession, Types } from 'mongoose';
import { config } from '../src/config';
import { connectDatabase } from '../src/database';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { app as fullApp } from '../src/app';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { seedRolesAndPermissions } from '../src/database/seed/modules/roles.seed';
import { ROLE_KEYS } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { UserModel } from '../src/database/models/users/User';
import {
  RoleModel,
  PermissionModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  DelegationInvitationModel,
} from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ClerkInvitationService } from '../src/modules/delegation/services/clerk-invitation.service';
import { DelegationService } from '../src/modules/delegation/services/delegation.service';

function signSvixWebhook(
  secret: string,
  svixId: string,
  svixTimestamp: string,
  rawBody: string
): string {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const toSign = `${svixId}.${svixTimestamp}.${rawBody}`;
  const sig = crypto.createHmac('sha256', secretBytes).update(toSign).digest('base64');
  return `v1,${sig}`;
}

describe('Delegation Invitations, Clerk Webhooks & Transactional Audit E2E', () => {
  const suffix = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdUserIds: Types.ObjectId[] = [];
  const createdPropIds: Types.ObjectId[] = [];
  const createdInvIds: Types.ObjectId[] = [];

  let pmUser: any;
  let superAdminUser: any;
  let ownerUser: any;
  let otherOwnerUser: any;
  let studentUser: any;
  let suspendedUser: any;

  let blrProp: any;
  let mumbaiProp: any;

  let originalWebhookSecret = '';
  let clerkCounter = 0;
  let revokedClerkIds: string[] = [];

  function createAuthApp(actingClerkId: string) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, _res, next) => {
      req.auth = { userId: actingClerkId, sessionId: `sess_${actingClerkId}`, claims: {} };
      next();
    });
    testApp.use('/api/v1', apiRouter);
    testApp.use(errorHandler);
    return testApp;
  }

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();
    await seedRolesAndPermissions();

    originalWebhookSecret = config.clerkWebhookSigningSecret;
    const rawSecret = crypto.randomBytes(24).toString('base64');
    config.clerkWebhookSigningSecret = `whsec_${rawSecret}`;

    const [pmRole, saRole, ownerRole, studentRole] = await Promise.all([
      RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER }),
      RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }),
      RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }),
      RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT }),
    ]);
    assert.ok(pmRole && saRole && ownerRole && studentRole);

    const [permView, permManage] = await Promise.all([
      PermissionModel.findOne({ key: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW }),
      PermissionModel.findOne({ key: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE }),
    ]);

    pmUser = await UserModel.create({
      clerkUserId: `clerk_pm_${suffix}`,
      email: `pm.${suffix}@test.avhostel.local`,
      normalizedEmail: `pm.${suffix}@test.avhostel.local`,
      displayName: 'PM Bengaluru',
      status: 'active',
    });
    superAdminUser = await UserModel.create({
      clerkUserId: `clerk_sa_${suffix}`,
      email: `sa.${suffix}@test.avhostel.local`,
      normalizedEmail: `sa.${suffix}@test.avhostel.local`,
      displayName: 'Super Admin',
      status: 'active',
    });
    ownerUser = await UserModel.create({
      clerkUserId: `clerk_own_${suffix}`,
      email: `own.${suffix}@test.avhostel.local`,
      normalizedEmail: `own.${suffix}@test.avhostel.local`,
      displayName: 'Owner Blr',
      status: 'active',
    });
    otherOwnerUser = await UserModel.create({
      clerkUserId: `clerk_other_own_${suffix}`,
      email: `other.own.${suffix}@test.avhostel.local`,
      normalizedEmail: `other.own.${suffix}@test.avhostel.local`,
      displayName: 'Owner Mumbai',
      status: 'active',
    });
    studentUser = await UserModel.create({
      clerkUserId: `clerk_stu_${suffix}`,
      email: `stu.${suffix}@test.avhostel.local`,
      normalizedEmail: `stu.${suffix}@test.avhostel.local`,
      displayName: 'Eligible Student',
      status: 'active',
    });
    suspendedUser = await UserModel.create({
      clerkUserId: `clerk_susp_${suffix}`,
      email: `susp.${suffix}@test.avhostel.local`,
      normalizedEmail: `susp.${suffix}@test.avhostel.local`,
      displayName: 'Suspended User',
      status: 'suspended',
    });

    createdUserIds.push(
      pmUser._id,
      superAdminUser._id,
      ownerUser._id,
      otherOwnerUser._id,
      studentUser._id,
      suspendedUser._id
    );

    const pmAssign = await UserRoleAssignmentModel.create({
      userId: pmUser._id,
      roleId: pmRole._id,
      scopeType: 'assigned_city',
      scopeIds: ['Bengaluru'],
      isActive: true,
    });
    await PermissionGrantModel.create([
      {
        roleAssignmentId: pmAssign._id,
        permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
        effect: 'allow',
        grantedBy: superAdminUser._id,
      },
      {
        roleAssignmentId: pmAssign._id,
        permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
        effect: 'allow',
        grantedBy: superAdminUser._id,
      },
    ]);

    await UserRoleAssignmentModel.insertMany([
      { userId: superAdminUser._id, roleId: saRole._id, scopeType: 'platform_all', scopeIds: [], isActive: true },
      { userId: ownerUser._id, roleId: ownerRole._id, scopeType: 'owned_property', scopeIds: [], isActive: true },
      { userId: otherOwnerUser._id, roleId: ownerRole._id, scopeType: 'owned_property', scopeIds: [], isActive: true },
      { userId: studentUser._id, roleId: studentRole._id, scopeType: 'own_record', scopeIds: [], isActive: true },
      { userId: suspendedUser._id, roleId: studentRole._id, scopeType: 'own_record', scopeIds: [], isActive: true },
    ]);

    blrProp = await PropertyModel.create({
      ownerId: ownerUser._id,
      name: `BLR Residency ${suffix}`,
      slug: `blr-res-${suffix}`,
      city: 'Bengaluru',
      locality: 'Koramangala',
      address: '10 BLR',
      genderPolicy: 'coed',
      status: 'active',
    });
    mumbaiProp = await PropertyModel.create({
      ownerId: otherOwnerUser._id,
      name: `BOM Residency ${suffix}`,
      slug: `bom-res-${suffix}`,
      city: 'Mumbai',
      locality: 'Andheri',
      address: '20 BOM',
      genderPolicy: 'coed',
      status: 'active',
    });
    createdPropIds.push(blrProp._id, mumbaiProp._id);
  });

  beforeEach(() => {
    revokedClerkIds = [];
    ClerkInvitationService.setClientForTesting({
      async createInvitation(input) {
        clerkCounter += 1;
        return {
          id: `inv_clerk_${suffix}_${clerkCounter}`,
          emailAddress: input.emailAddress,
          status: 'pending',
          expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
        };
      },
      async revokeInvitation(invitationId) {
        revokedClerkIds.push(invitationId);
        return { id: invitationId, status: 'revoked' };
      },
    });
  });

  after(async () => {
    ClerkInvitationService.setClientForTesting(null);
    setRequiredTransactionRunnerForTesting(null);
    config.clerkWebhookSigningSecret = originalWebhookSecret;

    if (createdInvIds.length > 0) {
      await DelegationInvitationModel.deleteMany({ _id: { $in: createdInvIds } });
    }
    await DelegationInvitationModel.deleteMany({ email: new RegExp(suffix, 'i') });

    const invitedUsers = await UserModel.find({ email: new RegExp(suffix, 'i') }).select('_id');
    const allUserIds = Array.from(new Set([...createdUserIds, ...invitedUsers.map((u) => u._id)]));

    await PropertyModel.deleteMany({ _id: { $in: createdPropIds } });
    await OwnerProfileModel.deleteMany({ userId: { $in: allUserIds } });
    const assigns = await UserRoleAssignmentModel.find({ userId: { $in: allUserIds } }).select('_id');
    await PermissionGrantModel.deleteMany({ roleAssignmentId: { $in: assigns.map((a) => a._id) } });
    await UserRoleAssignmentModel.deleteMany({ userId: { $in: allUserIds } });
    await AuditLogModel.deleteMany({ entityId: { $in: allUserIds.map((id) => id.toString()) } });
    await UserModel.deleteMany({ _id: { $in: allUserIds } });

    await mongoose.disconnect();
  });

  it('PM email lookup identifies eligible, ineligible, and unregistered emails accurately', async () => {
    const pmApp = createAuthApp(pmUser.clerkUserId);
    const server = pmApp.listen(0);
    await new Promise((r) => server.once('listening', r));
    const port = (server.address() as any).port;
    const headers = { 'X-Active-Role': ROLE_KEYS.PLATFORM_MANAGER };

    try {
      // Eligible student
      const resOk = await fetch(
        `http://127.0.0.1:${port}/api/v1/delegation/owners/lookup?email=${encodeURIComponent(studentUser.email)}`,
        { headers }
      );
      assert.strictEqual(resOk.status, 200);
      const bodyOk = (await resOk.json()) as any;
      assert.strictEqual(bodyOk.data.found, true);
      assert.strictEqual(bodyOk.data.eligible, true);

      // Ineligible Super Admin
      const resSa = await fetch(
        `http://127.0.0.1:${port}/api/v1/delegation/owners/lookup?email=${encodeURIComponent(superAdminUser.email)}`,
        { headers }
      );
      const bodySa = (await resSa.json()) as any;
      assert.strictEqual(bodySa.data.found, true);
      assert.strictEqual(bodySa.data.eligible, false);

      // Ineligible Suspended
      const resSusp = await fetch(
        `http://127.0.0.1:${port}/api/v1/delegation/owners/lookup?email=${encodeURIComponent(suspendedUser.email)}`,
        { headers }
      );
      const bodySusp = (await resSusp.json()) as any;
      assert.strictEqual(bodySusp.data.found, true);
      assert.strictEqual(bodySusp.data.eligible, false);

      // Unregistered email
      const resNew = await fetch(
        `http://127.0.0.1:${port}/api/v1/delegation/owners/lookup?email=${encodeURIComponent(`brand.new.${suffix}@example.com`)}`,
        { headers }
      );
      const bodyNew = (await resNew.json()) as any;
      assert.strictEqual(bodyNew.data.found, false);
      assert.strictEqual(bodyNew.data.eligible, false);
    } finally {
      server.close();
    }
  });

  it('PM sends Clerk invitation, prevents duplicates, handles resend/revoke, and verifies Svix webhook idempotently', async () => {
    const pmApp = createAuthApp(pmUser.clerkUserId);
    const pmServer = pmApp.listen(0);
    await new Promise((r) => pmServer.once('listening', r));
    const pmPort = (pmServer.address() as any).port;
    const pmHeaders = {
      'Content-Type': 'application/json',
      'X-Active-Role': ROLE_KEYS.PLATFORM_MANAGER,
    };

    const webhookServer = fullApp.listen(0);
    await new Promise((r) => webhookServer.once('listening', r));
    const whPort = (webhookServer.address() as any).port;

    const invitedEmail = `invited.owner.${suffix}@example.com`;
    const revokedEmail = `revoked.owner.${suffix}@example.com`;

    try {
      // 1. Out-of-scope city rejected (403)
      const outScope = await fetch(`http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations`, {
        method: 'POST',
        headers: pmHeaders,
        body: JSON.stringify({ email: invitedEmail, city: 'Mumbai' }),
      });
      assert.strictEqual(outScope.status, 403);

      // 2. Registered user email rejected (409)
      const existingErr = await fetch(`http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations`, {
        method: 'POST',
        headers: pmHeaders,
        body: JSON.stringify({ email: studentUser.email, city: 'Bengaluru' }),
      });
      assert.strictEqual(existingErr.status, 409);

      // 3. Valid invitation created (201)
      const invRes = await fetch(`http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations`, {
        method: 'POST',
        headers: pmHeaders,
        body: JSON.stringify({
          email: invitedEmail,
          city: 'Bengaluru',
          businessName: 'Whitefield Living',
        }),
      });
      assert.strictEqual(invRes.status, 201);
      const invBody = (await invRes.json()) as any;
      const invId = invBody.data.invitation.id;
      createdInvIds.push(new Types.ObjectId(invId));
      assert.strictEqual(invBody.data.invitation.status, 'pending');

      // 4. Duplicate pending invitation rejected (409)
      const dupRes = await fetch(`http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations`, {
        method: 'POST',
        headers: pmHeaders,
        body: JSON.stringify({ email: invitedEmail, city: 'Bengaluru' }),
      });
      assert.strictEqual(dupRes.status, 409);

      // 5. Resend updates clerkInvitationId & revokes previous
      const resendRes = await fetch(
        `http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations/${invId}/resend`,
        { method: 'POST', headers: pmHeaders }
      );
      assert.strictEqual(resendRes.status, 200);
      assert.ok(revokedClerkIds.includes(invBody.data.invitation.clerkInvitationId));

      // 6. Invalid Svix signature rejected (400)
      const badWhRes = await fetch(`http://127.0.0.1:${whPort}/api/v1/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': `msg_bad_${suffix}`,
          'svix-timestamp': String(Math.floor(Date.now() / 1000)),
          'svix-signature': 'v1,invalid_signature',
        },
        body: JSON.stringify({ type: 'user.created', data: {} }),
      });
      assert.strictEqual(badWhRes.status, 400);

      // 7. Valid Svix-signed user.created webhook provisions user & assigns bound Hostel Owner role
      const newClerkUserId = `clerk_invited_owner_${suffix}`;
      const payloadStr = JSON.stringify({
        type: 'user.created',
        data: {
          id: newClerkUserId,
          first_name: 'Invited',
          last_name: 'Owner',
          primary_email_address_id: 'email_1',
          email_addresses: [
            {
              id: 'email_1',
              email_address: invitedEmail,
              verification: { status: 'verified' },
            },
          ],
        },
      });
      const svixId = `msg_ok_${suffix}`;
      const svixTs = String(Math.floor(Date.now() / 1000));
      const sig = signSvixWebhook(config.clerkWebhookSigningSecret, svixId, svixTs, payloadStr);

      const okWhRes = await fetch(`http://127.0.0.1:${whPort}/api/v1/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': svixId,
          'svix-timestamp': svixTs,
          'svix-signature': sig,
        },
        body: payloadStr,
      });
      assert.strictEqual(okWhRes.status, 200);
      const okWhBody = (await okWhRes.json()) as any;
      assert.strictEqual(okWhBody.data.handled, true);
      assert.strictEqual(okWhBody.data.action, 'user_created_and_invitation_accepted');

      // Verify MongoDB user + role assignment + invitation status
      const createdUser = await UserModel.findOne({ clerkUserId: newClerkUserId });
      assert.ok(createdUser);
      const assign = await UserRoleAssignmentModel.findOne({ userId: createdUser._id }).populate('roleId');
      assert.strictEqual((assign?.roleId as any)?.key, ROLE_KEYS.HOSTEL_OWNER);
      const acceptedInv = await DelegationInvitationModel.findById(invId);
      assert.strictEqual(acceptedInv?.status, 'accepted');

      // 8. Duplicate webhook replay is idempotent
      const dupWhRes = await fetch(`http://127.0.0.1:${whPort}/api/v1/webhooks/clerk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': `msg_dup_${suffix}`,
          'svix-timestamp': svixTs,
          'svix-signature': signSvixWebhook(
            config.clerkWebhookSigningSecret,
            `msg_dup_${suffix}`,
            svixTs,
            payloadStr
          ),
        },
        body: payloadStr,
      });
      assert.strictEqual(dupWhRes.status, 200);

      // 9. Revoked invitation cannot be accepted
      const revInvCreate = await fetch(`http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations`, {
        method: 'POST',
        headers: pmHeaders,
        body: JSON.stringify({ email: revokedEmail, city: 'Bengaluru' }),
      });
      const revInvBody = (await revInvCreate.json()) as any;
      const revInvId = revInvBody.data.invitation.id;
      createdInvIds.push(new Types.ObjectId(revInvId));

      const revokeRes = await fetch(
        `http://127.0.0.1:${pmPort}/api/v1/delegation/owners/invitations/${revInvId}`,
        { method: 'DELETE', headers: pmHeaders }
      );
      assert.strictEqual(revokeRes.status, 200);
      const revCheck = await DelegationInvitationModel.findById(revInvId);
      assert.strictEqual(revCheck?.status, 'revoked');
    } finally {
      pmServer.close();
      webhookServer.close();
    }
  });

  it('Warden Clerk invitations enforce owned-property scope and allow revoke', async () => {
    const ownerApp = createAuthApp(ownerUser.clerkUserId);
    const server = ownerApp.listen(0);
    await new Promise((r) => server.once('listening', r));
    const port = (server.address() as any).port;
    const headers = {
      'Content-Type': 'application/json',
      'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
    };

    try {
      // Foreign property rejected (403)
      const foreignRes = await fetch(`http://127.0.0.1:${port}/api/v1/delegation/wardens/invitations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: `warden.foreign.${suffix}@example.com`,
          propertyIds: [mumbaiProp._id.toString()],
        }),
      });
      assert.strictEqual(foreignRes.status, 403);

      // Owned property succeeds (201)
      const okRes = await fetch(`http://127.0.0.1:${port}/api/v1/delegation/wardens/invitations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: `warden.ok.${suffix}@example.com`,
          propertyIds: [blrProp._id.toString()],
        }),
      });
      assert.strictEqual(okRes.status, 201);
      const okBody = (await okRes.json()) as any;
      const invId = okBody.data.invitation.id;
      createdInvIds.push(new Types.ObjectId(invId));

      // List & Revoke
      const listRes = await fetch(`http://127.0.0.1:${port}/api/v1/delegation/wardens/invitations`, {
        headers,
      });
      assert.strictEqual(listRes.status, 200);
      const listBody = (await listRes.json()) as any;
      assert.ok(listBody.data.invitations.some((i: any) => i.id === invId));

      const delRes = await fetch(
        `http://127.0.0.1:${port}/api/v1/delegation/wardens/invitations/${invId}`,
        { method: 'DELETE', headers }
      );
      assert.strictEqual(delRes.status, 200);
    } finally {
      server.close();
    }
  });

  it('Mandatory audit failure aborts role assignment instead of silently succeeding', async () => {
    const originalCreate = AuditLogModel.create.bind(AuditLogModel);
    (AuditLogModel as any).create = async () => {
      throw new Error('Simulated audit persistence failure');
    };

    try {
      const pmCtx = {
        internalUserId: pmUser._id.toString(),
        clerkUserId: pmUser.clerkUserId,
        email: pmUser.email,
        displayName: pmUser.displayName,
        userStatus: 'active' as const,
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          assignmentId: 'pm_assign',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager',
          scopeType: 'assigned_city' as const,
          scopeIds: ['Bengaluru'],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      await assert.rejects(
        DelegationService.assignHostelOwner(pmCtx, {
          userId: studentUser._id.toString(),
          city: 'Bengaluru',
        }),
        /Simulated audit persistence failure/
      );
    } finally {
      (AuditLogModel as any).create = originalCreate;
    }
  });
});
