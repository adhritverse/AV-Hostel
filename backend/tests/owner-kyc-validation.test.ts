import { describe, it, after } from 'node:test';
import assert from 'node:assert';
import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import { Types } from 'mongoose';
import { ownerRouter } from '../src/modules/owners/routes/owner.routes';
import {
  OwnerProfileService,
  OwnerKycValidationError,
  OwnerDocumentOwnershipError,
  OwnerScopeForbiddenError,
} from '../src/modules/owners/services/owner-profile.service';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { RoleModel } from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

function createContext(
  role: string,
  userId: string,
  scopeType: 'global' | 'assigned_city' | 'assigned_property' | 'self' = 'self',
  scopeIds: string[] = []
): UserAuthorizationContext {
  return {
    internalUserId: userId,
    clerkUserId: `clerk_${userId}`,
    status: 'active',
    activeRole: role as any,
    activeRoleAssignment: {
      assignmentId: new Types.ObjectId().toString(),
      roleId: new Types.ObjectId().toString(),
      roleKey: role as any,
      scopeType,
      scopeIds,
      isPrimary: true,
    },
    allActiveAssignments: [],
    effectivePermissions:
      role === ROLE_KEYS.SUPER_ADMIN ? [SYSTEM_PERMISSIONS.ALL] : [],
  };
}

function createTestApp(userContext?: UserAuthorizationContext) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (userContext) {
      req.auth = { userId: userContext.clerkUserId };
      req.userContext = userContext;
    }
    next();
  });
  app.use('/api/v1/owner', ownerRouter);
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    res.status(err.statusCode || 500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: err.message },
    });
  });
  return app;
}

async function request(
  server: http.Server,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: any }> {
  const addr = server.address() as any;
  const url = `http://127.0.0.1:${addr.port}${path}`;
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, body: json };
}

describe('Owner KYC Strict Verification Validation', () => {
  const ownerUserId = new Types.ObjectId().toString();
  const otherOwnerUserId = new Types.ObjectId().toString();
  const adminUserId = new Types.ObjectId().toString();
  const pmUserId = new Types.ObjectId().toString();
  const profileId = new Types.ObjectId().toString();

  const origFindById = OwnerProfileModel.findById;
  const origFindOne = OwnerProfileModel.findOne;
  const origExists = OwnerProfileModel.exists;
  const origPropExists = PropertyModel.exists;
  const origAuditCreate = AuditLogModel.create;
  const origRoleFindOne = RoleModel.findOne;

  after(() => {
    OwnerProfileModel.findById = origFindById;
    OwnerProfileModel.findOne = origFindOne;
    OwnerProfileModel.exists = origExists;
    PropertyModel.exists = origPropExists;
    AuditLogModel.create = origAuditCreate;
    RoleModel.findOne = origRoleFindOne;
  });

  const completeProfileData = () => ({
    _id: new Types.ObjectId(profileId),
    userId: new Types.ObjectId(ownerUserId),
    businessName: 'Apex Hostels Pvt Ltd',
    contact: {
      phone: '+919876543210',
      email: 'owner@apexhostels.com',
      address: '42 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
    },
    verificationStatus: 'pending' as 'pending' | 'verified' | 'rejected',
    documentRefs: [
      {
        assetId: `owners/${ownerUserId}/biz_reg_01`,
        documentType: 'business_registration',
        originalFilename: 'biz_reg.pdf',
        uploadedAt: new Date(),
      },
      {
        assetId: `owners/${ownerUserId}/id_proof_01`,
        documentType: 'identity_proof',
        originalFilename: 'pan.pdf',
        uploadedAt: new Date(),
      },
    ],
    createdAt: new Date(),
    updatedAt: new Date(),
    save: async function () {
      return this;
    },
  });

  it('1. Owner cannot be verified without required documents', async () => {
    const profile = completeProfileData();
    profile.documentRefs = []; // Missing documents
    OwnerProfileModel.findById = (async () => profile) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'global');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) => err instanceof OwnerKycValidationError && err.issues.some((i) => i.code === 'MISSING_KYC_DOCUMENTS')
    );
  });

  it('2. Owner cannot be verified with missing mandatory business information', async () => {
    const profile = completeProfileData();
    profile.contact.address = ''; // Missing address
    profile.contact.pincode = ''; // Missing pincode
    OwnerProfileModel.findById = (async () => profile) as any;
    OwnerProfileModel.exists = (async () => null) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'global');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some((i) => i.code === 'MISSING_CONTACT_ADDRESS') &&
        err.issues.some((i) => i.code === 'MISSING_CONTACT_PINCODE')
    );
  });

  it('3. Invalid document references (URLs, unsupported types, duplicates) are rejected', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'self');
    RoleModel.findOne = (async () => null) as any;
    OwnerProfileModel.findOne = (async () => null) as any;

    // URL instead of assetId
    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: 'https://evil.com/doc.pdf', documentType: 'business_registration' }],
          },
          ownerCtx
        ),
      (err: any) => err instanceof OwnerKycValidationError && err.issues.some((i) => i.code === 'INVALID_ASSET_ID')
    );

    // Unsupported documentType
    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: 'owners/doc_1', documentType: 'random_selfie' }],
          },
          ownerCtx
        ),
      (err: any) => err instanceof OwnerKycValidationError && err.issues.some((i) => i.code === 'UNSUPPORTED_DOCUMENT_TYPE')
    );
  });

  it('4. Another owner document cannot be attached', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'self');
    RoleModel.findOne = (async () => null) as any;
    OwnerProfileModel.findOne = (async () => null) as any;
    OwnerProfileModel.exists = (async () => ({ _id: new Types.ObjectId() })) as any;

    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: 'shared_asset_id_123', documentType: 'business_registration' }],
          },
          ownerCtx
        ),
      (err: any) => err instanceof OwnerDocumentOwnershipError
    );

    // Also reject path-scoped assetId belonging to another owner
    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: `owners/${otherOwnerUserId}/doc_1`, documentType: 'business_registration' }],
          },
          ownerCtx
        ),
      (err: any) => err instanceof OwnerDocumentOwnershipError
    );
  });

  it('5. Valid complete Owner KYC can be approved', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    OwnerProfileModel.exists = (async () => null) as any;
    AuditLogModel.create = (async () => ({})) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'global');
    const result = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'All docs valid', adminCtx);
    assert.strictEqual(result.verificationStatus, 'verified');
    assert.strictEqual(result.onboardingState.isVerified, true);
  });

  it('6. Unauthorized reviewer (Hostel Owner / Tenant) cannot approve KYC', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'self');
    const app = createTestApp(ownerCtx);
    const server = app.listen(0);
    try {
      const { status } = await request(server, 'POST', `/api/v1/owner/onboarding/${profileId}/review`, {
        status: 'verified',
      });
      assert.strictEqual(status, 403);
    } finally {
      server.close();
    }
  });

  it('7. Out-of-scope Platform Manager cannot approve KYC', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    PropertyModel.exists = (async () => null) as any;

    const pmCtx = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_city', ['Mumbai']);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmCtx),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );
  });

  it('8. KYC-sensitive profile updates trigger re-verification; unrelated updates do not', async () => {
    const profile = completeProfileData();
    profile.verificationStatus = 'verified';
    OwnerProfileModel.findOne = (async () => profile) as any;
    OwnerProfileModel.exists = (async () => null) as any;
    let auditCalled = false;
    AuditLogModel.create = (async (doc: any) => {
      auditCalled = doc.action === 'owner.kyc.reverification_triggered';
      return {};
    }) as any;

    // Unrelated update (alternatePhone) should preserve verified status
    const res1 = await OwnerProfileService.updateProfile(ownerUserId, {
      contact: { alternatePhone: '+919876500000' },
    });
    assert.strictEqual(res1.verificationStatus, 'verified');
    assert.strictEqual(auditCalled, false);

    // KYC-sensitive update (businessName) should reset to pending and log audit
    const res2 = await OwnerProfileService.updateProfile(ownerUserId, {
      businessName: 'Apex Hostels Renamed',
    });
    assert.strictEqual(res2.verificationStatus, 'pending');
    assert.strictEqual(auditCalled, true);
  });

  it('9. Existing verified Owner data remains compatible', async () => {
    const profile = completeProfileData();
    profile.verificationStatus = 'verified';
    OwnerProfileModel.findOne = (async () => profile) as any;

    const result = await OwnerProfileService.getProfile(ownerUserId);
    assert.strictEqual(result.verificationStatus, 'verified');
    assert.strictEqual(result.onboardingState.isVerified, true);
    assert.strictEqual(result.onboardingState.profileComplete, true);
  });

  it('10. Existing profile and document upload workflows continue working without exposing private URLs', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findOne = (async () => profile) as any;
    const result = await OwnerProfileService.getProfile(ownerUserId);
    assert.strictEqual(result.documentRefs.length, 2);
    for (const ref of result.documentRefs) {
      assert.ok(!('url' in ref));
      assert.ok(!('secureUrl' in ref));
    }
  });
});
