import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose, { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { AccessControlService } from '../src/modules/access-control/services/access-control.service';
import { UserModel } from '../src/database/models/users/User';
import {
  PermissionGrantModel,
  RoleModel,
  UserRoleAssignmentModel,
} from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { NotificationModel } from '../src/database/models/notifications/Notification';
import { ROLE_KEYS } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

interface JsonResponse {
  status: number;
  body: any;
}

describe('Role Delegation — Backend Integration, Security & E2E Journeys', () => {
  const runSuffix = `del_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const superAdminId = new Types.ObjectId();
  const pmBlrId = new Types.ObjectId();
  const pmRestrictedId = new Types.ObjectId();
  const candidateOwnerId = new Types.ObjectId();
  const otherOwnerId = new Types.ObjectId();
  const candidateWardenId = new Types.ObjectId();
  const studentActorId = new Types.ObjectId();

  const blrPropertyId = new Types.ObjectId();
  const blrProperty2Id = new Types.ObjectId();
  const mumbaiPropertyId = new Types.ObjectId();

  const clerkIds = {
    superAdmin: `clerk_sa_${runSuffix}`,
    pmBlr: `clerk_pm_blr_${runSuffix}`,
    pmRestricted: `clerk_pm_rest_${runSuffix}`,
    candidateOwner: `clerk_cand_owner_${runSuffix}`,
    otherOwner: `clerk_other_owner_${runSuffix}`,
    candidateWarden: `clerk_cand_warden_${runSuffix}`,
    studentActor: `clerk_student_${runSuffix}`,
  };

  let createdUserIds: Types.ObjectId[] = [];
  let createdPropertyIds: Types.ObjectId[] = [];

  function createAuthApp(actingClerkId?: string) {
    const app = express();
    app.use(express.json());
    if (actingClerkId) {
      app.use((req, _res, next) => {
        req.auth = {
          userId: actingClerkId,
          sessionId: '',
          claims: {},
        };
        next();
      });
    }
    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  async function requestJson(
    app: express.Express,
    method: string,
    path: string,
    body?: unknown,
    activeRoleHeader?: string
  ): Promise<JsonResponse> {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const url = `http://127.0.0.1:${addr.port}${path}`;

    try {
      const headers: Record<string, string> = {
        Authorization: 'Bearer test_token',
      };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (activeRoleHeader) {
        headers['X-Active-Role'] = activeRoleHeader;
      }

      const res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      return { status: res.status, body: json };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    await connectDatabase();
    try {
      await AccessControlService.seedSystemRoles();
    } catch {
      // Ignore concurrent upsert race across parallel test workers on a fresh CI database
    }

    const roles = await RoleModel.find({});
    const roleMap = new Map(roles.map((r) => [r.key, r._id]));

    createdUserIds = [
      superAdminId,
      pmBlrId,
      pmRestrictedId,
      candidateOwnerId,
      otherOwnerId,
      candidateWardenId,
      studentActorId,
    ];
    createdPropertyIds = [blrPropertyId, blrProperty2Id, mumbaiPropertyId];

    await UserModel.create([
      {
        _id: superAdminId,
        clerkUserId: clerkIds.superAdmin,
        email: `sa.${runSuffix}@avhostel.test`,
        normalizedEmail: `sa.${runSuffix}@avhostel.test`,
        displayName: 'Test Super Admin',
        status: 'active',
      },
      {
        _id: pmBlrId,
        clerkUserId: clerkIds.pmBlr,
        email: `pm.blr.${runSuffix}@avhostel.test`,
        normalizedEmail: `pm.blr.${runSuffix}@avhostel.test`,
        displayName: 'Test PM Bengaluru',
        status: 'active',
      },
      {
        _id: pmRestrictedId,
        clerkUserId: clerkIds.pmRestricted,
        email: `pm.rest.${runSuffix}@avhostel.test`,
        normalizedEmail: `pm.rest.${runSuffix}@avhostel.test`,
        displayName: 'Test Restricted PM',
        status: 'active',
      },
      {
        _id: candidateOwnerId,
        clerkUserId: clerkIds.candidateOwner,
        email: `owner.cand.${runSuffix}@avhostel.test`,
        normalizedEmail: `owner.cand.${runSuffix}@avhostel.test`,
        displayName: 'User A Candidate',
        status: 'active',
      },
      {
        _id: otherOwnerId,
        clerkUserId: clerkIds.otherOwner,
        email: `owner.other.${runSuffix}@avhostel.test`,
        normalizedEmail: `owner.other.${runSuffix}@avhostel.test`,
        displayName: 'Other Owner Mumbai',
        status: 'active',
      },
      {
        _id: candidateWardenId,
        clerkUserId: clerkIds.candidateWarden,
        email: `warden.cand.${runSuffix}@avhostel.test`,
        normalizedEmail: `warden.cand.${runSuffix}@avhostel.test`,
        displayName: 'User B Warden Candidate',
        status: 'active',
      },
      {
        _id: studentActorId,
        clerkUserId: clerkIds.studentActor,
        email: `student.${runSuffix}@avhostel.test`,
        normalizedEmail: `student.${runSuffix}@avhostel.test`,
        displayName: 'Regular Student Actor',
        status: 'active',
      },
    ]);

    const pmBlrAssign = await UserRoleAssignmentModel.create({
      userId: pmBlrId,
      roleId: roleMap.get(ROLE_KEYS.PLATFORM_MANAGER)!,
      scopeType: 'assigned_city',
      scopeIds: ['Bengaluru'],
      isActive: true,
    });
    await PermissionGrantModel.create([
      {
        roleAssignmentId: pmBlrAssign._id,
        permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
        effect: 'allow',
        grantedBy: superAdminId,
      },
      {
        roleAssignmentId: pmBlrAssign._id,
        permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
        effect: 'allow',
        grantedBy: superAdminId,
      },
    ]);

    const pmRestAssign = await UserRoleAssignmentModel.create({
      userId: pmRestrictedId,
      roleId: roleMap.get(ROLE_KEYS.PLATFORM_MANAGER)!,
      scopeType: 'assigned_city',
      scopeIds: ['Bengaluru'],
      isActive: true,
    });
    await PermissionGrantModel.create({
      roleAssignmentId: pmRestAssign._id,
      permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
      effect: 'allow',
      grantedBy: superAdminId,
    });

    await UserRoleAssignmentModel.create([
      {
        userId: superAdminId,
        roleId: roleMap.get(ROLE_KEYS.SUPER_ADMIN)!,
        scopeType: 'platform_all',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: candidateOwnerId,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: otherOwnerId,
        roleId: roleMap.get(ROLE_KEYS.HOSTEL_OWNER)!,
        scopeType: 'owned_property',
        scopeIds: [mumbaiPropertyId.toString()],
        isActive: true,
      },
      {
        userId: candidateWardenId,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: studentActorId,
        roleId: roleMap.get(ROLE_KEYS.STUDENT_TENANT)!,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ]);

    await OwnerProfileModel.create({
      userId: otherOwnerId,
      businessName: 'Mumbai Estates',
      contact: { city: 'Mumbai', email: `owner.other.${runSuffix}@avhostel.test` },
      verificationStatus: 'verified',
      documentRefs: [],
    });

    await PropertyModel.create([
      {
        _id: blrPropertyId,
        ownerId: otherOwnerId,
        name: `Blr Hostel One ${runSuffix}`,
        slug: `blr-hostel-1-${runSuffix}`,
        address: '100 Feet Road, Indiranagar',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
      },
      {
        _id: blrProperty2Id,
        ownerId: candidateOwnerId,
        name: `Blr Hostel Two ${runSuffix}`,
        slug: `blr-hostel-2-${runSuffix}`,
        address: '80 Feet Road, Koramangala',
        locality: 'Koramangala',
        city: 'Bengaluru',
        propertyType: 'hostel',
        genderCategory: 'boys',
        status: 'active',
        verificationStatus: 'verified',
      },
      {
        _id: mumbaiPropertyId,
        ownerId: otherOwnerId,
        name: `Mumbai Hostel ${runSuffix}`,
        slug: `mumbai-hostel-${runSuffix}`,
        address: 'Linking Road, Bandra',
        locality: 'Bandra',
        city: 'Mumbai',
        propertyType: 'hostel',
        genderCategory: 'coed',
        status: 'active',
        verificationStatus: 'verified',
      },
    ]);
  });

  after(async () => {
    setRequiredTransactionRunnerForTesting(null);
    const assignments = await UserRoleAssignmentModel.find({
      userId: { $in: createdUserIds },
    }).select('_id');
    const assignmentIds = assignments.map((a) => a._id);
    await PermissionGrantModel.deleteMany({ roleAssignmentId: { $in: assignmentIds } });
    await UserRoleAssignmentModel.deleteMany({ userId: { $in: createdUserIds } });
    await OwnerProfileModel.deleteMany({ userId: { $in: createdUserIds } });
    await PropertyModel.deleteMany({ _id: { $in: createdPropertyIds } });
    await AuditLogModel.deleteMany({
      $or: [
        { actorId: { $in: createdUserIds } },
        { entityId: { $in: createdUserIds.map((id) => id.toString()) } },
      ],
    });
    await NotificationModel.deleteMany({ recipientUserId: { $in: createdUserIds } });
    await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  });

  describe('E2E 1 & 3: Platform Manager -> Assign Hostel Owner + Security Boundaries', () => {
    it('prevents Super Admin/Platform Manager candidates from being leaked or promoted by PM', async () => {
      const app = createAuthApp(clerkIds.pmBlr);
      const res = await requestJson(
        app,
        'GET',
        `/api/v1/delegation/owners/candidates?search=${encodeURIComponent(runSuffix)}`,
        undefined,
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(res.status, 200);
      const ids = (res.body.data as any[]).map((c) => c.id);
      assert.ok(ids.includes(candidateOwnerId.toString()));
      assert.strictEqual(ids.includes(superAdminId.toString()), false);
      assert.strictEqual(ids.includes(pmBlrId.toString()), false);
    });

    it('rejects PM lacking explicit owner.onboarding.manage grant (403)', async () => {
      const app = createAuthApp(clerkIds.pmRestricted);
      const res = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/owners',
        { userId: candidateOwnerId.toString(), city: 'Bengaluru' },
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(res.status, 403);
    });

    it('rejects cross-city Hostel Owner assignment and cross-city property linking (403)', async () => {
      const app = createAuthApp(clerkIds.pmBlr);
      const resCity = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/owners',
        { userId: candidateOwnerId.toString(), city: 'Mumbai' },
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(resCity.status, 403);
      assert.strictEqual(resCity.body.error.code, 'SCOPE_MISMATCH');

      const resForeignProp = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/owners',
        {
          userId: candidateOwnerId.toString(),
          city: 'Bengaluru',
          propertyId: mumbaiPropertyId.toString(),
        },
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(resForeignProp.status, 403);
    });

    it('rejects privilege escalation attempt targeting Super Admin account (403)', async () => {
      const app = createAuthApp(clerkIds.pmBlr);
      const res = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/owners',
        { userId: superAdminId.toString(), city: 'Bengaluru' },
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(res.status, 403);
    });

    it('assigns User A as Hostel Owner in Bengaluru with property association, persists DB, audit, notification, and enables owner access', async () => {
      const app = createAuthApp(clerkIds.pmBlr);
      const res = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/owners',
        {
          userId: candidateOwnerId.toString(),
          city: 'Bengaluru',
          propertyId: blrPropertyId.toString(),
          businessName: `User A Hostels ${runSuffix}`,
          reason: 'Verified owner partner in Indiranagar',
        },
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.data.owner.roleKey, ROLE_KEYS.HOSTEL_OWNER);
      assert.strictEqual(res.body.data.owner.ownerProfile.city, 'Bengaluru');

      // Verify property ownership updated & Audit/Notification created
      const updatedProp = await PropertyModel.findById(blrPropertyId).lean();
      assert.strictEqual(updatedProp?.ownerId.toString(), candidateOwnerId.toString());

      const audit = await AuditLogModel.findOne({
        action: 'delegation.hostel_owner.assigned',
        entityId: candidateOwnerId.toString(),
      }).lean();
      assert.ok(audit);

      const notif = await NotificationModel.findOne({
        recipientUserId: candidateOwnerId,
        title: 'Hostel Owner Role Assigned',
      }).lean();
      assert.ok(notif);

      // Verify PM directory lists newly assigned owner strictly in Bengaluru
      const dirRes = await requestJson(
        app,
        'GET',
        '/api/v1/delegation/owners',
        undefined,
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(dirRes.status, 200);
      const ownerIds = (dirRes.body.data.owners as any[]).map((o) => o.userId);
      assert.ok(ownerIds.includes(candidateOwnerId.toString()));
      assert.strictEqual(ownerIds.includes(otherOwnerId.toString()), false);

      // Verify User A now authenticates & authorizes as Hostel Owner via /api/v1/me and /api/v1/properties
      const userAApp = createAuthApp(clerkIds.candidateOwner);
      const propsRes = await requestJson(
        userAApp,
        'GET',
        '/api/v1/properties',
        undefined,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(propsRes.status, 200);
      const propIds = (propsRes.body.data as any[]).map((p) => p.id);
      assert.ok(propIds.includes(blrPropertyId.toString()));
      assert.ok(propIds.includes(blrProperty2Id.toString()));
      assert.strictEqual(propIds.includes(mumbaiPropertyId.toString()), false);
    });
  });

  describe('E2E 2 & 4: Hostel Owner -> Assign Hostel Warden + Property Scope Isolation', () => {
    it('rejects assigning a warden to a property not owned by caller (403)', async () => {
      const app = createAuthApp(clerkIds.candidateOwner);
      const res = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/wardens',
        {
          userId: candidateWardenId.toString(),
          propertyIds: [mumbaiPropertyId.toString()],
        },
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.error.code, 'SCOPE_MISMATCH');
    });

    it('rejects assigning Super Admin / Platform Manager / Owner as Hostel Warden (403)', async () => {
      const app = createAuthApp(clerkIds.candidateOwner);
      const res = await requestJson(
        app,
        'POST',
        '/api/v1/delegation/wardens',
        {
          userId: pmBlrId.toString(),
          propertyIds: [blrPropertyId.toString()],
        },
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(res.status, 403);
    });

    it('assigns User B as Hostel Warden scoped to Blr Property 1, then enforces property isolation for Warden B', async () => {
      const ownerApp = createAuthApp(clerkIds.candidateOwner);
      const assignRes = await requestJson(
        ownerApp,
        'POST',
        '/api/v1/delegation/wardens',
        {
          email: `WARDEN.CAND.${runSuffix}@AVHOSTEL.TEST`,
          propertyIds: [blrPropertyId.toString()],
          reason: 'Head Warden Indiranagar',
        },
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(assignRes.status, 201);
      assert.strictEqual(assignRes.body.data.warden.roleKey, ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
      assert.deepStrictEqual(assignRes.body.data.warden.assignedPropertyIds, [
        blrPropertyId.toString(),
      ]);

      // Confirm Audit & Notification
      const audit = await AuditLogModel.findOne({
        action: 'delegation.warden.assigned',
        entityId: candidateWardenId.toString(),
      }).lean();
      assert.ok(audit);

      // Verify Warden B sees ONLY Blr Property 1 (NOT Blr Property 2 and NOT Mumbai Property)
      const wardenApp = createAuthApp(clerkIds.candidateWarden);
      const listProps = await requestJson(
        wardenApp,
        'GET',
        '/api/v1/properties',
        undefined,
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN
      );
      assert.strictEqual(listProps.status, 200);
      const visibleIds = (listProps.body.data as any[]).map((p) => p.id);
      assert.deepStrictEqual(visibleIds, [blrPropertyId.toString()]);

      const allowedOps = await requestJson(
        wardenApp,
        'GET',
        `/api/v1/operations/dashboard?propertyId=${blrPropertyId.toString()}`,
        undefined,
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN
      );
      assert.strictEqual(allowedOps.status, 200);

      // Foreign hostel access blocked
      const foreignGet = await requestJson(
        wardenApp,
        'GET',
        `/api/v1/properties/${mumbaiPropertyId.toString()}`,
        undefined,
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN
      );
      assert.ok(foreignGet.status === 403 || foreignGet.status === 404);
    });

    it('prevents a different Hostel Owner from hijacking or revoking User A’s warden (403)', async () => {
      const foreignOwnerApp = createAuthApp(clerkIds.otherOwner);
      const hijackRes = await requestJson(
        foreignOwnerApp,
        'PATCH',
        `/api/v1/delegation/wardens/${candidateWardenId.toString()}`,
        { propertyIds: [mumbaiPropertyId.toString()] },
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(hijackRes.status, 403);

      const deleteRes = await requestJson(
        foreignOwnerApp,
        'DELETE',
        `/api/v1/delegation/wardens/${candidateWardenId.toString()}`,
        undefined,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(deleteRes.status, 403);
    });

    it('allows Owner A to update warden hostels and later revoke warden access cleanly', async () => {
      const ownerApp = createAuthApp(clerkIds.candidateOwner);
      const patchRes = await requestJson(
        ownerApp,
        'PATCH',
        `/api/v1/delegation/wardens/${candidateWardenId.toString()}`,
        { propertyIds: [blrPropertyId.toString(), blrProperty2Id.toString()] },
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(patchRes.status, 200);
      assert.strictEqual(patchRes.body.data.warden.assignedPropertyIds.length, 2);

      const delRes = await requestJson(
        ownerApp,
        'DELETE',
        `/api/v1/delegation/wardens/${candidateWardenId.toString()}`,
        undefined,
        ROLE_KEYS.HOSTEL_OWNER
      );
      assert.strictEqual(delRes.status, 200);
      assert.strictEqual(delRes.body.data.revertedRoleKey, ROLE_KEYS.STUDENT_TENANT);

      // Verify Warden role revoked so accessing /properties as Warden now returns 403
      const wardenApp = createAuthApp(clerkIds.candidateWarden);
      const blockedRes = await requestJson(
        wardenApp,
        'GET',
        '/api/v1/properties',
        undefined,
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN
      );
      assert.strictEqual(blockedRes.status, 403);
    });

    it('denies unauthenticated or Student requests to delegation endpoints', async () => {
      const unauthApp = createAuthApp();
      const unauthRes = await requestJson(unauthApp, 'GET', '/api/v1/delegation/owners');
      assert.strictEqual(unauthRes.status, 401);

      const studentApp = createAuthApp(clerkIds.studentActor);
      const studentOwnerRes = await requestJson(
        studentApp,
        'GET',
        '/api/v1/delegation/owners',
        undefined,
        ROLE_KEYS.STUDENT_TENANT
      );
      assert.strictEqual(studentOwnerRes.status, 403);

      const studentWardenRes = await requestJson(
        studentApp,
        'GET',
        '/api/v1/delegation/wardens',
        undefined,
        ROLE_KEYS.STUDENT_TENANT
      );
      assert.strictEqual(studentWardenRes.status, 403);
    });
  });

  describe('E2E 5: Super Admin Existing Role Management Regression Verification', () => {
    it('keeps /api/v1/admin/users and /api/v1/admin/users/:id/roles fully functional and strictly Super Admin only', async () => {
      const saApp = createAuthApp(clerkIds.superAdmin);
      const listRes = await requestJson(
        saApp,
        'GET',
        `/api/v1/admin/users?search=${encodeURIComponent(runSuffix)}`,
        undefined,
        ROLE_KEYS.SUPER_ADMIN
      );
      assert.strictEqual(listRes.status, 200);
      assert.ok(Array.isArray(listRes.body.data));

      const pmApp = createAuthApp(clerkIds.pmBlr);
      const pmBlockedAdminRes = await requestJson(
        pmApp,
        'GET',
        '/api/v1/admin/users',
        undefined,
        ROLE_KEYS.PLATFORM_MANAGER
      );
      assert.strictEqual(pmBlockedAdminRes.status, 403);

      const assignViaAdmin = await requestJson(
        saApp,
        'POST',
        `/api/v1/admin/users/${studentActorId.toString()}/roles`,
        {
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          scopeType: 'assigned_property',
          scopeIds: [blrPropertyId.toString()],
        },
        ROLE_KEYS.SUPER_ADMIN
      );
      assert.strictEqual(assignViaAdmin.status, 200);
    });
  });
});
