import { Types } from 'mongoose';
import {
  IOwnerProfile,
  IDocumentRef,
  OwnerProfileModel,
} from '../../../database/models/owners/OwnerProfile';
import { TenantDocumentModel } from '../../../database/models/tenants/TenantDocument';
import { CloudinaryCleanupJobModel } from '../../../database/models/system/CloudinaryCleanupJob';
import { verifyUploadedAsset } from '../../../services/cloudinary.service';

export const ALLOWED_OWNER_KYC_DOCUMENT_TYPES = [
  'business_registration',
  'trade_license',
  'gst_certificate',
  'property_deed',
  'identity_proof',
  'government_id',
  'pan_card',
  'aadhaar',
  'address_proof',
  'other',
] as const;

export type OwnerKycDocumentType = (typeof ALLOWED_OWNER_KYC_DOCUMENT_TYPES)[number];

export const MANDATORY_BUSINESS_DOC_TYPES: ReadonlySet<string> = new Set([
  'business_registration',
  'trade_license',
  'gst_certificate',
  'property_deed',
]);

export const MANDATORY_IDENTITY_DOC_TYPES: ReadonlySet<string> = new Set([
  'identity_proof',
  'government_id',
  'pan_card',
  'aadhaar',
]);

const ASSET_ID_REGEX = /^[a-zA-Z0-9_./-]{3,255}$/;

export interface KycValidationIssue {
  field: string;
  code: string;
  message: string;
}

export class OwnerKycValidationError extends Error {
  public readonly issues: KycValidationIssue[];
  public readonly statusCode: number;

  constructor(
    message: string,
    issues: KycValidationIssue[] = [],
    statusCode = 400
  ) {
    super(message);
    this.name = 'OwnerKycValidationError';
    this.issues = issues;
    this.statusCode = statusCode;
  }
}

export class OwnerDocumentOwnershipError extends Error {
  public readonly statusCode = 403;

  constructor(message = 'Document reference belongs to another owner or is improperly associated.') {
    super(message);
    this.name = 'OwnerDocumentOwnershipError';
  }
}

export type AssetExistenceResult = {
  exists: boolean;
  deleted?: boolean;
  ownerUserId?: string;
};

export type AssetVerifierFn = (
  assetId: string,
  ownerUserId: string,
  options?: { resourceType?: 'image' | 'raw'; accessMode?: 'public' | 'authenticated' }
) => Promise<AssetExistenceResult>;

let customAssetVerifier: AssetVerifierFn | null = null;

/**
 * Production asset verifier using Cloudinary Admin API.
 * Fails closed if Cloudinary is not configured or unreachable.
 */
const productionAssetVerifier: AssetVerifierFn = async (
  assetId: string,
  _ownerUserId: string,
  options?: { resourceType?: 'image' | 'raw'; accessMode?: 'public' | 'authenticated' }
) => {
  try {
    return await verifyUploadedAsset(assetId, options);
  } catch {
    throw new OwnerKycValidationError(
      'Asset verification service is unavailable. Cannot verify document ownership.',
      [
        {
          field: 'documentRefs',
          code: 'ASSET_VERIFICATION_UNAVAILABLE',
          message: 'Unable to verify uploaded asset with storage provider.',
        },
      ],
      503
    );
  }
};

/**
 * Allows deterministic testing of external asset existence/ownership checks.
 * When null (default in production), productionAssetVerifier is always used.
 */
export function setOwnerAssetVerifierForTesting(verifier: AssetVerifierFn | null): void {
  customAssetVerifier = verifier;
}

/**
 * Verifies that all assetIds exist, are not deleted/queued for deletion,
 * and are not owned by another owner or tenant.
 */
async function verifyAssetsExistenceAndOwnership(
  ownerObjectId: Types.ObjectId,
  refs: Array<{ assetId: string; resourceType?: 'image' | 'raw'; accessMode?: 'public' | 'authenticated' }>
): Promise<void> {
  const assetIds = refs.map((r) => r.assetId);
  if (assetIds.length === 0) return;

  // 1. Check cross-owner association in OwnerProfileModel
  const conflictingOwner = await OwnerProfileModel.exists({
    userId: { $ne: ownerObjectId },
    'documentRefs.assetId': { $in: assetIds },
  });
  if (conflictingOwner) {
    throw new OwnerDocumentOwnershipError(
      'One or more document references are already associated with another owner profile.'
    );
  }

  // 2. Check cross-entity association in TenantDocumentModel
  const conflictingTenantDoc = await TenantDocumentModel.exists({
    cloudinaryPublicId: { $in: assetIds },
  });
  if (conflictingTenantDoc) {
    throw new OwnerDocumentOwnershipError(
      'One or more document references are already associated with a tenant document.'
    );
  }

  // 3. Check if any asset is deleted or queued for deletion in CloudinaryCleanupJobModel
  const deletedOrPendingCleanup = await CloudinaryCleanupJobModel.exists({
    publicId: { $in: assetIds },
    status: { $in: ['pending', 'processing', 'completed'] },
  });
  if (deletedOrPendingCleanup) {
    throw new OwnerKycValidationError(
      'One or more document assets have been deleted or scheduled for deletion.',
      [
        {
          field: 'documentRefs',
          code: 'ASSET_DELETED',
          message: 'Deleted or pending-deletion assets cannot be used for KYC.',
        },
      ],
      400
    );
  }

  // 4. Mandatory external asset verifier (production Cloudinary verifier by default, or test double)
  const verifier = customAssetVerifier || productionAssetVerifier;
  for (const ref of refs) {
    const assetId = ref.assetId;
    const result = await verifier(assetId, ownerObjectId.toString(), {
      resourceType: ref.resourceType,
      accessMode: ref.accessMode,
    });
    if (result.deleted) {
      throw new OwnerKycValidationError(
        `Document asset '${assetId}' has been deleted.`,
        [
          {
            field: 'documentRefs',
            code: 'ASSET_DELETED',
            message: `Document asset '${assetId}' has been deleted.`,
          },
        ],
        400
      );
    }
    if (!result.exists) {
      throw new OwnerKycValidationError(
        `Document asset '${assetId}' does not exist in storage.`,
        [
          {
            field: 'documentRefs',
            code: 'ASSET_NOT_FOUND',
            message: `Document asset '${assetId}' does not exist or is inaccessible.`,
          },
        ],
        400
      );
    }
    if (!result.ownerUserId || result.ownerUserId !== ownerObjectId.toString()) {
      throw new OwnerDocumentOwnershipError(
        `Document asset '${assetId}' ownership cannot be established or belongs to another owner.`
      );
    }
  }
}

/**
 * Validates individual document references for format, supported type,
 * duplicates, and cross-owner association.
 */
export async function validateOwnerDocumentRefs(
  ownerUserId: Types.ObjectId | string,
  incomingRefs: Array<{ assetId: string; documentType: string; originalFilename?: string }>,
  existingRefs: IDocumentRef[] = []
): Promise<void> {
  if (!incomingRefs || incomingRefs.length === 0) {
    return;
  }

  const issues: KycValidationIssue[] = [];
  const ownerObjectId =
    typeof ownerUserId === 'string' ? new Types.ObjectId(ownerUserId) : ownerUserId;
  const existingAssetIds = new Set(existingRefs.map((r) => r.assetId.trim()));
  const seenIncomingAssetIds = new Set<string>();

  for (let i = 0; i < incomingRefs.length; i++) {
    const ref = incomingRefs[i];
    const assetId = ref.assetId?.trim() || '';
    const documentType = ref.documentType?.trim() || '';

    if (
      !assetId ||
      assetId.includes('..') ||
      /^https?:\/\//i.test(assetId) ||
      !ASSET_ID_REGEX.test(assetId)
    ) {
      issues.push({
        field: `documentRefs[${i}].assetId`,
        code: 'INVALID_ASSET_ID',
        message: 'Document assetId must be a valid Cloudinary public ID (not a URL or path traversal).',
      });
    }

    if (!ALLOWED_OWNER_KYC_DOCUMENT_TYPES.includes(documentType as OwnerKycDocumentType)) {
      issues.push({
        field: `documentRefs[${i}].documentType`,
        code: 'UNSUPPORTED_DOCUMENT_TYPE',
        message: `Unsupported documentType '${documentType}'. Allowed types: ${ALLOWED_OWNER_KYC_DOCUMENT_TYPES.join(', ')}.`,
      });
    }

    if (assetId && (seenIncomingAssetIds.has(assetId) || existingAssetIds.has(assetId))) {
      issues.push({
        field: `documentRefs[${i}].assetId`,
        code: 'DUPLICATE_DOCUMENT_REF',
        message: `Duplicate document reference '${assetId}' is not allowed.`,
      });
    }

    if (assetId) {
      seenIncomingAssetIds.add(assetId);
    }

    // Check if assetId encodes another user's ID in path (e.g. owners/<userId>/...)
    const ownerPathMatch = assetId.match(/^owners\/([0-9a-fA-F]{24})\//);
    if (ownerPathMatch && ownerPathMatch[1] !== ownerObjectId.toString()) {
      throw new OwnerDocumentOwnershipError(
        `Document '${assetId}' is scoped to another owner.`
      );
    }
  }

  if (issues.length > 0) {
    throw new OwnerKycValidationError(
      'Invalid owner KYC document reference(s).',
      issues,
      400
    );
  }

  // Check database and external storage for cross-owner/tenant association, deletion, and existence
  const refsToCheck = incomingRefs.map((r) => ({
    assetId: r.assetId.trim(),
    resourceType: (r as any).resourceType as 'image' | 'raw' | undefined,
    accessMode: (r as any).accessMode as 'public' | 'authenticated' | undefined,
  }));
  await verifyAssetsExistenceAndOwnership(ownerObjectId, refsToCheck);
}

/**
 * Validates that an OwnerProfile has all mandatory business information
 * and mandatory KYC document categories before allowing verification.
 */
export async function validateOwnerKycCompleteness(
  profile: IOwnerProfile
): Promise<void> {
  const issues: KycValidationIssue[] = [];

  // 1. Mandatory business information
  if (!profile.businessName || profile.businessName.trim().length < 2) {
    issues.push({
      field: 'businessName',
      code: 'MISSING_BUSINESS_NAME',
      message: 'Business name is required (minimum 2 characters).',
    });
  }

  const contact = profile.contact || {};
  if (!contact.phone || !contact.phone.trim()) {
    issues.push({
      field: 'contact.phone',
      code: 'MISSING_CONTACT_PHONE',
      message: 'Primary contact phone number is required for KYC verification.',
    });
  }

  if (!contact.email || !contact.email.trim()) {
    issues.push({
      field: 'contact.email',
      code: 'MISSING_CONTACT_EMAIL',
      message: 'Contact email address is required for KYC verification.',
    });
  }

  if (!contact.address || !contact.address.trim()) {
    issues.push({
      field: 'contact.address',
      code: 'MISSING_CONTACT_ADDRESS',
      message: 'Business/registered address is required for KYC verification.',
    });
  }

  if ((!contact.city || !contact.city.trim()) && !contact.cityId) {
    issues.push({
      field: 'contact.city',
      code: 'MISSING_CONTACT_CITY',
      message: 'City is required for KYC verification.',
    });
  }

  if (!contact.state || !contact.state.trim()) {
    issues.push({
      field: 'contact.state',
      code: 'MISSING_CONTACT_STATE',
      message: 'State is required for KYC verification.',
    });
  }

  if (!contact.pincode || !contact.pincode.trim()) {
    issues.push({
      field: 'contact.pincode',
      code: 'MISSING_CONTACT_PINCODE',
      message: 'Pincode / postal code is required for KYC verification.',
    });
  }

  // 2. Mandatory KYC document categories & strict validation of every existing document reference
  const refs = profile.documentRefs || [];
  if (refs.length === 0) {
    issues.push({
      field: 'documentRefs',
      code: 'MISSING_KYC_DOCUMENTS',
      message: 'At least one business registration/license document and one identity proof document are required.',
    });
  } else {
    const seenAssetIds = new Set<string>();
    const validRefs: Array<{
      assetId: string;
      resourceType?: 'image' | 'raw';
      accessMode?: 'public' | 'authenticated';
    }> = [];

    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      const assetId = ref.assetId?.trim() || '';
      const documentType = ref.documentType?.trim() || '';

      if (
        !assetId ||
        assetId.includes('..') ||
        /^https?:\/\//i.test(assetId) ||
        !ASSET_ID_REGEX.test(assetId)
      ) {
        issues.push({
          field: `documentRefs[${i}].assetId`,
          code: 'INVALID_ASSET_ID',
          message: 'Document assetId must be a valid Cloudinary public ID (not a URL or path traversal).',
        });
      } else if (seenAssetIds.has(assetId)) {
        issues.push({
          field: `documentRefs[${i}].assetId`,
          code: 'DUPLICATE_DOCUMENT_REF',
          message: `Duplicate document reference '${assetId}' is not allowed.`,
        });
      } else {
        seenAssetIds.add(assetId);
        validRefs.push({
          assetId,
          resourceType: ref.resourceType,
          accessMode: ref.accessMode,
        });
      }

      if (!ALLOWED_OWNER_KYC_DOCUMENT_TYPES.includes(documentType as OwnerKycDocumentType)) {
        issues.push({
          field: `documentRefs[${i}].documentType`,
          code: 'UNSUPPORTED_DOCUMENT_TYPE',
          message: `Unsupported documentType '${documentType}'. Allowed types: ${ALLOWED_OWNER_KYC_DOCUMENT_TYPES.join(', ')}.`,
        });
      }
    }

    const docTypes = new Set(refs.map((r) => r.documentType?.trim()));

    const hasBusinessDoc = Array.from(docTypes).some((t) =>
      MANDATORY_BUSINESS_DOC_TYPES.has(t)
    );
    if (!hasBusinessDoc) {
      issues.push({
        field: 'documentRefs',
        code: 'MISSING_BUSINESS_DOCUMENT',
        message: `A business document is required (${Array.from(MANDATORY_BUSINESS_DOC_TYPES).join(', ')}).`,
      });
    }

    const hasIdentityDoc = Array.from(docTypes).some((t) =>
      MANDATORY_IDENTITY_DOC_TYPES.has(t)
    );
    if (!hasIdentityDoc) {
      issues.push({
        field: 'documentRefs',
        code: 'MISSING_IDENTITY_DOCUMENT',
        message: `An owner identity document is required (${Array.from(MANDATORY_IDENTITY_DOC_TYPES).join(', ')}).`,
      });
    }

    if (issues.length === 0 && validRefs.length > 0) {
      await verifyAssetsExistenceAndOwnership(profile.userId, validRefs);
    }
  }

  if (issues.length > 0) {
    throw new OwnerKycValidationError(
      'Owner KYC profile is incomplete and cannot be verified.',
      issues,
      400
    );
  }
}
