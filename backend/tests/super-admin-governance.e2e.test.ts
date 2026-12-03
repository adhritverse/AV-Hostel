import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express, { Request, Response, NextFunction } from 'express';
import mongoose, { ClientSession, Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
} from '../src/database/models/access-control';
import { UserModel } from '../src/database/models/users/User';
import { PropertyModel } from '../src/database/models/properties/Property';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { CityModel } from '../src/database/models/cities/City';
import { AdminDashboardService } from '../src/modules/admin/services/admin-dashboard.service';
import {
  AdminUserService,
  SelfSuspensionError,
} from '../src/modules/admin/services/admin-user.service';
import { PlatformManagerService } from '../src/modules/admin/services/platform-manager.service';
import { OwnerProfileService } from '../src/modules/owners/services/owner-profile.service';
import { setOwnerAssetVerifierForTesting } from '../src/modules/owners/validation/owner-kyc.validator';
import {
  PropertyService,
  PropertyNotFoundError,
} from '../src/modules/properties/services/property.service';
import { AuditService } from '../src/modules/audit/services/audit.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

function createTestApp(ctx: UserAuthorizationContext) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.auth = { userId: ctx.userId, sessionId: 'sess_test', claims: { email_verified: true } };
    req.userContext = ctx;
    next();
  });
  app.use('/api/v1', apiRouter);
  app.use(errorHandler);
  return app;
}

async function requestJson(
  app: express.Express,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: any }> {
  const server = app.listen(0);
  const address = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  } finally {
    server.close();
  }
}

describe('Functionality 06: Super Admin Governance & Oversight E2E Suite', () => {
  const runTag = new Types.ObjectId().toString().slice(-8);
  const superAdminId = new Types.ObjectId();
  const pmUserId = new Types.ObjectId();
  const ownerAId = new Types.ObjectId();
  const ownerBId = new Types.ObjectId();
  const studentId = new Types.ObjectId();
  const createdUserIds: Types.ObjectId[] = [
    superAdminId,
    pmUserId,
    ownerAId,
    ownerBId,
    studentId,
  ];
  const createdPropIds: Types.ObjectId[] = [];
  const createdCityIds: Types.ObjectId[] = [];

  const saCtx: UserAuthorizationContext = {
    userId: `clerk_sa_f6_${runTag}`,
    clerkUserId: `clerk_sa_f6_${runTag}`,
    internalUserId: superAdminId.toString(),
    email: `sa.f6.${runTag}@example.com`,
    displayName: 'F6 Super Admin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.SUPER_ADMIN,
      scopeType: 'platform_all',
      scopeIds: [],
    },
    permissions: [],
  };

  const pmCtx: UserAuthorizationContext = {
    userId: `clerk_pm_f6_${runTag}`,
    clerkUserId: `clerk_pm_f6_${runTag}`,
    internalUserId: pmUserId.toString(),
    email: `pm.f6.${runTag}@example.com`,
    displayName: 'F6 PM',
    userStatus: 'active',
    activeRole: ROLE_KEYS.PLATFORM_MANAGER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
      scopeIds: ['Bengaluru'],
    },
    permissions: [],
  };

  const ownerBCtx: UserAuthorizationContext = {
    userId: `clerk_ob_f6_${runTag}`,
    clerkUserId: `clerk_ob_f6_${runTag}`,
    internalUserId: ownerBId.toString(),
    email: `ob.f6.${runTag}@example.com`,
    displayName: 'Owner B',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
      scopeIds: [],
    },
    permissions: [],
  };

  const studentCtx: UserAuthorizationContext = {
    userId: `clerk_st_f6_${runTag}`,
    clerkUserId: `clerk_st_f6_${runTag}`,
    internalUserId: studentId.toString(),
    email: `st.f6.${runTag}@example.com`,
    displayName: 'Student F6',
    userStatus: 'active',
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: {
      roleId: new Types.ObjectId().toString(),
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      scopeType: 'own_record',
      scopeIds: [],
    },
    permissions: [],
  };

  before(async () => {
    setRequiredTransactionRunnerForTesting(async (op) => op(undefined as unknown as ClientSession));
    setOwnerAssetVerifierForTesting(async (_assetId, ownerId) => ({
      exists: true,
      deleted: false,
      ownerUserId: ownerId,
    }));
    await connectDatabase();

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

    const cityDoc = await CityModel.findOneAndUpdate(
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
    if (cityDoc) createdCityIds.push(cityDoc._id as Types.ObjectId);

    await UserModel.create([
      {
        _id: superAdminId,
        clerkUserId: saCtx.clerkUserId!,
        email: saCtx.email,
        normalizedEmail: saCtx.email,
        displayName: 'F6 Super Admin',
        status: 'active',
      },
      {
        _id: pmUserId,
        clerkUserId: pmCtx.clerkUserId!,
        email: pmCtx.email,
        normalizedEmail: pmCtx.email,
        displayName: 'F6 PM',
        status: 'active',
      },
      {
        _id: ownerAId,
        clerkUserId: `clerk_oa_f6_${runTag}`,
        email: `oa.f6.${runTag}@example.com`,
        normalizedEmail: `oa.f6.${runTag}@example.com`,
        displayName: 'Owner A',
        status: 'active',
      },
      {
        _id: ownerBId,
        clerkUserId: ownerBCtx.clerkUserId!,
        email: ownerBCtx.email,
        normalizedEmail: ownerBCtx.email,
        displayName: 'Owner B',
        status: 'active',
      },
      {
        _id: studentId,
        clerkUserId: studentCtx.clerkUserId!,
        email: studentCtx.email,
        normalizedEmail: studentCtx.email,
        displayName: 'Student F6',
        status: 'active',
      },
    ]);

    const [saRole, pmRole, ownerRole, studentRole] = await Promise.all([
      RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }).lean(),
      RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER }).lean(),
      RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }).lean(),
      RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT }).lean(),
    ]);

    await UserRoleAssignmentModel.create([
      {
        userId: superAdminId,
        roleId: saRole!._id,
        scopeType: 'platform_all',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: pmUserId,
        roleId: pmRole!._id,
        scopeType: 'assigned_city',
        scopeIds: ['Bengaluru'],
        isActive: true,
      },
      {
        userId: ownerAId,
        roleId: ownerRole!._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: ownerBId,
        roleId: ownerRole!._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: studentId,
        roleId: studentRole!._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
    ]);
  });

  after(async () => {
    setOwnerAssetVerifierForTesting(null);
    setRequiredTransactionRunnerForTesting(null);
    await Promise.all([
      PropertyModel.deleteMany({ _id: { $in: createdPropIds } }),
      OwnerProfileModel.deleteMany({ userId: { $in: createdUserIds } }),
      PermissionGrantModel.deleteMany({ grantedBy: { $in: createdUserIds } }),
      UserRoleAssignmentModel.deleteMany({ userId: { $in: createdUserIds } }),
      UserModel.deleteMany({ _id: { $in: createdUserIds } }),
      AuditLogModel.deleteMany({ actorId: { $in: createdUserIds } }),
    ]);
    await mongoose.disconnect();
  });

  it('enforces strict role separation on Super Admin governance endpoints and rejects profile role-escalation', async () => {
    const saApp = createTestApp(saCtx);
    const pmApp = createTestApp(pmCtx);
    const ownerApp = createTestApp(ownerBCtx);
    const studentApp = createTestApp(studentCtx);

    const saDash = await requestJson(saApp, 'GET', '/api/v1/admin/dashboard');
    assert.strictEqual(saDash.status, 200);
    assert.ok(saDash.json.data.kpis.users.total >= 5);

    for (const app of [pmApp, ownerApp, studentApp]) {
      const res = await requestJson(app, 'GET', '/api/v1/admin/dashboard');
      assert.strictEqual(res.status, 403);
      const usersRes = await requestJson(app, 'GET', '/api/v1/admin/users');
      assert.strictEqual(usersRes.status, 403);
    }

    // Reject roleKey in PATCH /api/v1/admin/users/:id (no silent role change on profile edit)
    const escalateRes = await requestJson(saApp, 'PATCH', `/api/v1/admin/users/${studentId}`, {
      displayName: 'Student Updated',
      roleKey: ROLE_KEYS.SUPER_ADMIN,
    });
    assert.strictEqual(escalateRes.status, 400);

    // Ordinary user cannot read /api/v1/audit-logs
    const auditDenied = await requestJson(studentApp, 'GET', '/api/v1/audit-logs');
    assert.strictEqual(auditDenied.status, 403);

    // Audit logs are immutable (no PUT/PATCH/DELETE endpoint)
    const auditMutate = await requestJson(saApp, 'DELETE', `/api/v1/audit-logs/${new Types.ObjectId()}`);
    assert.strictEqual(auditMutate.status, 404);
  });

  it('supports user governance: suspension, reactivation, self/last-Super-Admin protection, duplicate email guard, and audit logging', async () => {
    // Suspend and reactivate student with reason + audit log
    const suspended = await AdminUserService.updateUserStatus(
      studentId.toString(),
      'suspended',
      saCtx,
      'Policy violation'
    );
    assert.strictEqual(suspended.status, 'suspended');

    const reactivated = await AdminUserService.updateUserStatus(
      studentId.toString(),
      'active',
      saCtx,
      'Appeal approved'
    );
    assert.strictEqual(reactivated.status, 'active');

    // Self-suspension blocked
    await assert.rejects(
      () => AdminUserService.updateUserStatus(superAdminId.toString(), 'suspended', saCtx),
      SelfSuspensionError
    );

    // Last active Super Admin protection: even if another SA caller existed, if target is the last active SA, block
    const otherSaId = new Types.ObjectId();
    const otherSaCtx: UserAuthorizationContext = {
      ...saCtx,
      userId: `clerk_other_sa_${runTag}`,
      clerkUserId: `clerk_other_sa_${runTag}`,
      internalUserId: otherSaId.toString(),
    };
    const otherSaCount = await UserRoleAssignmentModel.countDocuments({
      roleId: (await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }).lean())!._id,
      isActive: true,
      userId: { $ne: superAdminId },
    });
    if (otherSaCount === 0) {
      await assert.rejects(
        () => AdminUserService.updateUserStatus(superAdminId.toString(), 'suspended', otherSaCtx),
        /last remaining active Super Admin/
      );
      await assert.rejects(
        () => AdminUserService.removeRole(superAdminId.toString(), ROLE_KEYS.SUPER_ADMIN, otherSaCtx),
        /last remaining active Super Admin/
      );
    }

    // Duplicate normalized email rejected on provisionUser
    await assert.rejects(
      () =>
        AdminUserService.provisionUser(
          {
            email: studentCtx.email.toUpperCase(),
            displayName: 'Duplicate Email User',
            roleKey: ROLE_KEYS.STUDENT_TENANT,
            scopeIds: [],
          },
          saCtx
        ),
      /already exists/i
    );

    const details = await AdminUserService.getUserWithRoles(ownerAId.toString());
    assert.ok(details.relatedSummary !== undefined);

    // Concurrent role assignments do not duplicate UserRoleAssignment
    await Promise.all([
      AdminUserService.assignRole(studentId.toString(), ROLE_KEYS.STUDENT_TENANT, 'own_record', [], saCtx),
      AdminUserService.assignRole(studentId.toString(), ROLE_KEYS.STUDENT_TENANT, 'own_record', [], saCtx),
    ]);
    assert.strictEqual(await UserRoleAssignmentModel.countDocuments({ userId: studentId }), 1);

    const auditLogs = await AuditLogModel.find({ entityId: studentId.toString() }).lean();
    const actions = new Set(auditLogs.map((l) => l.action));
    assert.ok(actions.has('admin.user.suspended'));
    assert.ok(actions.has('admin.user.reactivated'));
  });

  it('governs Platform Managers with audit logs and blocks PM from modifying Super Admin', async () => {
    const updatedPm = await PlatformManagerService.updatePlatformManager(
      pmUserId.toString(),
      { status: 'suspended' },
      saCtx
    );
    assert.strictEqual(updatedPm.status, 'suspended');

    const reactivatedPm = await PlatformManagerService.updatePlatformManager(
      pmUserId.toString(),
      { status: 'active' },
      saCtx
    );
    assert.strictEqual(reactivatedPm.status, 'active');

    await assert.rejects(
      () =>
        PlatformManagerService.updatePlatformManager(
          superAdminId.toString(),
          { status: 'suspended' },
          saCtx
        ),
      /Cannot manage Super Admin/
    );

    const pmAudit = await AuditLogModel.find({
      actorId: superAdminId,
      entityId: pmUserId.toString(),
    })
      .select('action')
      .lean();
    const pmActions = new Set(pmAudit.map((a) => a.action));
    assert.ok(pmActions.has('platform_manager.suspended'));
    assert.ok(pmActions.has('platform_manager.reactivated'));
  });

  it('supports Super Admin Owner KYC review, platform-wide property filtering, ownership protection, and dashboard telemetry', async () => {
    const ownerProfile = await OwnerProfileModel.create({
      userId: ownerAId,
      businessName: `Owner A Hostels ${runTag}`,
      contact: {
        email: `oa.f6.${runTag}@example.com`,
        phone: '9876543210',
        address: '100 Governance Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      },
      verificationStatus: 'pending',
      documentRefs: [
        {
          assetId: `owner-kyc/${ownerAId.toString()}/doc1`,
          documentType: 'government_id',
          uploadedAt: new Date(),
        },
        {
          assetId: `owner-kyc/${ownerAId.toString()}/doc2`,
          documentType: 'business_registration',
          uploadedAt: new Date(),
        },
      ],
    });

    // Reject then approve Owner KYC as Super Admin
    const rejected = await OwnerProfileService.reviewOwnerKyc(
      ownerProfile._id.toString(),
      'rejected',
      'Blurry document scan',
      saCtx
    );
    assert.strictEqual(rejected.verificationStatus, 'rejected');

    const approved = await OwnerProfileService.reviewOwnerKyc(
      ownerProfile._id.toString(),
      'verified',
      'Verified by Super Admin',
      saCtx
    );
    assert.strictEqual(approved.verificationStatus, 'verified');

    // Create property for Owner A
    const propA = await PropertyModel.create({
      ownerId: ownerAId,
      name: `F6 Property ${runTag}`,
      slug: `f6-property-${runTag}`,
      address: '100 Governance Rd',
      locality: 'Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
      propertyType: 'hostel',
      genderCategory: 'coed',
      status: 'active',
      verificationStatus: 'verified',
      isDeleted: false,
    });
    createdPropIds.push(propA._id);

    // Owner B cannot access Owner A's property
    await assert.rejects(
      () => PropertyService.getPropertyById(propA._id.toString(), ownerBCtx),
      PropertyNotFoundError
    );

    // Super Admin can list with verificationStatus and creation date filters
    const listRes = await PropertyService.listProperties(saCtx, {
      page: 1,
      limit: 20,
      verificationStatus: 'verified',
      search: runTag,
      createdFrom: new Date(Date.now() - 86400000).toISOString(),
    });
    assert.ok(listRes.properties.some((p) => p.id === propA._id.toString()));

    // Property ownership cannot be changed via ordinary PATCH /api/v1/properties/:id
    const saApp = createTestApp(saCtx);
    const badOwnerPatch = await requestJson(
      saApp,
      'PATCH',
      `/api/v1/properties/${propA._id.toString()}`,
      { ownerId: ownerBId.toString() }
    );
    assert.strictEqual(badOwnerPatch.status, 400);

    // Dashboard returns live telemetry including recentAdministrativeActivities & approvedOwnerKyc
    const dash = await AdminDashboardService.getDashboardData();
    assert.ok(typeof dash.approvedOwnerKyc === 'number' && dash.approvedOwnerKyc >= 1);
    assert.ok(Array.isArray(dash.recentAdministrativeActivities));
    assert.ok(dash.recentAdministrativeActivities!.length > 0);
  });
});
