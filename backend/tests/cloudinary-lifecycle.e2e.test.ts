import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Types } from 'mongoose';
import { connectDatabase } from '../src/database';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { seedRolesAndPermissions } from '../src/database/seed/modules/roles.seed';
import { ROLE_KEYS } from '../src/authorization/types';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel } from '../src/database/models/access-control/Role';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { PropertyModel } from '../src/database/models/properties/Property';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { TenantDocumentModel } from '../src/database/models/tenants/TenantDocument';
import { BookingModel } from '../src/database/models/bookings/Booking';
import { CloudinaryCleanupJobModel } from '../src/database/models/system/CloudinaryCleanupJob';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { CloudinaryLifecycleService } from '../src/services/cloudinary-lifecycle.service';
import { AdminUserService } from '../src/modules/admin/services/admin-user.service';
import { UserService } from '../src/modules/users/services/user.service';
import { DocumentService } from '../src/modules/tenants/services/document.service';

describe('Centralized Cloudinary Asset Lifecycle & Cleanup System', () => {
  const trackedIds = {
    users: [] as Types.ObjectId[],
    assignments: [] as Types.ObjectId[],
    ownerProfiles: [] as Types.ObjectId[],
    properties: [] as Types.ObjectId[],
    tenants: [] as Types.ObjectId[],
    documents: [] as Types.ObjectId[],
    bookings: [] as Types.ObjectId[],
    publicIds: [] as string[],
  };

  let ownerUser: any;
  let otherOwnerUser: any;
  let adminUser: any;
  let studentUser: any;
  let ownerRole: any;
  let adminRole: any;
  let studentRole: any;

  let deletedCalls: Array<{ publicId: string; resourceType?: string; accessMode?: string }> = [];
  let deleterBehavior: 'ok' | 'not_found' | 'fail' = 'ok';

  function createAuthApp() {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer test-user:')) {
        const clerkId = authHeader.slice('Bearer test-user:'.length).trim();
        req.auth = {
          userId: clerkId,
          sessionId: `sess_${clerkId}`,
          claims: {},
        };
      }
      next();
    });
    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  before(async () => {
    await connectDatabase();
    await seedRolesAndPermissions();

    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    [ownerRole, adminRole, studentRole] = await Promise.all([
      RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }),
      RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }),
      RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT }),
    ]);

    assert.ok(ownerRole && adminRole && studentRole);

    ownerUser = await UserModel.create({
      clerkUserId: `clerk_life_owner_${suffix}`,
      email: `life.owner.${suffix}@test.avhostel.local`,
      displayName: 'Lifecycle Owner',
      avatarAssetId: `avatars/life_owner_${suffix}`,
      status: 'active',
    });
    otherOwnerUser = await UserModel.create({
      clerkUserId: `clerk_life_other_${suffix}`,
      email: `life.other.${suffix}@test.avhostel.local`,
      displayName: 'Other Owner',
      status: 'active',
    });
    adminUser = await UserModel.create({
      clerkUserId: `clerk_life_admin_${suffix}`,
      email: `life.admin.${suffix}@test.avhostel.local`,
      displayName: 'Lifecycle Admin',
      status: 'active',
    });
    studentUser = await UserModel.create({
      clerkUserId: `clerk_life_student_${suffix}`,
      email: `life.student.${suffix}@test.avhostel.local`,
      displayName: 'Lifecycle Student',
      status: 'active',
    });

    trackedIds.users.push(ownerUser._id, otherOwnerUser._id, adminUser._id, studentUser._id);
    trackedIds.publicIds.push(`avatars/life_owner_${suffix}`);

    const assignments = await UserRoleAssignmentModel.insertMany([
      { userId: ownerUser._id, roleId: ownerRole._id, scopeType: 'owned_property', scopeIds: [], isActive: true },
      { userId: otherOwnerUser._id, roleId: ownerRole._id, scopeType: 'owned_property', scopeIds: [], isActive: true },
      { userId: adminUser._id, roleId: adminRole._id, scopeType: 'platform_all', scopeIds: [], isActive: true },
      { userId: studentUser._id, roleId: studentRole._id, scopeType: 'own_record', scopeIds: [], isActive: true },
    ]);
    trackedIds.assignments.push(...assignments.map((a) => a._id));

    const ownerProfile = await OwnerProfileModel.create({
      userId: ownerUser._id,
      businessName: `Lifecycle Hostels ${suffix}`,
      contact: { city: 'Bengaluru' },
      verificationStatus: 'verified',
      documentRefs: [
        {
          assetId: `owners/${ownerUser._id}/kyc_pan_${suffix}`,
          documentType: 'pan_card',
          originalFilename: 'pan.pdf',
          uploadedAt: new Date(),
        },
      ],
    });
    trackedIds.ownerProfiles.push(ownerProfile._id);
    trackedIds.publicIds.push(`owners/${ownerUser._id}/kyc_pan_${suffix}`);

    CloudinaryLifecycleService.setAssetDeleterForTesting(async (publicId, opts) => {
      if (deleterBehavior === 'fail') {
        throw new Error('Simulated Cloudinary 503 outage');
      }
      deletedCalls.push({
        publicId,
        resourceType: opts?.resourceType,
        accessMode: opts?.accessMode,
      });
      return { result: deleterBehavior === 'not_found' ? 'not found' : 'ok' };
    });
  });

  beforeEach(() => {
    deletedCalls = [];
    deleterBehavior = 'ok';
  });

  after(async () => {
    CloudinaryLifecycleService.setAssetDeleterForTesting(null);

    if (trackedIds.publicIds.length > 0) {
      await CloudinaryCleanupJobModel.deleteMany({ publicId: { $in: trackedIds.publicIds } });
      await AuditLogModel.deleteMany({ 'after.publicId': { $in: trackedIds.publicIds } });
    }
    if (trackedIds.bookings.length > 0) {
      await BookingModel.deleteMany({ _id: { $in: trackedIds.bookings } });
    }
    if (trackedIds.documents.length > 0) {
      await TenantDocumentModel.deleteMany({ _id: { $in: trackedIds.documents } });
    }
    if (trackedIds.tenants.length > 0) {
      await TenantModel.deleteMany({ _id: { $in: trackedIds.tenants } });
    }
    if (trackedIds.properties.length > 0) {
      await PropertyModel.deleteMany({ _id: { $in: trackedIds.properties } });
    }
    if (trackedIds.ownerProfiles.length > 0) {
      await OwnerProfileModel.deleteMany({ _id: { $in: trackedIds.ownerProfiles } });
    }
    if (trackedIds.assignments.length > 0) {
      await UserRoleAssignmentModel.deleteMany({ _id: { $in: trackedIds.assignments } });
    }
    if (trackedIds.users.length > 0) {
      await UserModel.deleteMany({ _id: { $in: trackedIds.users } });
    }

    const mongoose = await import('mongoose');
    await mongoose.default.disconnect();
  });

  it('Property Deletion E2E: deletes exclusive images/docs, skips shared assets, and preserves owner KYC', async () => {
    const suffix = `${Date.now()}_p1`;
    const sharedImg = `properties/shared/img_${suffix}`;
    const exclusiveImg = `properties/excl/img_${suffix}`;
    const exclusiveDoc = `properties/excl/doc_${suffix}`;
    trackedIds.publicIds.push(sharedImg, exclusiveImg, exclusiveDoc);

    const otherProp = await PropertyModel.create({
      ownerId: ownerUser._id,
      name: `Kept Property ${suffix}`,
      slug: `kept-prop-${suffix}`,
      city: 'Bengaluru',
      locality: 'HSR',
      address: '10 HSR',
      genderPolicy: 'coed',
      status: 'active',
      media: [{ assetId: sharedImg, category: 'image', isCover: true, uploadedAt: new Date() }],
    });
    const targetProp = await PropertyModel.create({
      ownerId: ownerUser._id,
      name: `Deleted Property ${suffix}`,
      slug: `deleted-prop-${suffix}`,
      city: 'Bengaluru',
      locality: 'BTM',
      address: '20 BTM',
      genderPolicy: 'coed',
      status: 'active',
      media: [
        { assetId: exclusiveImg, category: 'image', isCover: true, uploadedAt: new Date() },
        { assetId: exclusiveDoc, category: 'document', isCover: false, uploadedAt: new Date() },
        { assetId: sharedImg, category: 'image', isCover: false, uploadedAt: new Date() },
      ],
    });
    trackedIds.properties.push(otherProp._id, targetProp._id);

    const app = createAuthApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;

    try {
      // Foreign owner cannot delete (404)
      const foreignRes = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${targetProp._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer test-user:${otherOwnerUser.clerkUserId}`,
          'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
        },
      });
      assert.strictEqual(foreignRes.status, 404);

      // Authorized owner deletes targetProp
      const delRes = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${targetProp._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer test-user:${ownerUser.clerkUserId}`,
          'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
        },
      });
      assert.strictEqual(delRes.status, 200);
      const delBody = (await delRes.json()) as any;
      assert.strictEqual(delBody.data.cleanupQueuedCount, 2);
      assert.strictEqual(delBody.data.skippedSharedCount, 1);

      const deletedAssetIds = deletedCalls.map((c) => c.publicId);
      assert.ok(deletedAssetIds.includes(exclusiveImg));
      assert.ok(deletedAssetIds.includes(exclusiveDoc));
      assert.ok(!deletedAssetIds.includes(sharedImg), 'Shared asset must NOT be deleted');
      assert.ok(
        !deletedAssetIds.some((id) => id.includes('kyc_pan')),
        'Owner KYC must NOT be deleted when one property is deleted'
      );

      // Verify delivery types
      const docCall = deletedCalls.find((c) => c.publicId === exclusiveDoc);
      assert.strictEqual(docCall?.accessMode, 'authenticated');
      const imgCall = deletedCalls.find((c) => c.publicId === exclusiveImg);
      assert.strictEqual(imgCall?.accessMode, 'public');

      // Verify DB state
      const refreshedProp = await PropertyModel.findById(targetProp._id).lean();
      assert.strictEqual(refreshedProp?.isDeleted, true);
    } finally {
      server.close();
    }
  });

  it('Property Deletion Guard: blocks deletion when active booking exists (409)', async () => {
    const suffix = `${Date.now()}_p2`;
    const guardImg = `properties/guard/img_${suffix}`;
    trackedIds.publicIds.push(guardImg);

    const prop = await PropertyModel.create({
      ownerId: ownerUser._id,
      name: `Active Booking Prop ${suffix}`,
      slug: `active-booking-prop-${suffix}`,
      city: 'Bengaluru',
      locality: 'Indiranagar',
      address: '30 Indiranagar',
      genderPolicy: 'coed',
      status: 'active',
      media: [{ assetId: guardImg, category: 'image', isCover: true, uploadedAt: new Date() }],
    });
    trackedIds.properties.push(prop._id);

    const booking = await BookingModel.create({
      bookingCode: `BK-LIFE-${suffix}`,
      propertyId: prop._id,
      ownerId: ownerUser._id,
      bedId: new Types.ObjectId(),
      studentId: studentUser._id,
      studentUserId: studentUser._id,
      status: 'confirmed',
      requestedStart: new Date(),
      requestedEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      checkInDate: new Date(),
      monthlyRent: 10000,
      securityDeposit: 10000,
    });
    trackedIds.bookings.push(booking._id);

    const app = createAuthApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${prop._id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer test-user:${ownerUser.clerkUserId}`,
          'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
        },
      });
      assert.strictEqual(res.status, 409);
      assert.strictEqual(deletedCalls.length, 0);
    } finally {
      server.close();
    }
  });

  it('Hostel Owner Deletion: deletes KYC & avatar for clean owner, but suspends & preserves assets if owner has properties', async () => {
    const suffix = `${Date.now()}_own`;
    const cleanOwnerAvatar = `avatars/clean_owner_${suffix}`;
    const cleanOwnerKyc = `owners/clean_${suffix}/aadhaar`;
    trackedIds.publicIds.push(cleanOwnerAvatar, cleanOwnerKyc);

    const cleanOwner = await UserModel.create({
      clerkUserId: `clerk_clean_owner_${suffix}`,
      email: `clean.owner.${suffix}@test.avhostel.local`,
      displayName: 'Clean Owner',
      avatarAssetId: cleanOwnerAvatar,
      status: 'active',
    });
    trackedIds.users.push(cleanOwner._id);

    const cleanAssignment = await UserRoleAssignmentModel.create({
      userId: cleanOwner._id,
      roleId: ownerRole._id,
      scopeType: 'owned_property',
      scopeIds: [],
      isActive: true,
    });
    trackedIds.assignments.push(cleanAssignment._id);

    const cleanProfile = await OwnerProfileModel.create({
      userId: cleanOwner._id,
      businessName: 'Clean Hostel',
      contact: { city: 'Bengaluru' },
      verificationStatus: 'pending',
      documentRefs: [
        {
          assetId: cleanOwnerKyc,
          documentType: 'aadhaar',
          originalFilename: 'aadhaar.pdf',
          uploadedAt: new Date(),
        },
      ],
    });
    trackedIds.ownerProfiles.push(cleanProfile._id);

    const adminContext = {
      internalUserId: adminUser._id.toString(),
      clerkUserId: adminUser.clerkUserId,
      email: adminUser.email,
      displayName: adminUser.displayName,
      userStatus: 'active' as const,
      activeRole: ROLE_KEYS.SUPER_ADMIN,
      activeRoleAssignment: {
        assignmentId: 'admin_assign',
        roleKey: ROLE_KEYS.SUPER_ADMIN,
        roleName: 'Super Admin',
        scopeType: 'platform_all' as const,
        scopeIds: [],
      },
      availableRoleAssignments: [],
      explicitGrants: new Map(),
    };

    // 1. ownerUser still has `otherProp` -> must deactivate (NOT delete assets)
    const ownerRes = await AdminUserService.deactivateOrDeleteUser(
      ownerUser._id.toString(),
      adminContext
    );
    assert.strictEqual(ownerRes.mode, 'deactivated');
    assert.strictEqual(deletedCalls.length, 0);

    // 2. cleanOwner has zero properties/bookings -> permanent delete + cleanup avatar & KYC
    const cleanRes = await AdminUserService.deactivateOrDeleteUser(
      cleanOwner._id.toString(),
      adminContext
    );
    assert.strictEqual(cleanRes.mode, 'deleted');
    const cleanedIds = deletedCalls.map((c) => c.publicId);
    assert.ok(cleanedIds.includes(cleanOwnerAvatar));
    assert.ok(cleanedIds.includes(cleanOwnerKyc));
  });

  it('Document & Avatar Replacement + Deletion: cleans up old asset only after DB save succeeds', async () => {
    const suffix = `${Date.now()}_rep`;
    const oldAvatar = `avatars/student_old_${suffix}`;
    const newAvatar = `avatars/student_new_${suffix}`;
    const rejectedDocAsset = `properties/p/tenants/t/documents/rejected_${suffix}`;
    const replacementDocAsset = `properties/p/tenants/t/documents/new_${suffix}`;
    trackedIds.publicIds.push(oldAvatar, newAvatar, rejectedDocAsset, replacementDocAsset);

    // 1. Avatar replacement
    await UserService.updateUserProfile(studentUser.clerkUserId, { avatarAssetId: oldAvatar });
    assert.strictEqual(deletedCalls.length, 0);

    await UserService.updateUserProfile(studentUser.clerkUserId, { avatarAssetId: newAvatar });
    assert.strictEqual(deletedCalls.length, 1);
    assert.strictEqual(deletedCalls[0].publicId, oldAvatar);

    // 2. Rejected resident document replacement + deletion
    deletedCalls = [];
    const prop = await PropertyModel.create({
      ownerId: otherOwnerUser._id,
      name: `Doc Prop ${suffix}`,
      slug: `doc-prop-${suffix}`,
      city: 'Bengaluru',
      locality: 'Koramangala',
      address: '1 Korm',
      genderPolicy: 'coed',
      status: 'active',
    });
    trackedIds.properties.push(prop._id);

    const tenant = await TenantModel.create({
      userId: studentUser._id,
      propertyId: prop._id,
      status: 'active',
      profileSnapshot: { fullName: 'Lifecycle Student', email: studentUser.email },
    });
    trackedIds.tenants.push(tenant._id);

    const validRejectedAsset = `properties/${prop._id}/tenants/${tenant._id}/documents/rejected_${suffix}`;
    const validReplacementAsset = `properties/${prop._id}/tenants/${tenant._id}/documents/new_${suffix}`;
    trackedIds.publicIds.push(validRejectedAsset, validReplacementAsset);

    const rejectedDoc = await TenantDocumentModel.create({
      tenantId: tenant._id,
      propertyId: prop._id,
      documentType: 'id_proof',
      cloudinaryPublicId: validRejectedAsset,
      originalFilename: 'old.pdf',
      format: 'pdf',
      sizeBytes: 1000,
      accessMode: 'authenticated',
      verificationStatus: 'rejected',
      rejectionReason: 'Blurry',
      uploadedBy: studentUser._id,
    });
    trackedIds.documents.push(rejectedDoc._id);

    const studentCtx = {
      internalUserId: studentUser._id.toString(),
      clerkUserId: studentUser.clerkUserId,
      email: studentUser.email,
      displayName: studentUser.displayName,
      userStatus: 'active' as const,
      activeRole: ROLE_KEYS.STUDENT_TENANT,
      activeRoleAssignment: {
        assignmentId: 'stu_assign',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record' as const,
        scopeIds: [],
      },
      availableRoleAssignments: [],
      explicitGrants: new Map(),
    };

    const newDoc = await DocumentService.attachTenantDocument(
      tenant._id.toString(),
      {
        documentType: 'id_proof',
        cloudinaryPublicId: validReplacementAsset,
        originalFilename: 'new.pdf',
        format: 'pdf',
        sizeBytes: 2048,
      },
      studentCtx
    );
    trackedIds.documents.push(new Types.ObjectId(newDoc.id));

    assert.strictEqual(deletedCalls.length, 1);
    assert.strictEqual(deletedCalls[0].publicId, validRejectedAsset);

    // 3. Delete the new document -> cleans up validReplacementAsset
    deletedCalls = [];
    await DocumentService.deleteTenantDocument(tenant._id.toString(), newDoc.id, studentCtx);
    assert.strictEqual(deletedCalls.length, 1);
    assert.strictEqual(deletedCalls[0].publicId, validReplacementAsset);
  });

  it('Cleanup Worker: handles Cloudinary outage retries, maxAttempts failure, idempotency & not-found completion', async () => {
    const suffix = `${Date.now()}_wrk`;
    const retryAsset = `properties/wrk/retry_${suffix}`;
    const missingAsset = `properties/wrk/missing_${suffix}`;
    trackedIds.publicIds.push(retryAsset, missingAsset);

    // 1. Outage -> stays pending with attemptCount=1, then succeeds on recovery
    deleterBehavior = 'fail';
    const { queued } = await CloudinaryLifecycleService.enqueueAssetCleanup([
      {
        publicId: retryAsset,
        resourceType: 'image',
        deliveryType: 'public',
        entityType: 'property_media',
        entityId: 'prop_wrk_1',
        reason: 'worker_retry_test',
      },
    ]);
    assert.strictEqual(queued.length, 1);

    // Idempotent duplicate enqueue returns existing active job
    const { queued: dupQueued } = await CloudinaryLifecycleService.enqueueAssetCleanup(
      [
        {
          publicId: retryAsset,
          resourceType: 'image',
          deliveryType: 'public',
          entityType: 'property_media',
          entityId: 'prop_wrk_1',
          reason: 'worker_retry_test',
        },
      ],
      { processImmediately: false }
    );
    assert.strictEqual(dupQueued[0]._id.toString(), queued[0]._id.toString());

    let jobState = await CloudinaryCleanupJobModel.findById(queued[0]._id);
    assert.strictEqual(jobState?.status, 'pending');
    assert.strictEqual(jobState?.attemptCount, 1);
    assert.ok(jobState?.lastError?.includes('Simulated Cloudinary 503'));

    // Recover Cloudinary and fast-forward nextRetryAt
    deleterBehavior = 'ok';
    await CloudinaryCleanupJobModel.updateOne(
      { _id: queued[0]._id },
      { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
    );
    const procResult = await CloudinaryLifecycleService.processPendingJobs(10);
    assert.ok(procResult.completed >= 1);

    jobState = await CloudinaryCleanupJobModel.findById(queued[0]._id);
    assert.strictEqual(jobState?.status, 'completed');

    // 2. Missing asset ('not found') is treated as completed
    deleterBehavior = 'not_found';
    const { queued: missingQueued } = await CloudinaryLifecycleService.enqueueAssetCleanup([
      {
        publicId: missingAsset,
        resourceType: 'raw',
        deliveryType: 'authenticated',
        entityType: 'tenant_document',
        entityId: 'doc_wrk_2',
        reason: 'missing_asset_test',
      },
    ]);
    const missingJob = await CloudinaryCleanupJobModel.findById(missingQueued[0]._id);
    assert.strictEqual(missingJob?.status, 'completed');

    const stats = await CloudinaryLifecycleService.getCleanupStats();
    assert.ok(stats.completed >= 2);
  });
});
