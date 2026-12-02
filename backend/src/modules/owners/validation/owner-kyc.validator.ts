import { Types } from 'mongoose';
import {
  IOwnerProfile,
  IDocumentRef,
  OwnerProfileModel,
} from '../../../database/models/owners/OwnerProfile';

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

  // Check database for cross-owner document association
  const assetIdsToCheck = Array.from(seenIncomingAssetIds);
  if (assetIdsToCheck.length > 0) {
    const conflictingOwner = await OwnerProfileModel.exists({
      userId: { $ne: ownerObjectId },
      'documentRefs.assetId': { $in: assetIdsToCheck },
    });

    if (conflictingOwner) {
      throw new OwnerDocumentOwnershipError(
        'One or more document references are already associated with another owner profile.'
      );
    }
  }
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

  // 2. Mandatory KYC document categories
  const refs = profile.documentRefs || [];
  if (refs.length === 0) {
    issues.push({
      field: 'documentRefs',
      code: 'MISSING_KYC_DOCUMENTS',
      message: 'At least one business registration/license document and one identity proof document are required.',
    });
  } else {
    // Validate each existing ref format & type
    await validateOwnerDocumentRefs(profile.userId, [], []);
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

    // Verify no cross-owner conflict for all attached documents
    const assetIds = refs.map((r) => r.assetId?.trim()).filter(Boolean);
    if (assetIds.length > 0) {
      const conflictingOwner = await OwnerProfileModel.exists({
        userId: { $ne: profile.userId },
        'documentRefs.assetId': { $in: assetIds },
      });
      if (conflictingOwner) {
        throw new OwnerDocumentOwnershipError(
          'One or more attached documents belong to another owner.'
        );
      }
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
