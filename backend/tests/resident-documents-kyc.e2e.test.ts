import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Types } from 'mongoose';
import { config } from '../src/config';
import { connectDatabase } from '../src/database';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel } from '../src/database/models/access-control/Role';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { PropertyModel } from '../src/database/models/properties/Property';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { TenantDocumentModel } from '../src/database/models/tenants/TenantDocument';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ROLE_KEYS } from '../src/authorization/types';
import { seedRolesAndPermissions } from '../src/database/seed/modules/roles.seed';

describe('Resident Documents & KYC Workflow — Backend & E2E Integration', () => {
  const createdIds = {
    users: [] as Types.ObjectId[],
    assignments: [] as Types.ObjectId[],
    properties: [] as Types.ObjectId[],
    tenants: [] as Types.ObjectId[],
    documents: [] as Types.ObjectId[],
  };

  let studentUser: any;
  let otherStudentUser: any;
  let ownerUser: any;
  let foreignOwnerUser: any;
  let wardenUser: any;

  let property: any;
  let studentTenant: any;
  let otherTenant: any;

  let originalCloudName: string;
  let originalCloudKey: string;
  let originalCloudSecret: string;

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
    originalCloudName = config.cloudinaryCloudName;
    originalCloudKey = config.cloudinaryApiKey;
    originalCloudSecret = config.cloudinaryApiSecret;

    config.cloudinaryCloudName = config.cloudinaryCloudName || 'test-cloud';
    config.cloudinaryApiKey = config.cloudinaryApiKey || '123456789012345';
    config.cloudinaryApiSecret = config.cloudinaryApiSecret || 'secret_test_key_abcdef123456789';

    await connectDatabase();
    await seedRolesAndPermissions();

    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const [studentRole, ownerRole, wardenRole] = await Promise.all([
      RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT }),
      RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }),
      RoleModel.findOne({ key: ROLE_KEYS.PROPERTY_MANAGER_WARDEN }),
    ]);

    assert.ok(studentRole && ownerRole && wardenRole, 'Seeded roles must exist');

    studentUser = await UserModel.create({
      clerkUserId: `clerk_doc_student_${suffix}`,
      email: `doc.student.${suffix}@test.avhostel.local`,
      displayName: 'Test Student',
      status: 'active',
    });
    otherStudentUser = await UserModel.create({
      clerkUserId: `clerk_doc_other_student_${suffix}`,
      email: `doc.other.${suffix}@test.avhostel.local`,
      displayName: 'Other Student',
      status: 'active',
    });
    ownerUser = await UserModel.create({
      clerkUserId: `clerk_doc_owner_${suffix}`,
      email: `doc.owner.${suffix}@test.avhostel.local`,
      displayName: 'Hostel Owner',
      status: 'active',
    });
    foreignOwnerUser = await UserModel.create({
      clerkUserId: `clerk_doc_foreign_owner_${suffix}`,
      email: `doc.foreign.owner.${suffix}@test.avhostel.local`,
      displayName: 'Foreign Owner',
      status: 'active',
    });
    wardenUser = await UserModel.create({
      clerkUserId: `clerk_doc_warden_${suffix}`,
      email: `doc.warden.${suffix}@test.avhostel.local`,
      displayName: 'Hostel Warden',
      status: 'active',
    });

    createdIds.users.push(
      studentUser._id,
      otherStudentUser._id,
      ownerUser._id,
      foreignOwnerUser._id,
      wardenUser._id
    );

    property = await PropertyModel.create({
      ownerId: ownerUser._id,
      name: `KYC Test Residency ${suffix}`,
      slug: `kyc-test-residency-${suffix}`,
      city: 'Bengaluru',
      locality: 'Koramangala',
      address: '123 Test Street',
      genderPolicy: 'coed',
      status: 'active',
      verificationStatus: 'verified',
    });
    createdIds.properties.push(property._id);

    const assignments = await UserRoleAssignmentModel.insertMany([
      {
        userId: studentUser._id,
        roleId: studentRole._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: otherStudentUser._id,
        roleId: studentRole._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: ownerUser._id,
        roleId: ownerRole._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: foreignOwnerUser._id,
        roleId: ownerRole._id,
        scopeType: 'owned_property',
        scopeIds: [],
        isActive: true,
      },
      {
        userId: wardenUser._id,
        roleId: wardenRole._id,
        scopeType: 'assigned_property',
        scopeIds: [property._id.toString()],
        isActive: true,
      },
    ]);
    createdIds.assignments.push(...assignments.map((a) => a._id));

    studentTenant = await TenantModel.create({
      userId: studentUser._id,
      propertyId: property._id,
      status: 'active',
      profileSnapshot: {
        fullName: 'Test Student',
        email: studentUser.email,
        phone: '+919876543210',
      },
    });
    otherTenant = await TenantModel.create({
      userId: otherStudentUser._id,
      propertyId: property._id,
      status: 'active',
      profileSnapshot: {
        fullName: 'Other Student',
        email: otherStudentUser.email,
        phone: '+919876543211',
      },
    });
    createdIds.tenants.push(studentTenant._id, otherTenant._id);
  });

  after(async () => {
    config.cloudinaryCloudName = originalCloudName;
    config.cloudinaryApiKey = originalCloudKey;
    config.cloudinaryApiSecret = originalCloudSecret;

    if (createdIds.documents.length > 0) {
      await AuditLogModel.deleteMany({
        entityType: 'tenant_document',
        entityId: { $in: createdIds.documents.map((id) => id.toString()) },
      });
      await TenantDocumentModel.deleteMany({ _id: { $in: createdIds.documents } });
    }
    if (createdIds.tenants.length > 0) {
      await TenantModel.deleteMany({ _id: { $in: createdIds.tenants } });
    }
    if (createdIds.properties.length > 0) {
      await PropertyModel.deleteMany({ _id: { $in: createdIds.properties } });
    }
    if (createdIds.assignments.length > 0) {
      await UserRoleAssignmentModel.deleteMany({ _id: { $in: createdIds.assignments } });
    }
    if (createdIds.users.length > 0) {
      await UserModel.deleteMany({ _id: { $in: createdIds.users } });
    }

    const mongoose = await import('mongoose');
    await mongoose.default.disconnect();
  });

  it('E2E: student generates signed upload-auth, persists PDF/JPG/JPEG docs, and prevents duplicates & spoofing', async () => {
    const app = createAuthApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const studentHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${studentUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.STUDENT_TENANT,
    };

    try {
      // 1. Unauthenticated rejected (401)
      const unauthRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/upload-auth`,
        { method: 'POST' }
      );
      assert.strictEqual(unauthRes.status, 401);

      // 2. Signed upload auth succeeds and never exposes apiSecret
      const authRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/upload-auth`,
        { method: 'POST', headers: studentHeaders }
      );
      assert.strictEqual(authRes.status, 200);
      const authJson = (await authRes.json()) as any;
      assert.strictEqual(authJson.success, true);
      assert.strictEqual(authJson.data.uploadAuth.accessMode, 'authenticated');
      assert.strictEqual(
        authJson.data.uploadAuth.folder,
        `properties/${property._id}/tenants/${studentTenant._id}/documents`
      );
      assert.strictEqual(authJson.data.uploadAuth.allowedFormats, 'pdf,jpg,jpeg');
      assert.strictEqual(authJson.data.uploadAuth.apiSecret, undefined);

      const expectedFolder = authJson.data.uploadAuth.folder;

      // 3. Rejects arbitrary external Cloudinary public ID or URL (400)
      const spoofRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'id_proof',
          cloudinaryPublicId: 'https://evil.example.com/fake.pdf',
          originalFilename: 'fake.pdf',
          format: 'pdf',
          sizeBytes: 1024,
        }),
      });
      assert.strictEqual(spoofRes.status, 400);

      // 4. Rejects oversized file (> 5MB) (400)
      const oversizedRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'id_proof',
          cloudinaryPublicId: `${expectedFolder}/aadhaar_big`,
          originalFilename: 'aadhaar_big.pdf',
          format: 'pdf',
          sizeBytes: 10 * 1024 * 1024,
        }),
      });
      assert.strictEqual(oversizedRes.status, 400);

      // 5. Rejects student attaching 'agreement' directly (403)
      const agreementRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'agreement',
          cloudinaryPublicId: `${expectedFolder}/fake_agreement`,
          format: 'pdf',
          sizeBytes: 2048,
        }),
      });
      assert.strictEqual(agreementRes.status, 403);

      // 6. Student attaches valid PDF (id_proof), JPG (college_id), JPEG (admission_letter)
      const pdfRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'id_proof',
          cloudinaryPublicId: `${expectedFolder}/gov_id_1`,
          originalFilename: 'Aadhaar_Card.pdf',
          format: 'pdf',
          sizeBytes: 245760,
          mimeType: 'application/pdf',
        }),
      });
      assert.strictEqual(pdfRes.status, 201);
      const pdfBody = (await pdfRes.json()) as any;
      createdIds.documents.push(new Types.ObjectId(pdfBody.data.document.id));
      assert.strictEqual(pdfBody.data.document.verificationStatus, 'pending');
      assert.strictEqual(pdfBody.data.document.accessMode, 'authenticated');

      const jpgRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'college_id',
          cloudinaryPublicId: `${expectedFolder}/student_id_1`,
          originalFilename: 'College_ID.jpg',
          format: 'jpg',
          sizeBytes: 102400,
          mimeType: 'image/jpeg',
        }),
      });
      assert.strictEqual(jpgRes.status, 201);
      const jpgBody = (await jpgRes.json()) as any;
      createdIds.documents.push(new Types.ObjectId(jpgBody.data.document.id));

      const jpegRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'admission_letter',
          cloudinaryPublicId: `${expectedFolder}/admission_1`,
          originalFilename: 'Admission_Letter.jpeg',
          format: 'jpeg',
          sizeBytes: 150000,
          mimeType: 'image/jpeg',
        }),
      });
      assert.strictEqual(jpegRes.status, 201);
      const jpegBody = (await jpegRes.json()) as any;
      createdIds.documents.push(new Types.ObjectId(jpegBody.data.document.id));

      // 7. Duplicate pending submission for same type is rejected (409)
      const dupRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'id_proof',
          cloudinaryPublicId: `${expectedFolder}/gov_id_dup`,
          originalFilename: 'Aadhaar_Dup.pdf',
          format: 'pdf',
          sizeBytes: 10240,
        }),
      });
      assert.strictEqual(dupRes.status, 409);
    } finally {
      server.close();
    }
  });

  it('E2E: enforces cross-student isolation and full reviewer approve/reject/resubmit lifecycle', async () => {
    const app = createAuthApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const studentHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${studentUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.STUDENT_TENANT,
    };
    const otherStudentHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${otherStudentUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.STUDENT_TENANT,
    };
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${ownerUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
    };
    const foreignOwnerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${foreignOwnerUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.HOSTEL_OWNER,
    };
    const wardenHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer test-user:${wardenUser.clerkUserId}`,
      'X-Active-Role': ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
    };

    try {
      const listRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        headers: studentHeaders,
      });
      assert.strictEqual(listRes.status, 200);
      const listBody = (await listRes.json()) as any;
      assert.strictEqual(listBody.data.length, 3);

      const idProofDoc = listBody.data.find((d: any) => d.documentType === 'id_proof');
      const collegeIdDoc = listBody.data.find((d: any) => d.documentType === 'college_id');
      assert.ok(idProofDoc && collegeIdDoc);

      // 1. Other student cannot list or access studentTenant's documents (404 anti-probing)
      const otherListRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        headers: otherStudentHeaders,
      });
      assert.strictEqual(otherListRes.status, 404);

      const otherAccessRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${idProofDoc.id}/access`,
        { headers: otherStudentHeaders }
      );
      assert.strictEqual(otherAccessRes.status, 404);

      // 2. Student cannot self-approve their own document (403)
      const selfApproveRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${idProofDoc.id}/verify`,
        {
          method: 'PATCH',
          headers: studentHeaders,
          body: JSON.stringify({ status: 'verified' }),
        }
      );
      assert.strictEqual(selfApproveRes.status, 403);

      // 3. Foreign owner cannot approve (404 anti-probing)
      const foreignApproveRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${idProofDoc.id}/verify`,
        {
          method: 'PATCH',
          headers: foreignOwnerHeaders,
          body: JSON.stringify({ status: 'verified' }),
        }
      );
      assert.strictEqual(foreignApproveRes.status, 404);

      // 4. Authorized Owner accesses document securely & approves id_proof
      const ownerAccessRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${idProofDoc.id}/access`,
        { headers: ownerHeaders }
      );
      assert.strictEqual(ownerAccessRes.status, 200);
      const accessBody = (await ownerAccessRes.json()) as any;
      assert.ok(accessBody.data.accessUrl.includes('https://'));

      const approveRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${idProofDoc.id}/verify`,
        {
          method: 'PATCH',
          headers: ownerHeaders,
          body: JSON.stringify({ status: 'verified' }),
        }
      );
      assert.strictEqual(approveRes.status, 200);
      const approveBody = (await approveRes.json()) as any;
      assert.strictEqual(approveBody.data.document.verificationStatus, 'verified');

      // 5. Authorized Warden rejects college_id (without reason -> 400; with reason -> 200)
      const badRejectRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${collegeIdDoc.id}/verify`,
        {
          method: 'PATCH',
          headers: wardenHeaders,
          body: JSON.stringify({ status: 'rejected' }),
        }
      );
      assert.strictEqual(badRejectRes.status, 400);

      const rejectRes = await fetch(
        `${baseUrl}/api/v1/tenants/${studentTenant._id}/documents/${collegeIdDoc.id}/verify`,
        {
          method: 'PATCH',
          headers: wardenHeaders,
          body: JSON.stringify({
            status: 'rejected',
            rejectionReason: 'Photo is blurry. Please upload a clear scan.',
          }),
        }
      );
      assert.strictEqual(rejectRes.status, 200);

      // 6. AuditLog entry created for verification actions
      const auditEntries = await AuditLogModel.find({
        entityType: 'tenant_document',
        entityId: { $in: [idProofDoc.id, collegeIdDoc.id] },
      }).lean();
      assert.strictEqual(auditEntries.length, 2);

      // 7. Student refreshes documents and sees Approved + Rejected with feedback
      const refreshedRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        headers: studentHeaders,
      });
      const refreshedBody = (await refreshedRes.json()) as any;
      const updatedIdProof = refreshedBody.data.find((d: any) => d.id === idProofDoc.id);
      const updatedCollegeId = refreshedBody.data.find((d: any) => d.id === collegeIdDoc.id);
      assert.strictEqual(updatedIdProof.verificationStatus, 'verified');
      assert.strictEqual(updatedCollegeId.verificationStatus, 'rejected');
      assert.strictEqual(
        updatedCollegeId.rejectionReason,
        'Photo is blurry. Please upload a clear scan.'
      );

      // 8. Student can resubmit rejected college_id
      const resubmitRes = await fetch(`${baseUrl}/api/v1/tenants/${studentTenant._id}/documents`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({
          documentType: 'college_id',
          cloudinaryPublicId: `properties/${property._id}/tenants/${studentTenant._id}/documents/student_id_resubmitted`,
          originalFilename: 'College_ID_Clear.jpg',
          format: 'jpg',
          sizeBytes: 120000,
          mimeType: 'image/jpeg',
        }),
      });
      assert.strictEqual(resubmitRes.status, 201);
      const resubmitBody = (await resubmitRes.json()) as any;
      createdIds.documents.push(new Types.ObjectId(resubmitBody.data.document.id));
      assert.strictEqual(resubmitBody.data.document.verificationStatus, 'pending');
    } finally {
      server.close();
    }
  });
});
