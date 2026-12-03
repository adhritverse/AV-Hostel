import { Types } from 'mongoose';
import { PropertyModel, IProperty } from '../../../database/models/properties/Property';
import { OwnerProfileModel, IOwnerProfile } from '../../../database/models/owners/OwnerProfile';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { NotificationService } from '../../notifications/services/notification.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { sanitizeProperty, OwnerKycNotVerifiedError } from '../../properties/services/property.service';
import { sanitizeOwnerProfile } from '../../owners/services/owner-profile.service';
import { getProtectedAssetUrl, isCloudinaryConfigured } from '../../../services/cloudinary.service';
import { buildCitiesRegex, isCityInAssignedScope } from '../../../shared/city-scope.utils';
import { withRequiredTransaction } from '../../../database/transaction';
import {
  VerificationQueueQueryDto,
  VerificationDecisionDto,
} from '../validation/operations.validation';
import {
  VerificationQueueResult,
  VerificationQueueItem,
  VerificationReviewDetail,
  ReviewPropertyMedia,
  OwnerKycReviewSummary,
} from '../types';

export class PropertyNotFoundError extends Error {
  constructor(message = 'Property not found.') {
    super(message);
    this.name = 'PropertyNotFoundError';
  }
}

export class UnauthorizedReviewerError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to review property.') {
    super(message);
    this.name = 'UnauthorizedReviewerError';
  }
}

export class InvalidPropertyWorkflowStateError extends Error {
  constructor(message = 'Invalid property workflow state for review or decision.') {
    super(message);
    this.name = 'InvalidPropertyWorkflowStateError';
  }
}

export class VerificationOperationsService {
  /**
   * Helper to evaluate whether reviewer has explicit permission or Super Admin authority.
   */
  private static hasPermission(
    userContext: UserAuthorizationContext,
    permissionKey: string
  ): boolean {
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return true;
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const grant = userContext.explicitGrants.get(permissionKey);
      if (grant && grant.effect === 'allow') {
        return true;
      }

      // If checking view authority, allow if manager has approve or reject delegation
      if (permissionKey === SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW) {
        const canApprove = userContext.explicitGrants.get(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE)?.effect === 'allow';
        const canReject = userContext.explicitGrants.get(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT)?.effect === 'allow';
        return Boolean(canApprove || canReject);
      }
    }

    return false;
  }

  /**
   * Helper to check city scope for Platform Manager.
   */
  private static isPropertyInScope(
    userContext: UserAuthorizationContext,
    property: { _id?: Types.ObjectId | string; city: string }
  ): boolean {
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return true;
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];

      if (scopeType === 'assigned_property') {
        const propIdStr = property._id ? property._id.toString() : '';
        return scopeIds.includes(propIdStr);
      }

      if (scopeType === 'assigned_city') {
        if (scopeIds.length === 0) return false;
        return isCityInAssignedScope(property.city, scopeIds, scopeType);
      }

      return isCityInAssignedScope(
        property.city,
        scopeIds,
        scopeType
      );
    }

    return false;
  }

  private static isCityInScope(
    userContext: UserAuthorizationContext,
    city: string
  ): boolean {
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return true;
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        return true;
      }
      if (scopeType === 'assigned_city') {
        if (scopeIds.length === 0) return false;
        return isCityInAssignedScope(city, scopeIds, scopeType);
      }
      return isCityInAssignedScope(
        city,
        scopeIds,
        scopeType
      );
    }

    return false;
  }

  /**
   * GET /api/v1/operations/verifications
   * Retrieve verification queue visible within reviewer scope (SRS §4.3, §7.3).
   */
  public static async getVerificationQueue(
    userContext: UserAuthorizationContext,
    query: VerificationQueueQueryDto
  ): Promise<VerificationQueueResult> {
    // 1. Enforce view permission
    if (!this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW)) {
      throw new UnauthorizedReviewerError('Missing permission to view property verification queue.');
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, unknown> = {
      isDeleted: { $ne: true },
    };

    // 2. Scope isolation (SRS §4.3)
    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        const assignedPropIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        if (assignedPropIds.length === 0) {
          return {
            queue: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        mongoFilter._id = { $in: assignedPropIds };
      } else if (scopeType === 'assigned_city') {
        if (scopeIds.length === 0) {
          return {
            queue: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        const cityRegex = buildCitiesRegex(scopeIds);
        if (cityRegex) {
          mongoFilter.city = cityRegex;
        } else {
          mongoFilter.city = { $in: scopeIds };
        }
      }
    }

    // 3. Status filter: Default to reviewable & audit states (submitted, under_review, changes_requested, verified, rejected)
    if (query.status) {
      mongoFilter.verificationStatus = query.status;
    } else {
      mongoFilter.verificationStatus = {
        $in: ['submitted', 'under_review', 'changes_requested', 'verified', 'rejected'],
      };
    }

    // 4. City query filter
    if (query.city) {
      const requestedCity = query.city.trim();
      if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        if (!this.isCityInScope(userContext, requestedCity)) {
          return {
            queue: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
      }
      const cityFilterRegex = buildCitiesRegex([requestedCity]);
      if (cityFilterRegex) {
        mongoFilter.city = cityFilterRegex;
      }
    }

    // 5. Query execution
    const [total, properties] = await Promise.all([
      PropertyModel.countDocuments(mongoFilter),
      PropertyModel.find(mongoFilter)
        .sort({ submittedAt: 1, createdAt: 1 })
        .skip(skip)
        .limit(limit),
    ]);

    // 6. Join Owner Profile business names
    const ownerUserIds = properties.map((p) => p.ownerId);
    const ownerProfiles = await OwnerProfileModel.find({
      userId: { $in: ownerUserIds },
    });
    const ownerProfileMap = new Map<string, typeof ownerProfiles[0]>();
    for (const op of ownerProfiles) {
      ownerProfileMap.set(op.userId.toString(), op);
    }

    const queue: VerificationQueueItem[] = properties.map((p) => {
      const op = ownerProfileMap.get(p.ownerId.toString());
      return {
        id: p._id.toString(),
        name: p.name,
        slug: p.slug,
        city: p.city,
        locality: p.locality,
        propertyType: p.propertyType,
        genderCategory: p.genderCategory,
        verificationStatus: p.verificationStatus,
        submittedAt: p.submittedAt,
        owner: {
          id: op ? op._id.toString() : 'uninitialized',
          userId: p.ownerId.toString(),
          businessName: op ? op.businessName : 'Unknown Business',
          hasOwnerProfile: Boolean(op),
          kycVerificationStatus: op ? op.verificationStatus : 'missing',
          isKycVerified: op ? op.verificationStatus === 'verified' : false,
          contact: op
            ? {
                phone: op.contact?.phone || undefined,
                email: op.contact?.email || undefined,
                city: op.contact?.city || undefined,
              }
            : undefined,
        },
      };
    });

    const totalPages = Math.ceil(total / limit) || 0;

    return {
      queue,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  /**
   * GET /api/v1/operations/verifications/:id
   * Retrieve full property record, owner profile, and signed document references for verification review.
   */
  public static async getVerificationReviewDetail(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<VerificationReviewDetail> {
    if (!this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW)) {
      throw new UnauthorizedReviewerError('Missing permission to view property verification details.');
    }

    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    // Scope check for Platform Manager (SRS §4.3)
    if (!this.isPropertyInScope(userContext, property)) {
      // 404 to mitigate ID probing / enumeration (SRS §5.3)
      throw new PropertyNotFoundError();
    }

    // Only submitted, under_review, changes_requested, verified, or rejected properties are reviewable
    if (property.verificationStatus === 'unverified') {
      throw new InvalidPropertyWorkflowStateError('Draft/unverified properties cannot be reviewed in verification queue.');
    }

    // Atomically transition from 'submitted' to 'under_review' if currently 'submitted' (SRS §4.7)
    // Using findOneAndUpdate with condition { _id, verificationStatus: 'submitted' } avoids race conditions
    // between concurrent reviewers and prevents overwriting existing under_review or subsequent states.
    if (property.verificationStatus === 'submitted') {
      const updated = await PropertyModel.findOneAndUpdate(
        {
          _id: property._id,
          verificationStatus: 'submitted',
          isDeleted: { $ne: true },
        },
        {
          $set: { verificationStatus: 'under_review' },
        },
        { new: true }
      );
      if (updated) {
        property.verificationStatus = 'under_review';
      }
    }

    // Fetch corresponding Owner Profile
    const ownerProfileDoc = await OwnerProfileModel.findOne({
      userId: property.ownerId,
    });

    // Sanitize property and generate short-lived signed delivery URLs for private documents (SRS §7.7)
    const sanitizedProp = sanitizeProperty(property);
    const mediaWithSignedUrls: ReviewPropertyMedia[] = sanitizedProp.media.map((m) => {
      let signedUrl: string | undefined;
      if (m.category === 'document') {
        try {
          if (isCloudinaryConfigured()) {
            signedUrl = getProtectedAssetUrl(m.assetId, {
              resourceType: 'image',
              expiresInSeconds: 3600, // 1 hour short-lived delivery
            });
          }
        } catch {
          // Cloudinary not configured in test environment
        }
      }
      return {
        ...m,
        signedDeliveryUrl: signedUrl,
      };
    });

    return {
      property: {
        ...sanitizedProp,
        media: mediaWithSignedUrls,
      },
      ownerProfile: ownerProfileDoc ? sanitizeOwnerProfile(ownerProfileDoc) : null,
      ownerKycSummary: this.buildOwnerKycSummary(ownerProfileDoc),
    };
  }

  private static buildOwnerKycSummary(ownerProfileDoc: IOwnerProfile | null): OwnerKycReviewSummary {
    if (!ownerProfileDoc) {
      return {
        hasOwnerProfile: false,
        kycVerificationStatus: 'missing',
        isKycVerified: false,
        businessName: null,
        contact: null,
        profileCompleteness: {
          hasBusinessName: false,
          hasContactPhone: false,
          hasContactEmail: false,
          hasContactCity: false,
          isProfileComplete: false,
        },
        documentAvailability: {
          documentCount: 0,
          hasDocuments: false,
          documentTypes: [],
        },
        timestamps: {},
      };
    }

    const hasBusinessName = Boolean(ownerProfileDoc.businessName?.trim());
    const hasContactPhone = Boolean(ownerProfileDoc.contact?.phone?.trim());
    const hasContactEmail = Boolean(ownerProfileDoc.contact?.email?.trim());
    const hasContactCity = Boolean(ownerProfileDoc.contact?.city?.trim());
    const docTypes = Array.from(
      new Set((ownerProfileDoc.documentRefs || []).map((d) => d.documentType).filter(Boolean))
    );

    return {
      hasOwnerProfile: true,
      kycVerificationStatus: ownerProfileDoc.verificationStatus,
      isKycVerified: ownerProfileDoc.verificationStatus === 'verified',
      businessName: ownerProfileDoc.businessName || null,
      contact: {
        phone: ownerProfileDoc.contact?.phone || null,
        email: ownerProfileDoc.contact?.email || null,
        city: ownerProfileDoc.contact?.city || null,
      },
      profileCompleteness: {
        hasBusinessName,
        hasContactPhone,
        hasContactEmail,
        hasContactCity,
        isProfileComplete: hasBusinessName && hasContactPhone && hasContactEmail && hasContactCity,
      },
      documentAvailability: {
        documentCount: (ownerProfileDoc.documentRefs || []).length,
        hasDocuments: (ownerProfileDoc.documentRefs || []).length > 0,
        documentTypes: docTypes,
      },
      timestamps: {
        createdAt: ownerProfileDoc.createdAt,
        updatedAt: ownerProfileDoc.updatedAt,
      },
    };
  }

  /**
   * POST /api/v1/operations/verifications/:id/decision
   * Issue an authoritative verification decision on a property (SRS §4.3, §4.7, §7.3).
   * Supported decisions: 'approve' | 'reject' | 'request_changes'.
   */
  public static async makeVerificationDecision(
    propertyId: string,
    dto: VerificationDecisionDto,
    userContext: UserAuthorizationContext
  ): Promise<VerificationReviewDetail> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    // 1. Enforce permission matching the decision action (SRS §5.2)
    if (dto.decision === 'approve') {
      if (!this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE)) {
        throw new UnauthorizedReviewerError('Missing permission to approve property verification.');
      }
    } else if (dto.decision === 'reject') {
      if (!this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT)) {
        throw new UnauthorizedReviewerError('Missing permission to reject property verification.');
      }
    } else if (dto.decision === 'request_changes') {
      // Reviewer must have reject or approve authority to request changes
      const canDecide =
        this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE) ||
        this.hasPermission(userContext, SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT);
      if (!canDecide) {
        throw new UnauthorizedReviewerError('Missing permission to request changes on property verification.');
      }
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    // 2. Enforce scope
    if (!this.isPropertyInScope(userContext, property)) {
      throw new PropertyNotFoundError();
    }

    // 3. Workflow preconditions (SRS §4.7)
    // Property must be in 'submitted' or 'under_review' to receive a decision
    if (
      property.verificationStatus !== 'submitted' &&
      property.verificationStatus !== 'under_review'
    ) {
      throw new InvalidPropertyWorkflowStateError(
        `Property cannot receive decision from current verification status: ${property.verificationStatus}`
      );
    }

    // 3b. Mandatory Owner KYC gate for approval (SRS §4.3)
    if (dto.decision === 'approve') {
      const ownerProfile = await OwnerProfileModel.findOne({ userId: property.ownerId });
      if (!ownerProfile) {
        throw new OwnerKycNotVerifiedError('missing');
      }
      if (ownerProfile.verificationStatus !== 'verified') {
        throw new OwnerKycNotVerifiedError(ownerProfile.verificationStatus);
      }
    }

    // 4. Apply transition
    let targetStatus: IProperty['verificationStatus'];
    if (dto.decision === 'approve') {
      targetStatus = 'verified';
    } else if (dto.decision === 'reject') {
      targetStatus = 'rejected';
    } else {
      targetStatus = 'changes_requested';
    }

    const previousStatus = property.verificationStatus;
    const previousDecision = property.verificationDecision;
    const decisionReason = dto.reason?.trim();
    const decidedByObjId = new Types.ObjectId(userContext.internalUserId);

    property.verificationStatus = targetStatus;
    property.verificationDecision = {
      decision: dto.decision,
      reason: decisionReason,
      decidedBy: decidedByObjId,
      decidedAt: new Date(),
    };

    if (!property.verificationHistory) {
      property.verificationHistory = [];
    }

    property.verificationHistory.push({
      status: targetStatus,
      decision: dto.decision,
      reason: decisionReason,
      actorId: decidedByObjId,
      occurredAt: new Date(),
    });

    // Lifecycle status remains separate ('draft' remains 'draft')
    await withRequiredTransaction(async (session) => {
      if (dto.decision === 'approve') {
        const lockedOwnerProfile = await OwnerProfileModel.findOneAndUpdate(
          {
            userId: property.ownerId,
            verificationStatus: 'verified',
          },
          {
            $inc: { __v: 1 },
          },
          {
            new: true,
            session,
          }
        );
        if (!lockedOwnerProfile) {
          const latestProfile = await OwnerProfileModel.findOne({ userId: property.ownerId }).session(session);
          throw new OwnerKycNotVerifiedError(
            latestProfile ? latestProfile.verificationStatus : 'missing'
          );
        }
      }

      await property.save({ session });

      await AuditLogModel.create(
        [
          {
            actorId: decidedByObjId,
            activeRole: userContext.activeRole,
            action: `property.verification.${dto.decision}`,
            entityType: 'property',
            entityId: property._id.toString(),
            scope: userContext.activeRoleAssignment.scopeType,
            reason: decisionReason || `Property verification decision: ${dto.decision}`,
            before: { verificationStatus: previousStatus },
            after: { verificationStatus: targetStatus },
            occurredAt: new Date(),
          },
        ],
        { session }
      );
    });

    const ownerProfileDoc = await OwnerProfileModel.findOne({
      userId: property.ownerId,
    });

    // Notify property owner post-commit of verification decision
    const decisionTitle =
      dto.decision === 'approve'
        ? 'Property Verification Approved'
        : dto.decision === 'reject'
        ? 'Property Verification Rejected'
        : 'Property Verification: Changes Requested';
    void NotificationService.notifyUser(
      property.ownerId,
      'system',
      decisionTitle,
      `Your property "${property.name}" verification status is now ${targetStatus}${decisionReason ? `: ${decisionReason}` : '.'}`,
      'property',
      property._id
    );

    const sanitizedProp = sanitizeProperty(property);
    return {
      property: {
        ...sanitizedProp,
        media: sanitizedProp.media,
      },
      ownerProfile: ownerProfileDoc ? sanitizeOwnerProfile(ownerProfileDoc) : null,
      ownerKycSummary: this.buildOwnerKycSummary(ownerProfileDoc),
    };
  }
}
