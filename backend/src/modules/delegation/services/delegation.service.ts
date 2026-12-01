import { Types } from 'mongoose';
import { UserModel, IUser } from '../../../database/models/users/User';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  IRole,
} from '../../../database/models/access-control';
import { PropertyModel } from '../../../database/models/properties/Property';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { CityModel } from '../../../database/models/cities/City';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { NotificationService } from '../../notifications/services/notification.service';
import { normalizeEmail } from '../../../shared/email-normalization.utils';
import {
  buildCitiesRegex,
  isCityInAssignedScope,
  normalizeCityKey,
} from '../../../shared/city-scope.utils';
import {
  ROLE_KEYS,
  RoleKey,
  ScopeType,
  SYSTEM_ROLES,
  UserAuthorizationContext,
} from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import {
  DelegationAuditMetadata,
  DelegationCandidate,
  DelegatedOwnerSummary,
  DelegatedWardenSummary,
  PaginationSummary,
  ScopedPropertyOption,
} from '../types';
import {
  AssignHostelOwnerDto,
  AssignWardenDto,
  CandidateSearchQueryDto,
  DelegationListQueryDto,
  UpdateWardenPropertiesDto,
} from '../validation/delegation.validation';

export class DelegationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DelegationValidationError';
  }
}

export class DelegationNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DelegationNotFoundError';
  }
}

export class DelegationForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DelegationForbiddenError';
  }
}

export class DelegationScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DelegationScopeError';
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class DelegationService {
  /**
   * Ensure the canonical system role document exists in MongoDB.
   */
  private static async ensureRoleDocument(roleKey: RoleKey): Promise<IRole> {
    let role = await RoleModel.findOne({ key: roleKey });
    if (!role) {
      const meta = SYSTEM_ROLES[roleKey];
      role = await RoleModel.create({
        key: meta.key,
        name: meta.name,
        description: meta.description,
        isSystemRole: true,
      });
    }
    return role as unknown as IRole;
  }

  /**
   * Resolve a registered user safely by userId or normalized email without creating duplicate records.
   */
  private static async resolveTargetUser(input: {
    userId?: string;
    email?: string;
  }): Promise<IUser> {
    let user: IUser | null = null;

    if (input.userId) {
      if (!Types.ObjectId.isValid(input.userId)) {
        throw new DelegationValidationError('Invalid target user ID.');
      }
      user = await UserModel.findById(input.userId);
    } else if (input.email) {
      let normalized: string;
      try {
        normalized = normalizeEmail(input.email);
      } catch {
        throw new DelegationValidationError('Please provide a valid email address.');
      }
      user = await UserModel.findOne({
        $or: [{ normalizedEmail: normalized }, { email: normalized }],
      });
    }

    if (!user) {
      throw new DelegationNotFoundError(
        'Registered user account not found. Ask the user to sign in once before role assignment.'
      );
    }

    if (user.status !== 'active') {
      throw new DelegationForbiddenError(
        `Cannot modify role for ${user.status} user account.`
      );
    }

    return user;
  }

  /**
   * Atomically replace a user's single role assignment under the ONE-USER-ONE-ROLE model.
   */
  private static async replaceUserRoleAssignment(params: {
    targetUserId: Types.ObjectId;
    roleKey: RoleKey;
    scopeType: ScopeType;
    scopeIds: string[];
    assignedByUserId: string;
  }): Promise<{ previousRoleKey?: RoleKey; previousScopeIds: string[] }> {
    const existingAssignment = await UserRoleAssignmentModel.findOne({
      userId: params.targetUserId,
    }).populate<{ roleId: IRole }>('roleId');

    const previousRoleKey = (existingAssignment?.roleId as IRole)?.key;
    const previousScopeIds = existingAssignment?.scopeIds || [];

    const existingAssignments = await UserRoleAssignmentModel.find({
      userId: params.targetUserId,
    }).select('_id');
    const oldIds = existingAssignments.map((a) => a._id);

    if (oldIds.length > 0) {
      await PermissionGrantModel.deleteMany({ roleAssignmentId: { $in: oldIds } });
      await UserRoleAssignmentModel.deleteMany({ userId: params.targetUserId });
    }

    const targetRole = await this.ensureRoleDocument(params.roleKey);
    await UserRoleAssignmentModel.create({
      userId: params.targetUserId,
      roleId: targetRole._id,
      scopeType: params.scopeType,
      scopeIds: Array.from(new Set(params.scopeIds)),
      isActive: true,
      assignedBy: Types.ObjectId.isValid(params.assignedByUserId)
        ? new Types.ObjectId(params.assignedByUserId)
        : undefined,
    });

    return { previousRoleKey, previousScopeIds };
  }

  /**
   * Persist immutable audit log entry for delegation mutations (non-blocking if transient storage error).
   */
  private static async recordAuditLog(params: {
    actorContext: UserAuthorizationContext;
    action: string;
    entityId: string;
    scope: string;
    reason?: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    meta?: DelegationAuditMetadata;
  }): Promise<void> {
    try {
      await AuditLogModel.create({
        actorId: new Types.ObjectId(params.actorContext.internalUserId),
        activeRole: params.actorContext.activeRole,
        action: params.action,
        entityType: 'user',
        entityId: params.entityId,
        scope: params.scope,
        reason: params.reason,
        before: params.before,
        after: params.after,
        ip: params.meta?.ip,
        userAgent: params.meta?.userAgent,
        requestId: params.meta?.requestId,
        occurredAt: new Date(),
      });
    } catch {
      // Audit logging errors must not corrupt completed role transitions
    }
  }

  /**
   * Verify that the calling Platform Manager has non-empty assigned_city scope and onboarding permission.
   */
  private static assertPmAuthority(
    pmContext: UserAuthorizationContext,
    mode: 'view' | 'manage'
  ): string[] {
    if (pmContext.activeRole !== ROLE_KEYS.PLATFORM_MANAGER) {
      throw new DelegationForbiddenError(
        'Access denied: Platform Manager role required for Hostel Owner delegation.'
      );
    }

    const { scopeType, scopeIds } = pmContext.activeRoleAssignment || {};
    if (scopeType !== 'assigned_city' || !scopeIds || scopeIds.length === 0) {
      throw new DelegationScopeError(
        'Access denied: Platform Manager must have an assigned city scope to manage Hostel Owners.'
      );
    }

    const manageGrant = pmContext.explicitGrants?.get(SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE);
    const viewGrant = pmContext.explicitGrants?.get(SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW);

    if (manageGrant?.effect === 'deny') {
      throw new DelegationForbiddenError('Permission owner.onboarding.manage is explicitly denied.');
    }
    if (mode === 'view' && viewGrant?.effect === 'deny' && manageGrant?.effect !== 'allow') {
      throw new DelegationForbiddenError('Permission owner.onboarding.view is explicitly denied.');
    }

    if (pmContext.explicitGrants && pmContext.explicitGrants.size > 0) {
      if (mode === 'manage' && manageGrant?.effect !== 'allow') {
        throw new DelegationForbiddenError(
          'Platform Manager requires explicit owner.onboarding.manage grant to assign Hostel Owners.'
        );
      }
      if (
        mode === 'view' &&
        viewGrant?.effect !== 'allow' &&
        manageGrant?.effect !== 'allow'
      ) {
        throw new DelegationForbiddenError(
          'Platform Manager requires explicit owner.onboarding.view or owner.onboarding.manage grant.'
        );
      }
    }

    return scopeIds;
  }

  /**
   * Resolve canonical city name & CityModel ObjectId while checking PM city authorization.
   */
  private static async resolveAuthorizedCityForPm(
    requestedCity: string | undefined,
    assignedCities: string[]
  ): Promise<{ canonicalCity: string; cityId?: Types.ObjectId }> {
    let targetCity = requestedCity?.trim();
    if (!targetCity) {
      if (assignedCities.length === 1) {
        targetCity = assignedCities[0];
      } else {
        throw new DelegationValidationError(
          'City selection is required when you manage multiple cities.'
        );
      }
    }

    if (!isCityInAssignedScope(targetCity, assignedCities, 'assigned_city')) {
      throw new DelegationScopeError(
        `Access denied: City '${targetCity}' is outside your assigned Platform Manager city scope.`
      );
    }

    const cityDoc = await CityModel.findOne({
      $or: [
        { normalizedName: normalizeCityKey(targetCity) },
        { name: new RegExp(`^${escapeRegex(targetCity)}$`, 'i') },
      ],
    });

    if (cityDoc) {
      if (cityDoc.status !== 'active') {
        throw new DelegationScopeError(
          `City '${cityDoc.name}' is currently deactivated and cannot be assigned.`
        );
      }
      return { canonicalCity: cityDoc.name, cityId: cityDoc._id as Types.ObjectId };
    }

    return { canonicalCity: targetCity };
  }

  /**
   * Search eligible registered users (never Super Admins or Platform Managers; excludes sensitive fields).
   */
  public static async searchCandidates(params: {
    actorContext: UserAuthorizationContext;
    targetType: 'owner' | 'warden';
    query: CandidateSearchQueryDto;
  }): Promise<DelegationCandidate[]> {
    const { actorContext, targetType, query } = params;

    if (targetType === 'owner') {
      this.assertPmAuthority(actorContext, 'view');
    } else if (actorContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can search warden candidates.');
    }

    const excludedRoles: RoleKey[] =
      targetType === 'owner'
        ? [ROLE_KEYS.SUPER_ADMIN, ROLE_KEYS.PLATFORM_MANAGER]
        : [ROLE_KEYS.SUPER_ADMIN, ROLE_KEYS.PLATFORM_MANAGER, ROLE_KEYS.HOSTEL_OWNER];

    const excludedRoleDocs = await RoleModel.find({ key: { $in: excludedRoles } })
      .select('_id')
      .lean();
    const excludedRoleIds = excludedRoleDocs.map((r) => r._id);

    const excludedAssignments = await UserRoleAssignmentModel.find({
      roleId: { $in: excludedRoleIds },
      isActive: true,
    })
      .select('userId')
      .lean();
    const excludedUserIds = new Set<string>(
      excludedAssignments.map((a) => a.userId.toString())
    );
    excludedUserIds.add(actorContext.internalUserId);

    const filter: Record<string, unknown> = {
      status: 'active',
      _id: { $nin: Array.from(excludedUserIds).map((id) => new Types.ObjectId(id)) },
    };

    if (query.search) {
      const searchRegex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ displayName: searchRegex }, { email: searchRegex }, { phone: searchRegex }];
    }

    const users = await UserModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(query.limit || 20)
      .lean();

    if (users.length === 0) return [];

    const assignments = await UserRoleAssignmentModel.find({
      userId: { $in: users.map((u) => u._id) },
      isActive: true,
    })
      .populate<{ roleId: IRole }>('roleId')
      .lean();

    const assignmentMap = new Map(
      assignments.map((a) => [a.userId.toString(), a])
    );

    return users.map((u) => {
      const assign = assignmentMap.get(u._id.toString());
      const role = assign?.roleId as unknown as IRole | undefined;
      return {
        id: u._id.toString(),
        displayName: u.displayName,
        email: u.email,
        phone: u.phone || undefined,
        status: u.status,
        currentRoleKey: (role?.key as RoleKey) || ROLE_KEYS.STUDENT_TENANT,
        currentRoleName: role?.name || SYSTEM_ROLES.student_tenant.name,
        assignedPropertyIds: assign?.scopeIds || [],
      };
    });
  }

  /**
   * List Hostel Owners within the calling Platform Manager's authorized city scope,
   * along with authorized cities & city hostels for UI dropdowns.
   */
  public static async listCityHostelOwners(
    pmContext: UserAuthorizationContext,
    query: DelegationListQueryDto
  ): Promise<{
    owners: DelegatedOwnerSummary[];
    authorizedCities: string[];
    cityProperties: ScopedPropertyOption[];
    pagination: PaginationSummary;
  }> {
    const assignedCities = this.assertPmAuthority(pmContext, 'view');

    let effectiveCities = assignedCities;
    if (query.city) {
      if (!isCityInAssignedScope(query.city, assignedCities, 'assigned_city')) {
        throw new DelegationScopeError(
          `Access denied: City '${query.city}' is outside your assigned city scope.`
        );
      }
      effectiveCities = [query.city];
    }

    const cityRegex = buildCitiesRegex(effectiveCities);
    const cityPropertiesDocs = cityRegex
      ? await PropertyModel.find({ city: cityRegex, isDeleted: { $ne: true } })
          .select('name city status verificationStatus ownerId')
          .sort({ name: 1 })
          .lean()
      : [];

    const cityProperties: ScopedPropertyOption[] = cityPropertiesDocs.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      city: p.city,
      status: p.status,
      verificationStatus: p.verificationStatus,
      ownerId: p.ownerId.toString(),
    }));

    const ownerRole = await this.ensureRoleDocument(ROLE_KEYS.HOSTEL_OWNER);
    const ownerAssignments = await UserRoleAssignmentModel.find({
      roleId: ownerRole._id,
      isActive: true,
    }).lean();

    if (ownerAssignments.length === 0) {
      return {
        owners: [],
        authorizedCities: assignedCities,
        cityProperties,
        pagination: { page: query.page || 1, limit: query.limit || 20, total: 0, totalPages: 0 },
      };
    }

    const allOwnerUserIds = ownerAssignments.map((a) => a.userId);
    const [profiles, scopedOwnerProperties] = await Promise.all([
      OwnerProfileModel.find({ userId: { $in: allOwnerUserIds } }).lean(),
      cityRegex
        ? PropertyModel.find({
            ownerId: { $in: allOwnerUserIds },
            city: cityRegex,
            isDeleted: { $ne: true },
          })
            .select('name city status verificationStatus ownerId')
            .lean()
        : Promise.resolve([]),
    ]);

    const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
    const propsByOwner = new Map<string, ScopedPropertyOption[]>();
    for (const prop of scopedOwnerProperties) {
      const oid = prop.ownerId.toString();
      if (!propsByOwner.has(oid)) propsByOwner.set(oid, []);
      propsByOwner.get(oid)!.push({
        id: prop._id.toString(),
        name: prop.name,
        city: prop.city,
        status: prop.status,
        verificationStatus: prop.verificationStatus,
        ownerId: oid,
      });
    }

    const scopedOwnerIds = new Set<string>();
    for (const assignment of ownerAssignments) {
      const uid = assignment.userId.toString();
      const prof = profileMap.get(uid);
      const cityMatched = Boolean(
        prof?.contact?.city &&
          isCityInAssignedScope(prof.contact.city, effectiveCities, 'assigned_city')
      );
      const hasCityProperty = (propsByOwner.get(uid)?.length || 0) > 0;
      if (cityMatched || hasCityProperty) {
        scopedOwnerIds.add(uid);
      }
    }

    const userFilter: Record<string, unknown> = {
      _id: { $in: Array.from(scopedOwnerIds).map((id) => new Types.ObjectId(id)) },
    };
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      userFilter.$or = [{ displayName: rx }, { email: rx }, { phone: rx }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, users] = await Promise.all([
      UserModel.countDocuments(userFilter),
      UserModel.find(userFilter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const assignmentMap = new Map(ownerAssignments.map((a) => [a.userId.toString(), a]));

    const owners: DelegatedOwnerSummary[] = users.map((u) => {
      const uid = u._id.toString();
      const assign = assignmentMap.get(uid);
      const prof = profileMap.get(uid);
      return {
        userId: uid,
        displayName: u.displayName,
        email: u.email,
        phone: u.phone || undefined,
        status: u.status,
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        scopeType: assign?.scopeType || 'owned_property',
        scopeIds: assign?.scopeIds || [],
        assignedBy: assign?.assignedBy?.toString(),
        assignedAt: assign?.createdAt,
        ownerProfile: prof
          ? {
              id: prof._id.toString(),
              businessName: prof.businessName,
              city: prof.contact?.city || undefined,
              verificationStatus: prof.verificationStatus,
            }
          : undefined,
        properties: propsByOwner.get(uid) || [],
      };
    });

    return {
      owners,
      authorizedCities: assignedCities,
      cityProperties,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  /**
   * Assign the Hostel Owner role to an eligible user strictly within the Platform Manager's city scope.
   */
  public static async assignHostelOwner(
    pmContext: UserAuthorizationContext,
    dto: AssignHostelOwnerDto,
    meta?: DelegationAuditMetadata
  ): Promise<DelegatedOwnerSummary> {
    const assignedCities = this.assertPmAuthority(pmContext, 'manage');
    const targetUser = await this.resolveTargetUser({ userId: dto.userId, email: dto.email });

    if (targetUser._id.toString() === pmContext.internalUserId) {
      throw new DelegationForbiddenError(
        'Platform Managers cannot reassign their own account to Hostel Owner.'
      );
    }

    const currentAssignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
    }).populate<{ roleId: IRole }>('roleId');
    const currentRoleKey = (currentAssignment?.roleId as IRole)?.key;

    if (
      currentRoleKey === ROLE_KEYS.SUPER_ADMIN ||
      currentRoleKey === ROLE_KEYS.PLATFORM_MANAGER
    ) {
      throw new DelegationForbiddenError(
        `Access denied: Cannot modify role for privileged user holding '${currentRoleKey}'.`
      );
    }

    const { canonicalCity, cityId } = await this.resolveAuthorizedCityForPm(
      dto.city,
      assignedCities
    );

    // If user is already a Hostel Owner exclusively outside PM's city scope, prevent cross-city takeover
    const existingProfile = await OwnerProfileModel.findOne({ userId: targetUser._id });
    if (currentRoleKey === ROLE_KEYS.HOSTEL_OWNER) {
      const existingOwnedProps = await PropertyModel.find({
        ownerId: targetUser._id,
        isDeleted: { $ne: true },
      })
        .select('city')
        .lean();
      const inScopeByProp = existingOwnedProps.some((p) =>
        isCityInAssignedScope(p.city, assignedCities, 'assigned_city')
      );
      const inScopeByProfile = Boolean(
        existingProfile?.contact?.city &&
          isCityInAssignedScope(existingProfile.contact.city, assignedCities, 'assigned_city')
      );
      if (
        (existingOwnedProps.length > 0 || existingProfile?.contact?.city) &&
        !inScopeByProp &&
        !inScopeByProfile
      ) {
        throw new DelegationScopeError(
          'Access denied: Target Hostel Owner operates outside your assigned city scope.'
        );
      }
    }

    // Optional hostel/property association inside PM's authorized city
    let linkedPropertyName: string | undefined;
    if (dto.propertyId) {
      const property = await PropertyModel.findOne({
        _id: dto.propertyId,
        isDeleted: { $ne: true },
      });
      if (!property) {
        throw new DelegationNotFoundError('Selected hostel/property was not found.');
      }
      if (!isCityInAssignedScope(property.city, assignedCities, 'assigned_city')) {
        throw new DelegationScopeError(
          `Access denied: Property '${property.name}' (${property.city}) is outside your assigned city scope.`
        );
      }
      if (normalizeCityKey(property.city) !== normalizeCityKey(canonicalCity)) {
        throw new DelegationValidationError(
          `Property '${property.name}' is located in ${property.city}, which does not match selected city '${canonicalCity}'.`
        );
      }

      const previousOwnerId = property.ownerId?.toString();
      if (previousOwnerId && previousOwnerId !== targetUser._id.toString()) {
        await UserRoleAssignmentModel.updateOne(
          { userId: new Types.ObjectId(previousOwnerId) },
          { $pull: { scopeIds: property._id.toString() } }
        );
      }
      property.ownerId = targetUser._id as Types.ObjectId;
      await property.save();
      linkedPropertyName = property.name;
    }

    const ownerProperties = await PropertyModel.find({
      ownerId: targetUser._id,
      isDeleted: { $ne: true },
    })
      .select('name city status verificationStatus ownerId')
      .lean();
    const ownedPropertyIds = ownerProperties.map((p) => p._id.toString());

    const { previousRoleKey, previousScopeIds } = await this.replaceUserRoleAssignment({
      targetUserId: targetUser._id as Types.ObjectId,
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
      scopeIds: ownedPropertyIds,
      assignedByUserId: pmContext.internalUserId,
    });

    // Initialize or enrich OwnerProfile with city metadata so city scoping & onboarding queue stay consistent
    let ownerProfile = existingProfile;
    if (!ownerProfile) {
      ownerProfile = await OwnerProfileModel.create({
        userId: targetUser._id,
        businessName: dto.businessName?.trim() || `${targetUser.displayName} Hostels`,
        contact: {
          email: targetUser.email,
          phone: targetUser.phone,
          city: canonicalCity,
          cityId: cityId || null,
        },
        verificationStatus: 'pending',
        documentRefs: [],
      });
    } else if (!ownerProfile.contact?.city) {
      ownerProfile.contact = {
        ...ownerProfile.contact,
        city: canonicalCity,
        cityId: cityId || ownerProfile.contact?.cityId || null,
      };
      if (dto.businessName?.trim() && !ownerProfile.businessName) {
        ownerProfile.businessName = dto.businessName.trim();
      }
      await ownerProfile.save();
    }

    await this.recordAuditLog({
      actorContext: pmContext,
      action: 'delegation.hostel_owner.assigned',
      entityId: targetUser._id.toString(),
      scope: 'assigned_city',
      reason:
        dto.reason ||
        `Assigned Hostel Owner role in ${canonicalCity}${
          linkedPropertyName ? ` (${linkedPropertyName})` : ''
        }`,
      before: {
        roleKey: previousRoleKey || ROLE_KEYS.STUDENT_TENANT,
        scopeIds: previousScopeIds,
      },
      after: {
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        scopeType: 'owned_property',
        scopeIds: ownedPropertyIds,
        city: canonicalCity,
        propertyId: dto.propertyId,
      },
      meta,
    });

    void NotificationService.notifyUser(
      targetUser._id.toString(),
      'system',
      'Hostel Owner Role Assigned',
      `You have been assigned Hostel Owner access for ${canonicalCity}${
        linkedPropertyName ? ` and linked to ${linkedPropertyName}` : ''
      }.`,
      'user',
      targetUser._id.toString()
    );

    const updatedAssignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
    }).lean();

    return {
      userId: targetUser._id.toString(),
      displayName: targetUser.displayName,
      email: targetUser.email,
      phone: targetUser.phone || undefined,
      status: targetUser.status,
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: updatedAssignment?.scopeType || 'owned_property',
      scopeIds: ownedPropertyIds,
      assignedBy: updatedAssignment?.assignedBy?.toString(),
      assignedAt: updatedAssignment?.createdAt,
      ownerProfile: {
        id: ownerProfile._id.toString(),
        businessName: ownerProfile.businessName,
        city: ownerProfile.contact?.city || undefined,
        verificationStatus: ownerProfile.verificationStatus,
      },
      properties: ownerProperties.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        city: p.city,
        status: p.status,
        verificationStatus: p.verificationStatus,
        ownerId: p.ownerId.toString(),
      })),
    };
  }

  /**
   * Fetch all non-deleted properties owned by the calling Hostel Owner and verify optional target IDs.
   */
  private static async resolveOwnedProperties(
    ownerUserId: string,
    requestedPropertyIds?: string[]
  ): Promise<{
    allOwned: ScopedPropertyOption[];
    verifiedIds: string[];
  }> {
    if (!Types.ObjectId.isValid(ownerUserId)) {
      throw new DelegationForbiddenError('Invalid owner identity.');
    }

    const ownedDocs = await PropertyModel.find({
      ownerId: new Types.ObjectId(ownerUserId),
      isDeleted: { $ne: true },
    })
      .select('name city status verificationStatus ownerId')
      .sort({ name: 1 })
      .lean();

    const allOwned: ScopedPropertyOption[] = ownedDocs.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      city: p.city,
      status: p.status,
      verificationStatus: p.verificationStatus,
      ownerId: p.ownerId.toString(),
    }));

    if (!requestedPropertyIds) {
      return { allOwned, verifiedIds: [] };
    }

    const uniqueRequested = Array.from(new Set(requestedPropertyIds));
    const ownedMap = new Map(allOwned.map((p) => [p.id, p]));

    for (const propId of uniqueRequested) {
      if (!ownedMap.has(propId)) {
        const existsForeign = await PropertyModel.exists({
          _id: propId,
          isDeleted: { $ne: true },
        });
        if (existsForeign) {
          throw new DelegationScopeError(
            'Access denied: You can only assign wardens to hostels that you own.'
          );
        }
        throw new DelegationNotFoundError(`Property '${propId}' was not found.`);
      }
    }

    return { allOwned, verifiedIds: uniqueRequested };
  }

  /**
   * List Hostel Wardens assigned to hostels owned by the calling Hostel Owner.
   */
  public static async listOwnerWardens(
    ownerContext: UserAuthorizationContext,
    query: DelegationListQueryDto
  ): Promise<{
    wardens: DelegatedWardenSummary[];
    ownedProperties: ScopedPropertyOption[];
    pagination: PaginationSummary;
  }> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can view assigned wardens.');
    }

    const { allOwned } = await this.resolveOwnedProperties(ownerContext.internalUserId);
    const ownedIds = allOwned.map((p) => p.id);
    const ownedMap = new Map(allOwned.map((p) => [p.id, p]));

    if (query.propertyId && !ownedMap.has(query.propertyId)) {
      throw new DelegationScopeError(
        'Access denied: Requested property filter is outside your owned hostels.'
      );
    }

    if (ownedIds.length === 0) {
      return {
        wardens: [],
        ownedProperties: [],
        pagination: { page: query.page || 1, limit: query.limit || 20, total: 0, totalPages: 0 },
      };
    }

    const wardenRole = await this.ensureRoleDocument(ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
    const filterPropertyIds = query.propertyId ? [query.propertyId] : ownedIds;

    const wardenAssignments = await UserRoleAssignmentModel.find({
      roleId: wardenRole._id,
      isActive: true,
      scopeType: 'assigned_property',
      scopeIds: { $in: filterPropertyIds },
    }).lean();

    if (wardenAssignments.length === 0) {
      return {
        wardens: [],
        ownedProperties: allOwned,
        pagination: { page: query.page || 1, limit: query.limit || 20, total: 0, totalPages: 0 },
      };
    }

    const userFilter: Record<string, unknown> = {
      _id: { $in: wardenAssignments.map((a) => a.userId) },
    };
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      userFilter.$or = [{ displayName: rx }, { email: rx }, { phone: rx }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, users] = await Promise.all([
      UserModel.countDocuments(userFilter),
      UserModel.find(userFilter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const assignmentMap = new Map(wardenAssignments.map((a) => [a.userId.toString(), a]));

    const wardens: DelegatedWardenSummary[] = users.map((u) => {
      const assign = assignmentMap.get(u._id.toString());
      const scopedOwnedIds = (assign?.scopeIds || []).filter((id) => ownedMap.has(id));
      return {
        userId: u._id.toString(),
        displayName: u.displayName,
        email: u.email,
        phone: u.phone || undefined,
        status: u.status,
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        scopeType: assign?.scopeType || 'assigned_property',
        assignedPropertyIds: scopedOwnedIds,
        assignedProperties: scopedOwnedIds.map((id) => ownedMap.get(id)!),
        assignedBy: assign?.assignedBy?.toString(),
        assignedAt: assign?.createdAt,
      };
    });

    return {
      wardens,
      ownedProperties: allOwned,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  /**
   * Assign the Hostel Warden role (property_manager_warden) to an eligible registered user
   * scoped strictly to hostels owned by the calling Hostel Owner.
   */
  public static async assignWarden(
    ownerContext: UserAuthorizationContext,
    dto: AssignWardenDto,
    meta?: DelegationAuditMetadata
  ): Promise<DelegatedWardenSummary> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can assign Hostel Wardens.');
    }

    const { allOwned, verifiedIds } = await this.resolveOwnedProperties(
      ownerContext.internalUserId,
      dto.propertyIds
    );
    const ownedMap = new Map(allOwned.map((p) => [p.id, p]));

    const targetUser = await this.resolveTargetUser({ userId: dto.userId, email: dto.email });

    if (targetUser._id.toString() === ownerContext.internalUserId) {
      throw new DelegationForbiddenError(
        'Hostel Owners cannot assign their own owner account to Warden.'
      );
    }

    const currentAssignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
    }).populate<{ roleId: IRole }>('roleId');
    const currentRoleKey = (currentAssignment?.roleId as IRole)?.key;

    if (
      currentRoleKey === ROLE_KEYS.SUPER_ADMIN ||
      currentRoleKey === ROLE_KEYS.PLATFORM_MANAGER ||
      currentRoleKey === ROLE_KEYS.HOSTEL_OWNER
    ) {
      throw new DelegationForbiddenError(
        `Access denied: Cannot assign Warden role to user holding '${currentRoleKey}'.`
      );
    }

    if (currentRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const existingScopeIds = currentAssignment?.scopeIds || [];
      const foreignPropIds = existingScopeIds.filter((id) => !ownedMap.has(id));
      if (foreignPropIds.length > 0) {
        throw new DelegationForbiddenError(
          'Access denied: User is currently assigned as Warden for another owner’s hostel.'
        );
      }
    }

    const { previousRoleKey, previousScopeIds } = await this.replaceUserRoleAssignment({
      targetUserId: targetUser._id as Types.ObjectId,
      roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      scopeType: 'assigned_property',
      scopeIds: verifiedIds,
      assignedByUserId: ownerContext.internalUserId,
    });

    const assignedProps = verifiedIds.map((id) => ownedMap.get(id)!);
    const propNames = assignedProps.map((p) => p.name).join(', ');

    await this.recordAuditLog({
      actorContext: ownerContext,
      action: 'delegation.warden.assigned',
      entityId: targetUser._id.toString(),
      scope: 'owned_property',
      reason: dto.reason || `Assigned Hostel Warden for ${propNames}`,
      before: {
        roleKey: previousRoleKey || ROLE_KEYS.STUDENT_TENANT,
        scopeIds: previousScopeIds,
      },
      after: {
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        scopeType: 'assigned_property',
        scopeIds: verifiedIds,
      },
      meta,
    });

    void NotificationService.notifyUser(
      targetUser._id.toString(),
      'system',
      'Hostel Warden Assignment Updated',
      `You have been assigned as Hostel Warden for: ${propNames}.`,
      'user',
      targetUser._id.toString()
    );

    const updatedAssignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
    }).lean();

    return {
      userId: targetUser._id.toString(),
      displayName: targetUser.displayName,
      email: targetUser.email,
      phone: targetUser.phone || undefined,
      status: targetUser.status,
      roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      scopeType: 'assigned_property',
      assignedPropertyIds: verifiedIds,
      assignedProperties: assignedProps,
      assignedBy: updatedAssignment?.assignedBy?.toString(),
      assignedAt: updatedAssignment?.createdAt,
    };
  }

  /**
   * Update which owned properties an existing Hostel Warden manages.
   */
  public static async updateWardenProperties(
    ownerContext: UserAuthorizationContext,
    wardenUserId: string,
    dto: UpdateWardenPropertiesDto,
    meta?: DelegationAuditMetadata
  ): Promise<DelegatedWardenSummary> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can update warden property assignments.');
    }

    const { allOwned, verifiedIds } = await this.resolveOwnedProperties(
      ownerContext.internalUserId,
      dto.propertyIds
    );
    const ownedMap = new Map(allOwned.map((p) => [p.id, p]));

    const targetUser = await this.resolveTargetUser({ userId: wardenUserId });
    const assignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
      isActive: true,
    }).populate<{ roleId: IRole }>('roleId');

    if (!assignment || (assignment.roleId as IRole)?.key !== ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      throw new DelegationNotFoundError('Active Hostel Warden assignment not found for this user.');
    }

    const existingIds = assignment.scopeIds || [];
    const hasOwned = existingIds.some((id) => ownedMap.has(id));
    const hasForeign = existingIds.some((id) => !ownedMap.has(id));

    if (!hasOwned || hasForeign) {
      throw new DelegationScopeError(
        'Access denied: Warden assignment includes hostels outside your ownership.'
      );
    }

    const previousScopeIds = [...existingIds];
    assignment.scopeIds = verifiedIds;
    assignment.assignedBy = new Types.ObjectId(ownerContext.internalUserId);
    await assignment.save();

    const assignedProps = verifiedIds.map((id) => ownedMap.get(id)!);
    const propNames = assignedProps.map((p) => p.name).join(', ');

    await this.recordAuditLog({
      actorContext: ownerContext,
      action: 'delegation.warden.updated',
      entityId: targetUser._id.toString(),
      scope: 'owned_property',
      reason: dto.reason || `Updated Hostel Warden property scope to ${propNames}`,
      before: { scopeIds: previousScopeIds },
      after: { scopeIds: verifiedIds },
      meta,
    });

    void NotificationService.notifyUser(
      targetUser._id.toString(),
      'system',
      'Warden Hostel Assignment Updated',
      `Your assigned hostels have been updated to: ${propNames}.`,
      'user',
      targetUser._id.toString()
    );

    return {
      userId: targetUser._id.toString(),
      displayName: targetUser.displayName,
      email: targetUser.email,
      phone: targetUser.phone || undefined,
      status: targetUser.status,
      roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      scopeType: 'assigned_property',
      assignedPropertyIds: verifiedIds,
      assignedProperties: assignedProps,
      assignedBy: assignment.assignedBy?.toString(),
      assignedAt: assignment.createdAt,
    };
  }

  /**
   * Remove a Hostel Warden from this Owner's hostels and revert cleanly to Student / Tenant baseline role.
   */
  public static async removeWarden(
    ownerContext: UserAuthorizationContext,
    wardenUserId: string,
    meta?: DelegationAuditMetadata
  ): Promise<{ userId: string; revertedRoleKey: RoleKey }> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can revoke warden assignments.');
    }

    const { allOwned } = await this.resolveOwnedProperties(ownerContext.internalUserId);
    const ownedMap = new Map(allOwned.map((p) => [p.id, p]));

    const targetUser = await this.resolveTargetUser({ userId: wardenUserId });
    const assignment = await UserRoleAssignmentModel.findOne({
      userId: targetUser._id,
      isActive: true,
    }).populate<{ roleId: IRole }>('roleId');

    if (!assignment || (assignment.roleId as IRole)?.key !== ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      throw new DelegationNotFoundError('Active Hostel Warden assignment not found for this user.');
    }

    const existingIds = assignment.scopeIds || [];
    const hasOwned = existingIds.some((id) => ownedMap.has(id));
    const hasForeign = existingIds.some((id) => !ownedMap.has(id));

    if (!hasOwned || hasForeign) {
      throw new DelegationScopeError(
        'Access denied: Cannot revoke a warden managing properties you do not own.'
      );
    }

    await this.replaceUserRoleAssignment({
      targetUserId: targetUser._id as Types.ObjectId,
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      scopeType: 'own_record',
      scopeIds: [],
      assignedByUserId: ownerContext.internalUserId,
    });

    await this.recordAuditLog({
      actorContext: ownerContext,
      action: 'delegation.warden.revoked',
      entityId: targetUser._id.toString(),
      scope: 'owned_property',
      reason: 'Hostel Owner revoked Hostel Warden assignment',
      before: {
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        scopeIds: existingIds,
      },
      after: {
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        scopeType: 'own_record',
        scopeIds: [],
      },
      meta,
    });

    void NotificationService.notifyUser(
      targetUser._id.toString(),
      'system',
      'Hostel Warden Access Removed',
      'Your Hostel Warden assignment has been removed by the property owner.',
      'user',
      targetUser._id.toString()
    );

    return {
      userId: targetUser._id.toString(),
      revertedRoleKey: ROLE_KEYS.STUDENT_TENANT,
    };
  }
}
