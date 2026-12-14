import { Types } from 'mongoose';
import {
  TenantDocumentModel,
  ITenantDocument,
} from '../../../database/models/tenants/TenantDocument';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { PropertyModel } from '../../../database/models/properties/Property';
import { AgreementModel } from '../../../database/models/tenants/Agreement';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { NotificationService } from '../../notifications/services/notification.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { isCityInAssignedScope } from '../../../shared/city-scope.utils';
import {
  generateUploadSignature,
  getProtectedAssetUrl,
  UploadSignatureResult,
} from '../../../services/cloudinary.service';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';
import {
  SanitizedTenantDocument,
  DocumentAccessResult,
} from '../types/document.types';
import {
  AttachTenantDocumentDto,
  UploadSignatureRequestDto,
  VerifyTenantDocumentDto,
  ALLOWED_TENANT_DOCUMENT_FORMATS,
  MAX_TENANT_DOCUMENT_BYTES,
} from '../validation/document.validation';

export class DocumentNotFoundError extends Error {
  constructor(message = 'Document not found.') {
    super(message);
    this.name = 'DocumentNotFoundError';
  }
}

export class UnauthorizedDocumentAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this document.') {
    super(message);
    this.name = 'UnauthorizedDocumentAccessError';
  }
}

export class InvalidDocumentPayloadError extends Error {
  constructor(message = 'Invalid document upload metadata.') {
    super(message);
    this.name = 'InvalidDocumentPayloadError';
  }
}

export class DuplicateDocumentError extends Error {
  constructor(message = 'A pending or verified document of this type already exists.') {
    super(message);
    this.name = 'DuplicateDocumentError';
  }
}

export class DocumentService {
  /**
   * Helper to sanitize a tenant document into a safe DTO.
   */
  public static sanitizeDocument(doc: ITenantDocument): SanitizedTenantDocument {
    return {
      id: doc._id.toString(),
      tenantId: doc.tenantId.toString(),
      propertyId: doc.propertyId.toString(),
      documentType: doc.documentType,
      cloudinaryPublicId: doc.cloudinaryPublicId,
      originalFilename: doc.originalFilename,
      format: doc.format,
      sizeBytes: doc.sizeBytes,
      accessMode: doc.accessMode,
      verificationStatus: doc.verificationStatus,
      rejectionReason: doc.rejectionReason,
      uploadedBy: doc.uploadedBy.toString(),
      verifiedBy: doc.verifiedBy?.toString(),
      verifiedAt: doc.verifiedAt,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  /**
   * Helper to verify caller has access to target tenant record (SRS §5.3).
   */
  private static async verifyTenantScope(
    tenantId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ tenant: any; property: any }> {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new DocumentNotFoundError();
    }

    const tenant = await TenantModel.findOne({
      _id: new Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    }).lean();

    if (!tenant) {
      throw new DocumentNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: tenant.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new DocumentNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new DocumentNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new DocumentNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!isCityInAssignedScope(property.city, assignedCities, userContext.activeRoleAssignment.scopeType)) {
        throw new DocumentNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new DocumentNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new DocumentNotFoundError();
    }

    return { tenant, property };
  }

  /**
   * Generate Cloudinary signed upload parameters for tenant KYC / identity documents (SRS §7.7, Table 24).
   */
  public static async generateTenantDocumentUploadAuth(
    tenantId: string,
    userContext: UserAuthorizationContext
  ): Promise<UploadSignatureResult> {
    const { tenant } = await this.verifyTenantScope(tenantId, userContext);

    const folder = `properties/${tenant.propertyId.toString()}/tenants/${tenant._id.toString()}/documents`;

    return generateUploadSignature({
      folder,
      resourceType: 'image',
      accessMode: 'authenticated',
      allowedFormats: [...ALLOWED_TENANT_DOCUMENT_FORMATS],
    });
  }

  /**
   * Attach a document reference to a tenant record (SRS §7.7, §10).
   */
  public static async attachTenantDocument(
    tenantId: string,
    dto: AttachTenantDocumentDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedTenantDocument> {
    const { tenant } = await this.verifyTenantScope(tenantId, userContext);

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT && dto.documentType === 'agreement') {
      throw new UnauthorizedDocumentAccessError('Students cannot upload agreement documents directly.');
    }

    const expectedPrefix = `properties/${tenant.propertyId.toString()}/tenants/${tenant._id.toString()}/documents/`;
    const publicId = dto.cloudinaryPublicId.trim();
    if (
      publicId.startsWith('http://') ||
      publicId.startsWith('https://') ||
      publicId.includes('..') ||
      !publicId.startsWith(expectedPrefix) ||
      publicId.length <= expectedPrefix.length
    ) {
      throw new InvalidDocumentPayloadError(
        'Invalid Cloudinary asset reference: document must be uploaded through the authorized tenant folder.'
      );
    }

    const normalizedFormat = dto.format ? dto.format.trim().toLowerCase() : undefined;
    if (
      normalizedFormat &&
      !ALLOWED_TENANT_DOCUMENT_FORMATS.includes(
        normalizedFormat as (typeof ALLOWED_TENANT_DOCUMENT_FORMATS)[number]
      )
    ) {
      throw new InvalidDocumentPayloadError('Only PDF, JPG, and JPEG document formats are supported.');
    }

    if (dto.sizeBytes !== undefined && (dto.sizeBytes <= 0 || dto.sizeBytes > MAX_TENANT_DOCUMENT_BYTES)) {
      throw new InvalidDocumentPayloadError(
        `Document size must be between 1 byte and ${Math.round(MAX_TENANT_DOCUMENT_BYTES / (1024 * 1024))} MB.`
      );
    }

    const existingActiveDoc = await TenantDocumentModel.findOne({
      tenantId: tenant._id,
      documentType: dto.documentType,
      verificationStatus: { $in: ['pending', 'verified'] },
      isDeleted: { $ne: true },
    }).lean();

    if (existingActiveDoc) {
      throw new DuplicateDocumentError(
        `A ${existingActiveDoc.verificationStatus} ${dto.documentType.replace(/_/g, ' ')} document already exists.`
      );
    }

    const doc = new TenantDocumentModel({
      tenantId: tenant._id,
      propertyId: tenant.propertyId,
      documentType: dto.documentType,
      cloudinaryPublicId: publicId,
      originalFilename: dto.originalFilename?.trim(),
      format: normalizedFormat,
      sizeBytes: dto.sizeBytes,
      accessMode: 'authenticated',
      verificationStatus: 'pending',
      uploadedBy: new Types.ObjectId(userContext.internalUserId),
      isDeleted: false,
    });

    await doc.save();

    // If replacing previously rejected document(s) of the same type, clean up superseded assets AFTER save succeeds
    const supersededRejectedDocs = await TenantDocumentModel.find({
      tenantId: tenant._id,
      documentType: dto.documentType,
      verificationStatus: 'rejected',
      isDeleted: { $ne: true },
      _id: { $ne: doc._id },
    });

    if (supersededRejectedDocs.length > 0) {
      const oldAssets = supersededRejectedDocs
        .filter((oldDoc) => oldDoc.cloudinaryPublicId !== doc.cloudinaryPublicId)
        .map((oldDoc) => ({
          publicId: oldDoc.cloudinaryPublicId,
          resourceType: 'image' as const,
          deliveryType: 'authenticated' as const,
          entityType: 'tenant_document',
          entityId: oldDoc._id.toString(),
          reason: 'tenant_document_replaced',
          requestedBy: userContext.internalUserId,
        }));

      await TenantDocumentModel.updateMany(
        { _id: { $in: supersededRejectedDocs.map((d) => d._id) } },
        { $set: { isDeleted: true } }
      );

      if (oldAssets.length > 0) {
        await CloudinaryLifecycleService.enqueueAssetCleanup(oldAssets);
      }
    }

    return this.sanitizeDocument(doc);
  }

  /**
   * List documents attached to a tenant record within authorized scope (SRS §10.2).
   */
  public static async listTenantDocuments(
    tenantId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedTenantDocument[]> {
    const { tenant } = await this.verifyTenantScope(tenantId, userContext);

    const docs = await TenantDocumentModel.find({
      tenantId: tenant._id,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .lean();

    return docs.map((d) => this.sanitizeDocument(d as unknown as ITenantDocument));
  }

  /**
   * Issue short-lived signed access URL for private tenant document (SRS §7.7, Table 24).
   */
  public static async getTenantDocumentAccess(
    tenantId: string,
    docId: string,
    userContext: UserAuthorizationContext
  ): Promise<DocumentAccessResult> {
    const { tenant } = await this.verifyTenantScope(tenantId, userContext);

    if (!Types.ObjectId.isValid(docId)) {
      throw new DocumentNotFoundError();
    }

    const doc = await TenantDocumentModel.findOne({
      _id: new Types.ObjectId(docId),
      tenantId: tenant._id,
      isDeleted: { $ne: true },
    }).lean();

    if (!doc) {
      throw new DocumentNotFoundError();
    }

    const accessUrl = getProtectedAssetUrl(doc.cloudinaryPublicId, {
      expiresInSeconds: 300,
      format: doc.format,
    });

    return {
      accessUrl,
      expiresInSeconds: 300,
      publicId: doc.cloudinaryPublicId,
    };
  }

  /**
   * Verify or reject a submitted tenant document (Owner / Warden / Super Admin).
   */
  public static async verifyTenantDocument(
    tenantId: string,
    docId: string,
    dto: VerifyTenantDocumentDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedTenantDocument> {
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedDocumentAccessError('Students cannot verify or reject documents.');
    }

    const { tenant, property } = await this.verifyTenantScope(tenantId, userContext);

    if (!Types.ObjectId.isValid(docId)) {
      throw new DocumentNotFoundError();
    }

    const doc = await TenantDocumentModel.findOne({
      _id: new Types.ObjectId(docId),
      tenantId: tenant._id,
      isDeleted: { $ne: true },
    });

    if (!doc) {
      throw new DocumentNotFoundError();
    }

    const previousStatus = doc.verificationStatus;
    const previousReason = doc.rejectionReason;

    doc.verificationStatus = dto.status;
    doc.rejectionReason = dto.status === 'rejected' ? dto.rejectionReason?.trim() : undefined;
    doc.verifiedBy = new Types.ObjectId(userContext.internalUserId);
    doc.verifiedAt = new Date();

    await doc.save();

    try {
      await AuditLogModel.create({
        actorId: new Types.ObjectId(userContext.internalUserId),
        activeRole: userContext.activeRole,
        action: dto.status === 'verified' ? 'tenant.document_verified' : 'tenant.document_rejected',
        entityType: 'tenant_document',
        entityId: doc._id.toString(),
        scope: userContext.activeRoleAssignment.scopeType,
        reason:
          dto.status === 'rejected'
            ? doc.rejectionReason
            : `Approved ${doc.documentType.replace(/_/g, ' ')} document.`,
        before: {
          verificationStatus: previousStatus,
          rejectionReason: previousReason,
        },
        after: {
          verificationStatus: doc.verificationStatus,
          rejectionReason: doc.rejectionReason,
          tenantId: tenant._id.toString(),
          propertyId: property._id.toString(),
        },
        occurredAt: new Date(),
      });
    } catch {
      // Non-fatal audit logging failure
    }

    if (tenant.userId) {
      const label = doc.documentType.replace(/_/g, ' ');
      const message =
        dto.status === 'verified'
          ? `Your ${label} document has been verified and approved.`
          : `Your ${label} document was rejected: ${doc.rejectionReason}. Please upload a valid replacement.`;
      void NotificationService.notifyUser(
        tenant.userId,
        'system',
        dto.status === 'verified' ? 'Document Approved' : 'Document Rejected',
        message,
        'tenant_document',
        doc._id
      );
    }

    return this.sanitizeDocument(doc);
  }

  /**
   * Remove / soft-delete a tenant document reference.
   */
  public static async deleteTenantDocument(
    tenantId: string,
    docId: string,
    userContext: UserAuthorizationContext
  ): Promise<void> {
    const { tenant, property } = await this.verifyTenantScope(tenantId, userContext);

    if (!Types.ObjectId.isValid(docId)) {
      throw new DocumentNotFoundError();
    }

    const doc = await TenantDocumentModel.findOne({
      _id: new Types.ObjectId(docId),
      tenantId: tenant._id,
      isDeleted: { $ne: true },
    });

    if (!doc) {
      throw new DocumentNotFoundError();
    }

    // Only owner of property, or uploader, or super admin can delete
    const isOwner = userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER && property.ownerId.toString() === userContext.internalUserId;
    const isUploader = doc.uploadedBy.toString() === userContext.internalUserId;
    const isSuperAdmin = userContext.activeRole === ROLE_KEYS.SUPER_ADMIN;

    if (!isOwner && !isUploader && !isSuperAdmin) {
      throw new UnauthorizedDocumentAccessError('Not authorized to delete this document.');
    }

    doc.isDeleted = true;
    await doc.save();

    await CloudinaryLifecycleService.enqueueAssetCleanup([
      {
        publicId: doc.cloudinaryPublicId,
        resourceType: 'image',
        deliveryType: 'authenticated',
        entityType: 'tenant_document',
        entityId: doc._id.toString(),
        reason: 'tenant_document_deleted',
        requestedBy: userContext.internalUserId,
      },
    ]);
  }

  /**
   * Generic file upload signature generator adhering to SRS Table 24 (POST /api/v1/uploads/signature).
   */
  public static async generateGenericUploadSignature(
    dto: UploadSignatureRequestDto,
    userContext: UserAuthorizationContext
  ): Promise<UploadSignatureResult> {
    // Policy check based on role and folder prefix (SRS §7.7, Table 24)
    const folder = dto.folder.trim();

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (folder.includes('..')) {
        throw new UnauthorizedDocumentAccessError('Invalid folder path.');
      }
      const allowedStudentPrefix = `students/${userContext.internalUserId}`;
      const isStudentFolder = folder === allowedStudentPrefix || folder.startsWith(`${allowedStudentPrefix}/`);
      let isOwnTenantFolder = false;

      if (!isStudentFolder) {
        const ownTenants = await TenantModel.find({
          userId: new Types.ObjectId(userContext.internalUserId),
          isDeleted: { $ne: true },
        })
          .select('_id propertyId')
          .lean();

        isOwnTenantFolder = ownTenants.some((t) => {
          const tenantPrefix = `properties/${t.propertyId.toString()}/tenants/${t._id.toString()}`;
          return folder === tenantPrefix || folder.startsWith(`${tenantPrefix}/`);
        });
      }

      if (!isStudentFolder && !isOwnTenantFolder) {
        throw new UnauthorizedDocumentAccessError('Students can only upload into authorized student/tenant folders.');
      }
    }

    return generateUploadSignature({
      folder,
      resourceType: dto.category === 'image' ? 'image' : 'image', // Cloudinary manages PDFs and images under image resourceType
      accessMode: 'authenticated',
      publicId: dto.publicId,
      allowedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    });
  }

  /**
   * Generic private file access generator adhering to SRS Table 24 (GET /api/v1/files/:assetId/access).
   */
  public static async getFileAssetAccess(
    assetId: string,
    userContext: UserAuthorizationContext
  ): Promise<DocumentAccessResult> {
    if (!assetId || !assetId.trim()) {
      throw new DocumentNotFoundError('Asset ID is required.');
    }

    // Check if asset exists in AgreementModel or TenantDocumentModel to verify authorized access
    const [agreement, tenantDoc] = await Promise.all([
      AgreementModel.findOne({ documentAssetId: assetId, isDeleted: { $ne: true } }).lean(),
      TenantDocumentModel.findOne({ cloudinaryPublicId: assetId, isDeleted: { $ne: true } }).lean(),
    ]);

    let isAuthorized = false;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      isAuthorized = true;
    } else if (agreement) {
      // Check agreement scope
      if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
        const tenant = await TenantModel.findById(agreement.tenantId).lean();
        if (tenant && tenant.userId && tenant.userId.toString() === userContext.internalUserId) {
          isAuthorized = true;
        }
      } else {
        const property = await PropertyModel.findById(agreement.propertyId).lean();
        if (property) {
          if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER && property.ownerId.toString() === userContext.internalUserId) {
            isAuthorized = true;
          } else if (
            userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER &&
            isCityInAssignedScope(
              property.city,
              userContext.activeRoleAssignment.scopeIds || [],
              userContext.activeRoleAssignment.scopeType
            )
          ) {
            isAuthorized = true;
          } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN && userContext.activeRoleAssignment.scopeIds?.includes(property._id.toString())) {
            isAuthorized = true;
          }
        }
      }
    } else if (tenantDoc) {
      // Check tenant doc scope
      if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
        const tenant = await TenantModel.findById(tenantDoc.tenantId).lean();
        if (tenant && tenant.userId && tenant.userId.toString() === userContext.internalUserId) {
          isAuthorized = true;
        }
      } else {
        const property = await PropertyModel.findById(tenantDoc.propertyId).lean();
        if (property) {
          if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER && property.ownerId.toString() === userContext.internalUserId) {
            isAuthorized = true;
          } else if (
            userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER &&
            isCityInAssignedScope(
              property.city,
              userContext.activeRoleAssignment.scopeIds || [],
              userContext.activeRoleAssignment.scopeType
            )
          ) {
            isAuthorized = true;
          } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN && userContext.activeRoleAssignment.scopeIds?.includes(property._id.toString())) {
            isAuthorized = true;
          }
        }
      }
    }

    if (!isAuthorized) {
      throw new DocumentNotFoundError();
    }

    const accessUrl = getProtectedAssetUrl(assetId, {
      expiresInSeconds: 300,
      format: tenantDoc?.format,
    });

    return {
      accessUrl,
      expiresInSeconds: 300,
      publicId: assetId,
    };
  }
}
