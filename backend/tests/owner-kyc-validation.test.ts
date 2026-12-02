import { describe, it, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import { Types, ClientSession } from 'mongoose';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { ownerRouter } from '../src/modules/owners/routes/owner.routes';
import { OwnerProfileController } from '../src/modules/owners/controllers/owner-profile.controller';
import {
  OwnerProfileService,
  OwnerKycValidationError,
  OwnerDocumentOwnershipError,
  OwnerScopeForbiddenError,
} from '../src/modules/owners/services/owner-profile.service';
import { setOwnerAssetVerifierForTesting } from '../src/modules/owners/validation/owner-kyc.validator';
import { setCloudinaryResourceFetcherForTesting } from '../src/services/cloudinary.service';
import { OwnerProfileModel } from '../src/database/models/owners/OwnerProfile';
import { RoleModel } from '../src/database/models/access-control';
import { PropertyModel } from '../src/database/models/properties/Property';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { TenantDocumentModel } from '../src/database/models/tenants/TenantDocument';
import { CloudinaryCleanupJobModel } from '../src/database/models/system/CloudinaryCleanupJob';
import {
  ROLE_KEYS,
  RoleKey,
  ScopeType,
  UserAuthorizationContext,
  ActiveRoleAssignmentSummary,
  ActivePermissionGrant,
} from '../src/authorization/types';

function createContext(
  role: RoleKey,
  userId: string,
  scopeType: ScopeType | undefined = 'own_record',
  scopeIds: string[] = [],
  includeAssignment = true
): UserAuthorizationContext {
  const assignment: ActiveRoleAssignmentSummary | undefined = includeAssignment
    ? {
        assignmentId: new Types.ObjectId().toString(),
        roleKey: role,
        roleName: role,
        scopeType: (scopeType ?? 'own_record') as ScopeType,
        scopeIds,
      }
    : undefined;

  return {
    internalUserId: userId,
    clerkUserId: `clerk_${userId}`,
    email: `${role}@example.com`,
    displayName: role,
    userStatus: 'active',
    activeRole: role,
    activeRoleAssignment: assignment as ActiveRoleAssignmentSummary,
    availableRoleAssignments: assignment ? [assignment] : [],
    explicitGrants: new Map<string, ActivePermissionGrant>(),
  };
}

function createTestApp(userContext?: UserAuthorizationContext) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (userContext) {
      req.auth = {
        userId: userContext.clerkUserId,
        sessionId: 'test_session_kyc',
        claims: {},
      };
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

describe('Owner KYC Strict Verification Validation & Security', () => {
  const ownerUserId = new Types.ObjectId().toString();
  const otherOwnerUserId = new Types.ObjectId().toString();
  const adminUserId = new Types.ObjectId().toString();
  const pmUserId = new Types.ObjectId().toString();
  const profileId = new Types.ObjectId().toString();
  const assignedPropId = new Types.ObjectId().toString();

  const origFindById = OwnerProfileModel.findById;
  const origFindOne = OwnerProfileModel.findOne;
  const origExists = OwnerProfileModel.exists;
  const origPropExists = PropertyModel.exists;
  const origAuditCreate = AuditLogModel.create;
  const origRoleFindOne = RoleModel.findOne;
  const origTenantDocExists = TenantDocumentModel.exists;
  const origCleanupExists = CloudinaryCleanupJobModel.exists;

  beforeEach(() => {
    setRequiredTransactionRunnerForTesting(async (op) => op({} as ClientSession));
    OwnerProfileModel.exists = (async () => null) as any;
    OwnerProfileModel.findOneAndUpdate = (async (_filter: any, update: any) => ({
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(),
      verificationStatus: update?.$set?.verificationStatus || 'verified',
      documentRefs: [],
    })) as any;
    TenantDocumentModel.exists = (async () => null) as any;
    CloudinaryCleanupJobModel.exists = (async () => null) as any;
    RoleModel.findOne = (async () => null) as any;
    AuditLogModel.create = (async () => [{}]) as any;
    setOwnerAssetVerifierForTesting(async () => ({ exists: true, ownerUserId }));
  });

  after(() => {
    setRequiredTransactionRunnerForTesting(null);
    OwnerProfileModel.findById = origFindById;
    OwnerProfileModel.findOne = origFindOne;
    OwnerProfileModel.exists = origExists;
    PropertyModel.exists = origPropExists;
    AuditLogModel.create = origAuditCreate;
    RoleModel.findOne = origRoleFindOne;
    TenantDocumentModel.exists = origTenantDocExists;
    CloudinaryCleanupJobModel.exists = origCleanupExists;
    setOwnerAssetVerifierForTesting(null);
    setCloudinaryResourceFetcherForTesting(null);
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

  it('1. Invalid existing asset IDs (URLs, path traversal) block approval', async () => {
    const profile = completeProfileData();
    profile.documentRefs[0].assetId = 'https://evil.example.com/fake.pdf';
    OwnerProfileModel.findById = (async () => profile) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) => err instanceof OwnerKycValidationError && err.issues.some((i) => i.code === 'INVALID_ASSET_ID')
    );

    profile.documentRefs[0].assetId = '../etc/passwd';
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) => err instanceof OwnerKycValidationError && err.issues.some((i) => i.code === 'INVALID_ASSET_ID')
    );
  });

  it('2. Unsupported existing document types block approval', async () => {
    const profile = completeProfileData();
    profile.documentRefs[0].documentType = 'unsupported_type';
    OwnerProfileModel.findById = (async () => profile) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some((i) => i.code === 'UNSUPPORTED_DOCUMENT_TYPE')
    );
  });

  it('3. Duplicate existing asset IDs block approval', async () => {
    const profile = completeProfileData();
    profile.documentRefs[1].assetId = profile.documentRefs[0].assetId;
    OwnerProfileModel.findById = (async () => profile) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some((i) => i.code === 'DUPLICATE_DOCUMENT_REF')
    );
  });

  it('4. A nonexistent uploaded asset cannot be attached', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'own_record');
    OwnerProfileModel.findOne = (async () => null) as any;
    setOwnerAssetVerifierForTesting(async () => ({ exists: false }));

    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: 'nonexistent_asset_1', documentType: 'business_registration' }],
          },
          ownerCtx
        ),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some((i) => i.code === 'ASSET_NOT_FOUND')
    );
  });

  it('5. Another owner uploaded asset cannot be attached', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'own_record');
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

    // Also test external verifier reporting different ownerUserId
    OwnerProfileModel.exists = (async () => null) as any;
    setOwnerAssetVerifierForTesting(async () => ({
      exists: true,
      ownerUserId: otherOwnerUserId,
    }));

    await assert.rejects(
      () =>
        OwnerProfileService.initializeProfile(
          ownerUserId,
          {
            businessName: 'Test Hostel',
            documentRefs: [{ assetId: 'opaque_asset_999', documentType: 'business_registration' }],
          },
          ownerCtx
        ),
      (err: any) => err instanceof OwnerDocumentOwnershipError
    );
  });

  it('6. A deleted asset cannot be used for KYC approval', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    CloudinaryCleanupJobModel.exists = (async () => ({ _id: new Types.ObjectId() })) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some((i) => i.code === 'ASSET_DELETED')
    );
  });

  it('7. Valid owner documents can pass verification', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    setOwnerAssetVerifierForTesting(async () => ({ exists: true, ownerUserId }));

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    const result = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'All docs valid', adminCtx);
    assert.strictEqual(result.verificationStatus, 'verified');
    assert.strictEqual(result.onboardingState.isVerified, true);
  });

  it('8. Missing PM scope is rejected', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;

    const pmCtx = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, undefined, [], false);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmCtx),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );
  });

  it('9. Empty PM scope is rejected', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;

    const pmCityEmpty = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_city', []);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmCityEmpty),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );

    const pmPropEmpty = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_property', []);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmPropEmpty),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );
  });

  it('10. Unknown PM scope type is rejected (fail-closed)', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;

    const pmUnknownScope = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'platform_all' as any, []);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmUnknownScope),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );
  });

  it('11. Assigned-property scope allows only matching owners', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;

    // Non-matching owner
    PropertyModel.exists = (async () => null) as any;
    const pmCtx = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_property', [assignedPropId]);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmCtx),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );

    // Matching owner
    PropertyModel.exists = (async () => ({ _id: new Types.ObjectId(assignedPropId) })) as any;
    const result = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmCtx);
    assert.strictEqual(result.verificationStatus, 'verified');
  });

  it('12. Assigned-city scope allows only matching owners', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    PropertyModel.exists = (async () => null) as any;

    const pmWrongCity = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_city', ['Mumbai']);
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmWrongCity),
      (err: any) => err instanceof OwnerScopeForbiddenError
    );

    const pmRightCity = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_city', ['Bengaluru']);
    const result = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', pmRightCity);
    assert.strictEqual(result.verificationStatus, 'verified');
  });

  it('13. Super Admin retains global access', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    const result = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Global approval', adminCtx);
    assert.strictEqual(result.verificationStatus, 'verified');
  });

  it('14. Scope violations return HTTP 403 FORBIDDEN, not HTTP 500', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    PropertyModel.exists = (async () => null) as any;

    const pmCtx = createContext(ROLE_KEYS.PLATFORM_MANAGER, pmUserId, 'assigned_city', ['Mumbai']);
    const app = express();
    app.use(express.json());
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.userContext = pmCtx;
      next();
    });
    app.post('/api/v1/owner/onboarding/:ownerProfileId/review', OwnerProfileController.reviewOwnerKyc);
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      res.status(err.statusCode || 500).json({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: err.message },
      });
    });

    const server = app.listen(0);
    try {
      const { status, body } = await request(server, 'POST', `/api/v1/owner/onboarding/${profileId}/review`, {
        status: 'verified',
      });
      assert.strictEqual(status, 403);
      assert.strictEqual(body.error?.code, 'FORBIDDEN');
    } finally {
      server.close();
    }
  });

  it('15. Audit failures roll back KYC status transition and propagate error', async () => {
    const profile = completeProfileData();
    profile.verificationStatus = 'pending';
    OwnerProfileModel.findById = (async () => profile) as any;
    AuditLogModel.create = (async () => {
      throw new Error('Audit DB write failed');
    }) as any;

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      /Audit DB write failed/
    );
    assert.strictEqual(profile.verificationStatus, 'pending');
  });

  it('16. Existing verified profiles remain backward compatible', async () => {
    const profile = completeProfileData();
    profile.verificationStatus = 'verified';
    OwnerProfileModel.findOne = (async () => profile) as any;

    const result = await OwnerProfileService.getProfile(ownerUserId);
    assert.strictEqual(result.verificationStatus, 'verified');
    assert.strictEqual(result.onboardingState.isVerified, true);
    assert.strictEqual(result.onboardingState.profileComplete, true);
  });

  it('17. Production asset verifier is called and fails closed on nonexistent/unconfigured Cloudinary asset', async () => {
    const profile = completeProfileData();
    OwnerProfileModel.findById = (async () => profile) as any;
    setOwnerAssetVerifierForTesting(null); // Use real production verifier

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.issues.some(
          (i) => i.code === 'ASSET_NOT_FOUND' || i.code === 'ASSET_VERIFICATION_UNAVAILABLE'
        )
    );
  });

  it('18. Audit failure during sensitive profile update never leaves modified KYC data marked verified', async () => {
    const profile = completeProfileData();
    profile.verificationStatus = 'verified';
    OwnerProfileModel.findOne = (async () => profile) as any;
    AuditLogModel.create = (async () => {
      throw new Error('Audit DB write failed');
    }) as any;

    await assert.rejects(
      () =>
        OwnerProfileService.updateProfile(ownerUserId, {
          businessName: 'Modified Business Name',
        }),
      /Audit DB write failed/
    );
    assert.strictEqual(profile.businessName, 'Modified Business Name');
    assert.strictEqual(profile.verificationStatus, 'pending');
  });

  it('19. Upload signature endpoint derives ownerUserId from auth context and ignores forged metadata', async () => {
    const ownerCtx = createContext(ROLE_KEYS.HOSTEL_OWNER, ownerUserId, 'own_record');
    const app = express();
    app.use(express.json());
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.userContext = ownerCtx;
      next();
    });
    app.post('/api/v1/owner/kyc/upload-signature', OwnerProfileController.getKycUploadSignature);

    const server = app.listen(0);
    try {
      const { status, body } = await request(server, 'POST', '/api/v1/owner/kyc/upload-signature', {
        mimeType: 'application/pdf',
        ownerUserId: otherOwnerUserId,
        context: `ownerUserId=${otherOwnerUserId}`,
        tags: [`owner:${otherOwnerUserId}`],
      });
      assert.strictEqual(status, 200);
      assert.strictEqual(body.data.uploadAuth.resourceType, 'raw');
      assert.strictEqual(body.data.uploadAuth.accessMode, 'authenticated');
      assert.strictEqual(body.data.uploadAuth.context, `ownerUserId=${ownerUserId}`);
      assert.ok(String(body.data.uploadAuth.tags).includes(`owner:${ownerUserId}`));
      assert.ok(!String(body.data.uploadAuth.context).includes(otherOwnerUserId));
    } finally {
      server.close();
    }
  });

  it('20. Production Cloudinary verifier checks exact resourceType/accessMode and rejects missing metadata or 503', async () => {
    const profile = completeProfileData();
    (profile.documentRefs[0] as any).resourceType = 'raw';
    (profile.documentRefs[0] as any).accessMode = 'authenticated';
    OwnerProfileModel.findById = (async () => profile) as any;
    setOwnerAssetVerifierForTesting(null); // Use productionAssetVerifier

    const capturedOptsList: Array<{ resource_type: string; type: string }> = [];
    setCloudinaryResourceFetcherForTesting(async (_id, opts) => {
      capturedOptsList.push(opts);
      return {
        deleted: false,
        context: { custom: { ownerUserId } },
      };
    });

    const adminCtx = createContext(ROLE_KEYS.SUPER_ADMIN, adminUserId, 'platform_all');
    const verified = await OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx);
    assert.strictEqual(verified.verificationStatus, 'verified');
    assert.deepStrictEqual(capturedOptsList[0], { resource_type: 'raw', type: 'authenticated' });

    // Legacy / missing ownership metadata must fail
    setCloudinaryResourceFetcherForTesting(async () => ({ deleted: false }));
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) => err instanceof OwnerDocumentOwnershipError
    );

    // Cloudinary unavailable must fail closed with 503
    setCloudinaryResourceFetcherForTesting(async () => {
      throw new Error('Cloudinary ECONNREFUSED');
    });
    await assert.rejects(
      () => OwnerProfileService.reviewOwnerKyc(profileId, 'verified', 'Approve', adminCtx),
      (err: any) =>
        err instanceof OwnerKycValidationError &&
        err.statusCode === 503 &&
        err.issues.some((i) => i.code === 'ASSET_VERIFICATION_UNAVAILABLE')
    );
  });
});
