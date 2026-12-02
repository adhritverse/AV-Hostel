import { Types } from 'mongoose';
import {
  OwnerProfileModel,
  IOwnerProfile,
  IOwnerContact,
  OwnerVerificationStatus,
} from '../../../database/models/owners/OwnerProfile';
import { UserRoleAssignmentModel, RoleModel } from '../../../database/models/access-control';
import { UserModel } from '../../../database/models/users/User';
import { PropertyModel } from '../../../database/models/properties/Property';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { CityModel } from '../../../database/models/cities/City';
import { withTransaction } from '../../../database/transaction';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { buildCitiesRegex, isCityInAssignedScope } from '../../../shared/city-scope.utils';
import {
  SanitizedOwnerProfile,
  OnboardingStateSummary,
} from '../types';
import {
  CreateOwnerProfileDto,
  UpdateOwnerProfileDto,
} from '../validation/owner.validation';
import {
  validateOwnerDocumentRefs,
  validateOwnerKycCompleteness,
  OwnerKycValidationError,
  OwnerDocumentOwnershipError,
} from '../validation/owner-kyc.validator';

export { OwnerKycValidationError, OwnerDocumentOwnershipError };

export class OwnerScopeForbiddenError extends Error {
  constructor(message = 'Access denied: Owner profile is outside your assigned scope.') {
    super(message);
    this.name = 'OwnerScopeForbiddenError';
  }
}

export class OwnerProfileNotFoundError extends Error {
  constructor(message = 'Owner profile not found. Please complete profile initialization.') {
    super(message);
    this.name = 'OwnerProfileNotFoundError';
  }
}

export class OwnerProfileAlreadyExistsError extends Error {
  constructor(message = 'Owner profile already exists for this user account.') {
    super(message);
    this.name = 'OwnerProfileAlreadyExistsError';
  }
}

export class UnauthorizedOwnerRoleError extends Error {
  constructor(message = 'User does not possess an active Hostel Owner role assignment.') {
    super(message);
    this.name = 'UnauthorizedOwnerRoleError';
  }
}

export function sanitizeOwnerProfile(doc: IOwnerProfile): SanitizedOwnerProfile {
  const onboardingState: OnboardingStateSummary = {
    profileExists: true,
    profileComplete: Boolean(doc.businessName && doc.businessName.trim().length >= 2),
    hasDocuments: Boolean(doc.documentRefs && doc.documentRefs.length > 0),
    verificationStatus: doc.verificationStatus,
    isVerified: doc.verificationStatus === 'verified',
  };

  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    businessName: doc.businessName,
    contact: {
      phone: doc.contact?.phone || undefined,
      alternatePhone: doc.contact?.alternatePhone || undefined,
      email: doc.contact?.email || undefined,
      address: doc.contact?.address || undefined,
      city: doc.contact?.city || undefined,
      state: doc.contact?.state || undefined,
      pincode: doc.contact?.pincode || undefined,
    },
    verificationStatus: doc.verificationStatus,
    documentRefs: (doc.documentRefs || []).map((d) => ({
      assetId: d.assetId,
      documentType: d.documentType,
      originalFilename: d.originalFilename || undefined,
      resourceType: d.resourceType || undefined,
      accessMode: d.accessMode || undefined,
      uploadedAt: d.uploadedAt,
    })),
    onboardingState,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class OwnerKycConflictError extends Error {
  constructor(message = 'Owner KYC status was concurrently modified. Please retry.') {
    super(message);
    this.name = 'OwnerKycConflictError';
  }
}

export class OwnerProfileService {
  /**
   * Retrieve the authenticated Owner's profile and onboarding state.
   */
  public static async getProfile(userId: string): Promise<SanitizedOwnerProfile> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new OwnerProfileNotFoundError();
    }

    const profile = await OwnerProfileModel.findOne({ userId: new Types.ObjectId(userId) });
    if (!profile) {
      throw new OwnerProfileNotFoundError();
    }

    return sanitizeOwnerProfile(profile);
  }

  /**
   * Create or initialize the Owner profile for an authenticated user with active Hostel Owner role.
   */
  public static async initializeProfile(
    userId: string,
    dto: CreateOwnerProfileDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedOwnerProfile> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new Error('Invalid user ID.');
    }

    const userObjectId = new Types.ObjectId(userId);

    // 1. Verify user has active hostel_owner role assignment
    if (userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER && userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN) {
      throw new UnauthorizedOwnerRoleError();
    }

    const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER });
    if (ownerRole) {
      const hasOwnerAssignment = await UserRoleAssignmentModel.exists({
        userId: userObjectId,
        roleId: ownerRole._id,
        isActive: true,
      });

      if (!hasOwnerAssignment && userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
        throw new UnauthorizedOwnerRoleError();
      }
    }

    // 2. Check for duplicate profile
    const existing = await OwnerProfileModel.findOne({ userId: userObjectId });
    if (existing) {
      throw new OwnerProfileAlreadyExistsError();
    }

    // 2b. Validate document references (format, supported type, duplicates, ownership)
    await validateOwnerDocumentRefs(userObjectId, dto.documentRefs || [], []);

    // 3. Create initial profile with verificationStatus: 'pending' (SRS §9)
    const contactData = dto.contact ? { ...dto.contact } : {};
    if (contactData.city || contactData.cityId) {
      const candidateCity = contactData.city?.trim();
      let cityDoc = null;
      if (contactData.cityId && Types.ObjectId.isValid(contactData.cityId)) {
        cityDoc = await CityModel.findById(contactData.cityId);
      }
      if (!cityDoc && candidateCity) {
        cityDoc = await CityModel.findOne({
          $or: [
            { normalizedName: candidateCity.toLowerCase() },
            { name: new RegExp(`^${candidateCity}$`, 'i') },
          ],
        });
      }
      if (cityDoc) {
        if (cityDoc.status !== 'active') {
          throw new Error(`Cannot associate profile with deactivated city '${cityDoc.name}'.`);
        }
        contactData.city = cityDoc.name;
        contactData.cityId = cityDoc._id as any;
        if (!contactData.state && cityDoc.state) {
          contactData.state = cityDoc.state;
        }
      }
    }

    const profile = await OwnerProfileModel.create({
      userId: userObjectId,
      businessName: dto.businessName.trim(),
      contact: contactData,
      verificationStatus: 'pending',
      documentRefs: (dto.documentRefs || []).map((d) => ({
        assetId: d.assetId.trim(),
        documentType: d.documentType.trim(),
        originalFilename: d.originalFilename?.trim(),
        resourceType: d.resourceType,
        accessMode: d.accessMode,
        uploadedAt: new Date(),
      })),
    });

    return sanitizeOwnerProfile(profile);
  }

  /**
   * Update permitted fields of the authenticated Owner's profile.
   */
  public static async updateProfile(
    userId: string,
    dto: UpdateOwnerProfileDto
  ): Promise<SanitizedOwnerProfile> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new OwnerProfileNotFoundError();
    }

    const profile = await OwnerProfileModel.findOne({ userId: new Types.ObjectId(userId) });
    if (!profile) {
      throw new OwnerProfileNotFoundError();
    }

    const previousStatus = profile.verificationStatus;
    let kycSensitiveChanged = false;

    // 1. Update businessName if provided
    if (dto.businessName !== undefined) {
      const trimmedName = dto.businessName.trim();
      if (trimmedName !== profile.businessName) {
        kycSensitiveChanged = true;
      }
      profile.businessName = trimmedName;
    }

    // 2. Update contact if provided
    if (dto.contact !== undefined) {
      const mergedContact: IOwnerContact = {
        phone: dto.contact.phone !== undefined ? dto.contact.phone : profile.contact?.phone,
        alternatePhone: dto.contact.alternatePhone !== undefined ? dto.contact.alternatePhone : profile.contact?.alternatePhone,
        email: dto.contact.email !== undefined ? dto.contact.email : profile.contact?.email,
        address: dto.contact.address !== undefined ? dto.contact.address : profile.contact?.address,
        city: dto.contact.city !== undefined ? dto.contact.city : profile.contact?.city,
        cityId: profile.contact?.cityId || null,
        state: dto.contact.state !== undefined ? dto.contact.state : profile.contact?.state,
        pincode: dto.contact.pincode !== undefined ? dto.contact.pincode : profile.contact?.pincode,
      };

      if (dto.contact.city || dto.contact.cityId) {
        const candidateCity = dto.contact.city?.trim() || profile.contact?.city;
        let cityDoc = null;
        if (dto.contact.cityId && Types.ObjectId.isValid(dto.contact.cityId)) {
          cityDoc = await CityModel.findById(dto.contact.cityId);
        }
        if (!cityDoc && candidateCity) {
          cityDoc = await CityModel.findOne({
            $or: [
              { normalizedName: candidateCity.toLowerCase() },
              { name: new RegExp(`^${candidateCity}$`, 'i') },
            ],
          });
        }
        if (cityDoc) {
          if (cityDoc.status !== 'active') {
            throw new Error(`Cannot associate profile with deactivated city '${cityDoc.name}'.`);
          }
          mergedContact.city = cityDoc.name;
          mergedContact.cityId = cityDoc._id as Types.ObjectId;
          if (!mergedContact.state && cityDoc.state) {
            mergedContact.state = cityDoc.state;
          }
        }
      }

      // Check if any KYC-sensitive contact fields changed (alternatePhone is non-KYC)
      const prevContact = profile.contact || {};
      if (
        (dto.contact.phone !== undefined && dto.contact.phone !== prevContact.phone) ||
        (dto.contact.email !== undefined && dto.contact.email !== prevContact.email) ||
        (dto.contact.address !== undefined && dto.contact.address !== prevContact.address) ||
        (dto.contact.city !== undefined && dto.contact.city !== prevContact.city) ||
        (dto.contact.state !== undefined && dto.contact.state !== prevContact.state) ||
        (dto.contact.pincode !== undefined && dto.contact.pincode !== prevContact.pincode) ||
        (dto.contact.cityId !== undefined &&
          String(dto.contact.cityId || '') !== String(prevContact.cityId || ''))
      ) {
        kycSensitiveChanged = true;
      }

      profile.contact = mergedContact;
    }

    // 3. Update documentRefs if provided (appends new references after validation)
    if (dto.documentRefs !== undefined && dto.documentRefs.length > 0) {
      await validateOwnerDocumentRefs(
        profile.userId,
        dto.documentRefs,
        profile.documentRefs || []
      );
      const newRefs = dto.documentRefs.map((d) => ({
        assetId: d.assetId.trim(),
        documentType: d.documentType.trim(),
        originalFilename: d.originalFilename?.trim(),
        resourceType: d.resourceType,
        accessMode: d.accessMode,
        uploadedAt: new Date(),
      }));
      profile.documentRefs = [...(profile.documentRefs || []), ...newRefs];
      kycSensitiveChanged = true;
    }

    // 4. Trigger re-verification if a verified profile had KYC-sensitive changes
    const reVerificationTriggered = previousStatus === 'verified' && kycSensitiveChanged;
    if (reVerificationTriggered) {
      profile.verificationStatus = 'pending';
    }

    await withTransaction(async (session) => {
      await profile.save(session ? { session } : undefined);

      if (reVerificationTriggered) {
        try {
          await AuditLogModel.create(
            [
              {
                actorId: new Types.ObjectId(userId),
                activeRole: ROLE_KEYS.HOSTEL_OWNER,
                action: 'owner.kyc.reverification_triggered',
                entityType: 'owner_profile',
                entityId: profile._id.toString(),
                scope: 'self',
                reason: 'KYC-sensitive profile fields or documents updated',
                before: { verificationStatus: previousStatus },
                after: { verificationStatus: 'pending' },
                occurredAt: new Date(),
              },
            ],
            session ? { session } : undefined
          );
        } catch (auditError) {
          // Standalone MongoDB consistency policy (session === null):
          // NEVER restore 'verified' after KYC-sensitive changes have been persisted.
          // Fail closed: keep verificationStatus = 'pending' and propagate the audit error
          // so the caller knows audit persistence failed.
          throw auditError;
        }
      }
    });

    return sanitizeOwnerProfile(profile);
  }

  /**
   * Retrieve current onboarding state summary.
   */
  public static async getOnboardingStatus(userId: string): Promise<OnboardingStateSummary> {
    if (!Types.ObjectId.isValid(userId)) {
      return {
        profileExists: false,
        profileComplete: false,
        hasDocuments: false,
        verificationStatus: 'uninitialized',
        isVerified: false,
      };
    }

    const profile = await OwnerProfileModel.findOne({ userId: new Types.ObjectId(userId) });
    if (!profile) {
      return {
        profileExists: false,
        profileComplete: false,
        hasDocuments: false,
        verificationStatus: 'uninitialized',
        isVerified: false,
      };
    }

    return {
      profileExists: true,
      profileComplete: Boolean(profile.businessName && profile.businessName.trim().length >= 2),
      hasDocuments: Boolean(profile.documentRefs && profile.documentRefs.length > 0),
      verificationStatus: profile.verificationStatus,
      isVerified: profile.verificationStatus === 'verified',
    };
  }

  /**
   * List owner profiles in the onboarding and KYC verification queue (SRS §4.2, §4.3).
   * Filtered by municipal city scope for Platform Manager, or global for Super Admin.
   */
  public static async listOnboardingQueue(
    userContext: UserAuthorizationContext,
    query: { status?: string; search?: string; page?: number; limit?: number } = {}
  ): Promise<{
    items: Array<SanitizedOwnerProfile & { user?: { email: string; fullName?: string; phone?: string; status: string }; propertiesCount: number }>;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};

    // 1. Scope isolation: Platform Manager limited to assigned scope (city or property)
    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];

      if (scopeType === 'assigned_property' && scopeIds.length > 0) {
        // Property-scoped PM: derive owners from their assigned properties only
        const propertyObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const matchingProperties = await PropertyModel.find({
          _id: { $in: propertyObjectIds },
          isDeleted: { $ne: true },
        }).select('ownerId').lean();
        const ownerUserIds = matchingProperties.map((p) => p.ownerId);
        filter.userId = { $in: ownerUserIds };
      } else if (scopeType === 'assigned_city' && scopeIds.length > 0) {
        // Support both city names and city ObjectIds in scopeIds
        const cityObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const matchedCities = await CityModel.find({ _id: { $in: cityObjectIds } }).select('name').lean();
        const resolvedCityNames = matchedCities.map((c) => c.name);
        const literalCityNames = scopeIds.filter((id) => !Types.ObjectId.isValid(id));
        const allCityNames = Array.from(new Set([...literalCityNames, ...resolvedCityNames]));

        const cityRegex = buildCitiesRegex(allCityNames);

        const propFilter: Record<string, any> = { isDeleted: { $ne: true } };
        const propOrConditions: Array<Record<string, any>> = [];
        if (cityRegex) propOrConditions.push({ city: cityRegex });
        if (cityObjectIds.length > 0) propOrConditions.push({ cityId: { $in: cityObjectIds } });
        if (propOrConditions.length > 0) propFilter.$or = propOrConditions;

        const matchingProperties = await PropertyModel.find(propFilter).select('ownerId').lean();
        const ownerUserIdsFromProps = matchingProperties.map((p) => p.ownerId);

        const orConditions: Array<Record<string, any>> = [];
        if (cityRegex) orConditions.push({ 'contact.city': cityRegex });
        if (cityObjectIds.length > 0) orConditions.push({ 'contact.cityId': { $in: cityObjectIds } });
        if (ownerUserIdsFromProps.length > 0) orConditions.push({ userId: { $in: ownerUserIdsFromProps } });

        if (orConditions.length > 0) {
          filter.$or = orConditions;
        } else {
          // Assigned cities exist but no matching cities found in database
          filter.userId = { $in: [] };
        }
      }
    }

    // 2. Status filter
    if (query.status && query.status !== 'all') {
      filter.verificationStatus = query.status;
    }

    // 3. Search query
    if (query.search && query.search.trim()) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const searchCondition = {
        $or: [
          { businessName: { $regex: searchRegex } },
          { 'contact.email': { $regex: searchRegex } },
          { 'contact.phone': { $regex: searchRegex } },
          { 'contact.city': { $regex: searchRegex } },
        ],
      };

      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, searchCondition];
        delete filter.$or;
      } else {
        filter.$or = searchCondition.$or;
      }
    }

    const [total, profileDocs] = await Promise.all([
      OwnerProfileModel.countDocuments(filter),
      OwnerProfileModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const userIds = profileDocs.map((p) => p.userId);
    const [userDocs, propertyCounts] = await Promise.all([
      UserModel.find({ _id: { $in: userIds } }).select('_id email fullName phone status').lean(),
      PropertyModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { ownerId: { $in: userIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$ownerId', count: { $sum: 1 } } },
      ]),
    ]);

    const userMap = new Map<string, any>(userDocs.map((u) => [u._id.toString(), u]));
    const propCountMap = new Map<string, number>(propertyCounts.map((pc) => [pc._id.toString(), pc.count]));

    const items = profileDocs.map((doc) => {
      const sanitized = sanitizeOwnerProfile(doc as any);
      const user = userMap.get(doc.userId.toString());
      return {
        ...sanitized,
        user: user
          ? {
              email: user.email,
              fullName: user.fullName || undefined,
              phone: user.phone || undefined,
              status: user.status,
            }
          : undefined,
        propertiesCount: propCountMap.get(doc.userId.toString()) || 0,
      };
    });

    const totalPages = Math.ceil(total / limit) || 0;

    return {
      items,
      pagination: { page, limit, total, totalPages },
    };
  }

  /**
   * Issue an authoritative verification decision on an owner's KYC profile (SRS §4.2, §4.3).
   */
  public static async reviewOwnerKyc(
    profileId: string,
    newStatus: 'verified' | 'rejected' | 'pending',
    reason: string | undefined,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedOwnerProfile> {
    if (!Types.ObjectId.isValid(profileId)) {
      throw new OwnerProfileNotFoundError('Invalid owner profile ID.');
    }

    const profile = await OwnerProfileModel.findById(profileId);
    if (!profile) {
      throw new OwnerProfileNotFoundError();
    }

    // Fail-closed scope check for Platform Manager
    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignment = userContext.activeRoleAssignment;
      const scopeType = assignment?.scopeType;
      const scopeIds = assignment?.scopeIds || [];

      if (!assignment || !scopeType) {
        throw new OwnerScopeForbiddenError('Access denied: Missing Platform Manager scope assignment.');
      }

      if (scopeType === 'assigned_property') {
        if (scopeIds.length === 0) {
          throw new OwnerScopeForbiddenError('Access denied: No properties assigned to your scope.');
        }
        // Property-scoped: validate property IDs before querying
        const propertyObjectIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        if (propertyObjectIds.length === 0) {
          throw new OwnerScopeForbiddenError('Access denied: No valid property IDs in your assigned scope.');
        }
        const ownsAssignedProp = await PropertyModel.exists({
          _id: { $in: propertyObjectIds },
          ownerId: profile.userId,
          isDeleted: { $ne: true },
        });
        if (!ownsAssignedProp) {
          throw new OwnerScopeForbiddenError('Access denied: Owner profile is outside your assigned property scope.');
        }
      } else if (scopeType === 'assigned_city') {
        if (scopeIds.length === 0) {
          throw new OwnerScopeForbiddenError('Access denied: No cities assigned to your scope.');
        }
        const cityRegex = buildCitiesRegex(scopeIds);
        const ownerCity = profile.contact?.city;
        const ownsPropInCity = cityRegex
          ? await PropertyModel.exists({
              ownerId: profile.userId,
              city: cityRegex,
              isDeleted: { $ne: true },
            })
          : false;
        const isOwnerCityInScope = isCityInAssignedScope(ownerCity, scopeIds, scopeType);
        if (!isOwnerCityInScope && !ownsPropInCity) {
          throw new OwnerScopeForbiddenError('Access denied: Owner profile is outside your assigned city scope.');
        }
      } else {
        throw new OwnerScopeForbiddenError(
          `Access denied: Unsupported Platform Manager scope type '${scopeType}' for KYC review.`
        );
      }
    }

    // Strict KYC completeness validation before allowing verification
    if (newStatus === 'verified') {
      await validateOwnerKycCompleteness(profile);
    }

    const previousStatus = profile.verificationStatus;
    const isRevocation = previousStatus === 'verified' && newStatus !== 'verified';
    profile.verificationStatus = newStatus;

    await withTransaction(async (session) => {
      const updatedProfile = await OwnerProfileModel.findOneAndUpdate(
        {
          _id: profile._id,
          verificationStatus: previousStatus,
        },
        {
          $set: { verificationStatus: newStatus },
          $inc: { __v: 1 },
        },
        {
          new: true,
          session: session ?? undefined,
        }
      );
      if (!updatedProfile) {
        throw new OwnerKycConflictError();
      }

      try {
        const auditEntries = [
          {
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: `owner.kyc.${newStatus}`,
            entityType: 'owner_profile',
            entityId: profile._id.toString(),
            scope: userContext.activeRoleAssignment?.scopeType || 'global',
            reason: reason || `Owner KYC transitioned to ${newStatus}`,
            before: { verificationStatus: previousStatus },
            after: { verificationStatus: newStatus },
            occurredAt: new Date(),
          },
        ];

        if (isRevocation) {
          auditEntries.push({
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: 'owner.kyc.listing_restriction',
            entityType: 'owner_profile',
            entityId: profile._id.toString(),
            scope: userContext.activeRoleAssignment?.scopeType || 'global',
            reason:
              reason ||
              `Public listing discovery restricted because Owner KYC transitioned from verified to ${newStatus}`,
            before: { verificationStatus: previousStatus },
            after: { verificationStatus: newStatus },
            occurredAt: new Date(),
          });
        }

        await AuditLogModel.create(auditEntries, session ? { session } : undefined);
      } catch (auditError) {
        // On standalone MongoDB (session === null), roll back status change so we never
        // report a fully audited operation when its audit event was not persisted.
        if (!session) {
          profile.verificationStatus = previousStatus;
          await OwnerProfileModel.findOneAndUpdate(
            { _id: profile._id },
            { $set: { verificationStatus: previousStatus }, $inc: { __v: 1 } }
          );
        }
        throw auditError;
      }
    });

    return sanitizeOwnerProfile(profile);
  }
}
