import { ClientSession, Types } from 'mongoose';
import { UserModel, IUser } from '../../../database/models/users/User';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  DelegationInvitationModel,
  IDelegationInvitation,
  IRole,
} from '../../../database/models/access-control';
import { PropertyModel } from '../../../database/models/properties/Property';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { CityModel } from '../../../database/models/cities/City';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { withRequiredTransaction } from '../../../database/transaction';
import { NotificationService } from '../../notifications/services/notification.service';
import { ClerkInvitationService } from './clerk-invitation.service';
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
  DelegationInvitationSummary,
  EmailLookupResult,
  PaginationSummary,
  ScopedPropertyOption,
} from '../types';
import {
  AssignHostelOwnerDto,
  AssignWardenDto,
  CandidateSearchQueryDto,
  DelegationListQueryDto,
  InvitationListQueryDto,
  InviteHostelOwnerDto,
  InviteWardenDto,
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

export class DelegationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DelegationConflictError';
  }
}

class InvitationExpiredError extends Error {
  constructor(message = 'Invitation has expired and cannot be accepted.') {
    super(message);
    this.name = 'InvitationExpiredError';
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class DelegationService {
  /**
   * Ensure the canonical system role document exists in MongoDB.
   */
  private static async ensureRoleDocument(
    roleKey: RoleKey,
    session?: ClientSession
  ): Promise<IRole> {
    let role = await RoleModel.findOne({ key: roleKey }).session(session || null);
    if (!role) {
      const meta = SYSTEM_ROLES[roleKey];
      const [created] = await RoleModel.create(
        [
          {
            key: meta.key,
            name: meta.name,
            description: meta.description,
            isSystemRole: true,
          },
        ],
        session ? { session } : undefined
      );
      role = created;
    }
    return role as unknown as IRole;
  }

  /**
   * Resolve a registered user safely by userId or normalized email without creating duplicate records.
   */
  private static async resolveTargetUser(
    input: {
      userId?: string;
      email?: string;
    },
    session?: ClientSession
  ): Promise<IUser> {
    let user: IUser | null = null;

    if (input.userId) {
      if (!Types.ObjectId.isValid(input.userId)) {
        throw new DelegationValidationError('Invalid target user ID.');
      }
      user = await UserModel.findById(input.userId).session(session || null);
    } else if (input.email) {
      let normalized: string;
      try {
        normalized = normalizeEmail(input.email);
      } catch {
        throw new DelegationValidationError('Please provide a valid email address.');
      }
      user = await UserModel.findOne({
        $or: [{ normalizedEmail: normalized }, { email: normalized }],
      }).session(session || null);
    }

    if (!user) {
      throw new DelegationNotFoundError(
        'Registered user account not found. Send a Clerk invitation to onboard this user.'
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
    session: ClientSession;
  }): Promise<{ previousRoleKey?: RoleKey; previousScopeIds: string[] }> {
    const existingAssignment = await UserRoleAssignmentModel.findOne({
      userId: params.targetUserId,
    })
      .session(params.session)
      .populate<{ roleId: IRole }>('roleId');

    const previousRoleKey = (existingAssignment?.roleId as IRole)?.key;
    const previousScopeIds = existingAssignment?.scopeIds || [];

    const existingAssignments = await UserRoleAssignmentModel.find({
      userId: params.targetUserId,
    })
      .select('_id')
      .session(params.session);
    const oldIds = existingAssignments.map((a) => a._id);

    if (oldIds.length > 0) {
      await PermissionGrantModel.deleteMany(
        { roleAssignmentId: { $in: oldIds } },
        { session: params.session }
      );
    }

    const targetRole = await this.ensureRoleDocument(params.roleKey, params.session);
    await UserRoleAssignmentModel.findOneAndUpdate(
      { userId: params.targetUserId },
      {
        $set: {
          roleId: targetRole._id,
          scopeType: params.scopeType,
          scopeIds: Array.from(new Set(params.scopeIds)),
          isActive: true,
          assignedBy: Types.ObjectId.isValid(params.assignedByUserId)
            ? new Types.ObjectId(params.assignedByUserId)
            : undefined,
        },
      },
      { upsert: true, session: params.session, returnDocument: 'after' }
    );

    return { previousRoleKey, previousScopeIds };
  }

  /**
   * Persist immutable audit log entry inside the active transaction for security-sensitive mutations.
   */
  private static async recordAuditLog(params: {
    actorId: string;
    activeRole: string;
    action: string;
    entityId: string;
    entityType?: string;
    scope: string;
    reason?: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    meta?: DelegationAuditMetadata;
    session: ClientSession;
  }): Promise<void> {
    await AuditLogModel.create(
      [
        {
          actorId: new Types.ObjectId(params.actorId),
          activeRole: params.activeRole,
          action: params.action,
          entityType: params.entityType || 'user',
          entityId: params.entityId,
          scope: params.scope,
          reason: params.reason,
          before: params.before,
          after: params.after,
          ip: params.meta?.ip,
          userAgent: params.meta?.userAgent,
          requestId: params.meta?.requestId,
          occurredAt: new Date(),
        },
      ],
      { session: params.session }
    );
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

    // Compute active Warden counts per owner based on their scoped properties
    const allScopedPropIds = Array.from(
      new Set(scopedOwnerProperties.map((p) => p._id.toString()))
    );
    const wardenCountByOwner = new Map<string, number>();
    if (allScopedPropIds.length > 0) {
      const wardenRole = await this.ensureRoleDocument(ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
      const wardenAssignments = await UserRoleAssignmentModel.find({
        roleId: wardenRole._id,
        isActive: true,
        scopeType: 'assigned_property',
        scopeIds: { $in: allScopedPropIds },
      })
        .select('userId scopeIds')
        .lean();

      for (const uid of scopedOwnerIds) {
        const ownerPropSet = new Set((propsByOwner.get(uid) || []).map((p) => p.id));
        if (ownerPropSet.size === 0) {
          wardenCountByOwner.set(uid, 0);
          continue;
        }
        const matchedWardens = wardenAssignments.filter((w) =>
          (w.scopeIds || []).some((id) => ownerPropSet.has(id))
        );
        wardenCountByOwner.set(uid, matchedWardens.length);
      }
    }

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
        wardenCount: wardenCountByOwner.get(uid) || 0,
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
    const { canonicalCity, cityId } = await this.resolveAuthorizedCityForPm(
      dto.city,
      assignedCities
    );

    const summary = await withRequiredTransaction(async (session) => {
      const targetUser = await this.resolveTargetUser(
        { userId: dto.userId, email: dto.email },
        session
      );

      if (targetUser._id.toString() === pmContext.internalUserId) {
        throw new DelegationForbiddenError(
          'Platform Managers cannot reassign their own account to Hostel Owner.'
        );
      }

      const currentAssignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
      })
        .session(session)
        .populate<{ roleId: IRole }>('roleId');
      const currentRoleKey = (currentAssignment?.roleId as IRole)?.key;

      if (
        currentRoleKey === ROLE_KEYS.SUPER_ADMIN ||
        currentRoleKey === ROLE_KEYS.PLATFORM_MANAGER
      ) {
        throw new DelegationForbiddenError(
          `Access denied: Cannot modify role for privileged user holding '${currentRoleKey}'.`
        );
      }

      const existingProfile = await OwnerProfileModel.findOne({
        userId: targetUser._id,
      }).session(session);
      if (currentRoleKey === ROLE_KEYS.HOSTEL_OWNER) {
        const existingOwnedProps = await PropertyModel.find({
          ownerId: targetUser._id,
          isDeleted: { $ne: true },
        })
          .select('city')
          .session(session)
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

      let linkedPropertyName: string | undefined;
      if (dto.propertyId) {
        const property = await PropertyModel.findOne({
          _id: dto.propertyId,
          isDeleted: { $ne: true },
        }).session(session);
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
            { $pull: { scopeIds: property._id.toString() } },
            { session }
          );
        }
        property.ownerId = targetUser._id as Types.ObjectId;
        await property.save({ session });
        linkedPropertyName = property.name;
      }

      const ownerProperties = await PropertyModel.find({
        ownerId: targetUser._id,
        isDeleted: { $ne: true },
      })
        .select('name city status verificationStatus ownerId')
        .session(session)
        .lean();
      const ownedPropertyIds = ownerProperties.map((p) => p._id.toString());

      const { previousRoleKey, previousScopeIds } = await this.replaceUserRoleAssignment({
        targetUserId: targetUser._id as Types.ObjectId,
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        scopeType: 'owned_property',
        scopeIds: ownedPropertyIds,
        assignedByUserId: pmContext.internalUserId,
        session,
      });

      let ownerProfile = existingProfile;
      if (!ownerProfile) {
        const [createdProfile] = await OwnerProfileModel.create(
          [
            {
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
            },
          ],
          { session }
        );
        ownerProfile = createdProfile;
      } else if (!ownerProfile.contact?.city) {
        ownerProfile.contact = {
          ...ownerProfile.contact,
          city: canonicalCity,
          cityId: cityId || ownerProfile.contact?.cityId || null,
        };
        if (dto.businessName?.trim() && !ownerProfile.businessName) {
          ownerProfile.businessName = dto.businessName.trim();
        }
        await ownerProfile.save({ session });
      }

      await this.recordAuditLog({
        actorId: pmContext.internalUserId,
        activeRole: pmContext.activeRole,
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
        session,
      });

      const updatedAssignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
      })
        .session(session)
        .lean();

      return {
        targetUserId: targetUser._id.toString(),
        linkedPropertyName,
        ownerSummary: {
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
          wardenCount: 0,
        } satisfies DelegatedOwnerSummary,
      };
    });

    void NotificationService.notifyUser(
      summary.targetUserId,
      'system',
      'Hostel Owner Role Assigned',
      `You have been assigned Hostel Owner access for ${canonicalCity}${
        summary.linkedPropertyName ? ` and linked to ${summary.linkedPropertyName}` : ''
      }.`,
      'user',
      summary.targetUserId
    );

    return summary.ownerSummary;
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

    const summary = await withRequiredTransaction(async (session) => {
      const targetUser = await this.resolveTargetUser(
        { userId: dto.userId, email: dto.email },
        session
      );

      if (targetUser._id.toString() === ownerContext.internalUserId) {
        throw new DelegationForbiddenError(
          'Hostel Owners cannot assign their own owner account to Warden.'
        );
      }

      if (targetUser.status !== 'active') {
        throw new DelegationForbiddenError(
          `Cannot assign Warden role to ${targetUser.status} user account.`
        );
      }

      const currentAssignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
      })
        .session(session)
        .populate<{ roleId: IRole }>('roleId');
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
        session,
      });

      const assignedProps = verifiedIds.map((id) => ownedMap.get(id)!);
      const propNames = assignedProps.map((p) => p.name).join(', ');

      await this.recordAuditLog({
        actorId: ownerContext.internalUserId,
        activeRole: ownerContext.activeRole,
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
        session,
      });

      const updatedAssignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
      })
        .session(session)
        .lean();

      return {
        targetUserId: targetUser._id.toString(),
        propNames,
        wardenSummary: {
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
        } satisfies DelegatedWardenSummary,
      };
    });

    void NotificationService.notifyUser(
      summary.targetUserId,
      'system',
      'Hostel Warden Assignment Updated',
      `You have been assigned as Hostel Warden for: ${summary.propNames}.`,
      'user',
      summary.targetUserId
    );

    return summary.wardenSummary;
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

    const summary = await withRequiredTransaction(async (session) => {
      const targetUser = await this.resolveTargetUser({ userId: wardenUserId }, session);
      if (targetUser.status !== 'active') {
        throw new DelegationForbiddenError(
          `Cannot update Warden property assignments for ${targetUser.status} user account.`
        );
      }

      const assignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
        isActive: true,
      })
        .session(session)
        .populate<{ roleId: IRole }>('roleId');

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
      const updatedAssignment = await UserRoleAssignmentModel.findOneAndUpdate(
        {
          _id: assignment._id,
          userId: targetUser._id,
          isActive: true,
        },
        {
          $set: {
            scopeIds: verifiedIds,
            assignedBy: new Types.ObjectId(ownerContext.internalUserId),
          },
          $inc: { __v: 1 },
        },
        { session, returnDocument: 'after' }
      );
      if (!updatedAssignment) {
        throw new DelegationNotFoundError('Active Hostel Warden assignment not found for this user.');
      }

      const assignedProps = verifiedIds.map((id) => ownedMap.get(id)!);
      const propNames = assignedProps.map((p) => p.name).join(', ');

      await this.recordAuditLog({
        actorId: ownerContext.internalUserId,
        activeRole: ownerContext.activeRole,
        action: 'delegation.warden.updated',
        entityId: targetUser._id.toString(),
        scope: 'owned_property',
        reason: dto.reason || `Updated Hostel Warden property scope to ${propNames}`,
        before: { scopeIds: previousScopeIds },
        after: { scopeIds: verifiedIds },
        meta,
        session,
      });

      return {
        targetUserId: targetUser._id.toString(),
        propNames,
        wardenSummary: {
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
        } satisfies DelegatedWardenSummary,
      };
    });

    void NotificationService.notifyUser(
      summary.targetUserId,
      'system',
      'Warden Hostel Assignment Updated',
      `Your assigned hostels have been updated to: ${summary.propNames}.`,
      'user',
      summary.targetUserId
    );

    return summary.wardenSummary;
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

    const targetUserId = await withRequiredTransaction(async (session) => {
      const targetUser = await this.resolveTargetUser({ userId: wardenUserId }, session);
      const assignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
        isActive: true,
      })
        .session(session)
        .populate<{ roleId: IRole }>('roleId');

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
        session,
      });

      await this.recordAuditLog({
        actorId: ownerContext.internalUserId,
        activeRole: ownerContext.activeRole,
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
        session,
      });

      return targetUser._id.toString();
    });

    void NotificationService.notifyUser(
      targetUserId,
      'system',
      'Hostel Warden Access Removed',
      'Your Hostel Warden assignment has been removed by the property owner.',
      'user',
      targetUserId
    );

    return {
      userId: targetUserId,
      revertedRoleKey: ROLE_KEYS.STUDENT_TENANT,
    };
  }

  private static sanitizeInvitation(
    inv: IDelegationInvitation,
    propertyNamesMap?: Map<string, string>
  ): DelegationInvitationSummary {
    return {
      id: inv._id.toString(),
      email: inv.email,
      clerkInvitationId: inv.clerkInvitationId,
      intendedRoleKey: inv.intendedRoleKey,
      city: inv.city,
      propertyIds: inv.propertyIds || [],
      propertyNames: propertyNamesMap
        ? (inv.propertyIds || []).map((id) => propertyNamesMap.get(id) || id)
        : undefined,
      businessName: inv.businessName,
      status: inv.status,
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      lastError: inv.lastError,
      createdAt: inv.createdAt,
      updatedAt: inv.updatedAt,
    };
  }

  private static async expireStaleInvitations(
    filter: Record<string, unknown> = {}
  ): Promise<void> {
    await DelegationInvitationModel.updateMany(
      {
        ...filter,
        status: 'pending',
        expiresAt: { $lt: new Date() },
      },
      { $set: { status: 'expired' } }
    );
  }

  /**
   * Direct email lookup for Platform Managers / Hostel Owners to check eligibility or pending invitation status.
   */
  public static async lookupCandidateByEmail(params: {
    actorContext: UserAuthorizationContext;
    targetType: 'owner' | 'warden';
    email: string;
  }): Promise<EmailLookupResult> {
    const { actorContext, targetType, email } = params;
    if (targetType === 'owner') {
      this.assertPmAuthority(actorContext, 'view');
    } else if (actorContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can look up warden candidates.');
    }

    let normalized: string;
    try {
      normalized = normalizeEmail(email);
    } catch {
      throw new DelegationValidationError('Please provide a valid email address.');
    }

    const user = await UserModel.findOne({
      $or: [{ normalizedEmail: normalized }, { email: normalized }],
    }).lean();

    if (!user) {
      await this.expireStaleInvitations({ normalizedEmail: normalized });
      const intendedRoleKey =
        targetType === 'owner' ? 'hostel_owner' : 'property_manager_warden';
      const pendingInv = await DelegationInvitationModel.findOne({
        normalizedEmail: normalized,
        intendedRoleKey,
        status: 'pending',
      }).lean();

      return {
        found: false,
        eligible: false,
        pendingInvitation: pendingInv
          ? this.sanitizeInvitation(pendingInv as unknown as IDelegationInvitation)
          : null,
      };
    }

    const assignment = await UserRoleAssignmentModel.findOne({
      userId: user._id,
      isActive: true,
    })
      .populate<{ roleId: IRole }>('roleId')
      .lean();
    const role = assignment?.roleId as unknown as IRole | undefined;
    const roleKey = (role?.key as RoleKey) || ROLE_KEYS.STUDENT_TENANT;

    let eligible = true;
    let ineligibleReason: string | undefined;

    if (user._id.toString() === actorContext.internalUserId) {
      eligible = false;
      ineligibleReason = 'You cannot assign a delegated role to your own account.';
    } else if (user.status !== 'active') {
      eligible = false;
      ineligibleReason = `User account is currently ${user.status}.`;
    } else if (
      roleKey === ROLE_KEYS.SUPER_ADMIN ||
      roleKey === ROLE_KEYS.PLATFORM_MANAGER ||
      (targetType === 'warden' && roleKey === ROLE_KEYS.HOSTEL_OWNER)
    ) {
      eligible = false;
      ineligibleReason = `User already holds privileged role '${role?.name || roleKey}'.`;
    }

    return {
      found: true,
      eligible,
      ineligibleReason,
      candidate: {
        id: user._id.toString(),
        displayName: user.displayName,
        email: user.email,
        phone: user.phone || undefined,
        status: user.status,
        currentRoleKey: roleKey,
        currentRoleName: role?.name || SYSTEM_ROLES.student_tenant.name,
        assignedPropertyIds: assignment?.scopeIds || [],
      },
    };
  }

  /**
   * Revoke Hostel Owner delegation within Platform Manager's city scope (only if no active properties remain).
   */
  public static async revokeHostelOwner(
    pmContext: UserAuthorizationContext,
    ownerUserId: string,
    meta?: DelegationAuditMetadata
  ): Promise<{ userId: string; revertedRoleKey: RoleKey }> {
    const assignedCities = this.assertPmAuthority(pmContext, 'manage');

    const targetUserId = await withRequiredTransaction(async (session) => {
      const targetUser = await this.resolveTargetUser({ userId: ownerUserId }, session);
      if (targetUser._id.toString() === pmContext.internalUserId) {
        throw new DelegationForbiddenError('You cannot revoke your own account.');
      }

      const assignment = await UserRoleAssignmentModel.findOne({
        userId: targetUser._id,
        isActive: true,
      })
        .session(session)
        .populate<{ roleId: IRole }>('roleId');

      const roleKey = (assignment?.roleId as IRole)?.key;
      if (!assignment || roleKey !== ROLE_KEYS.HOSTEL_OWNER) {
        throw new DelegationNotFoundError('Active Hostel Owner assignment not found for this user.');
      }

      const existingProfile = await OwnerProfileModel.findOne({
        userId: targetUser._id,
      }).session(session);
      const activeProps = await PropertyModel.find({
        ownerId: targetUser._id,
        isDeleted: { $ne: true },
      })
        .select('city name')
        .session(session)
        .lean();

      const inScopeByProp = activeProps.some((p) =>
        isCityInAssignedScope(p.city, assignedCities, 'assigned_city')
      );
      const inScopeByProfile = Boolean(
        existingProfile?.contact?.city &&
          isCityInAssignedScope(existingProfile.contact.city, assignedCities, 'assigned_city')
      );

      if (!inScopeByProp && !inScopeByProfile) {
        throw new DelegationScopeError(
          'Access denied: Target Hostel Owner is outside your assigned city scope.'
        );
      }

      if (activeProps.length > 0) {
        throw new DelegationConflictError(
          `Cannot revoke Hostel Owner access while ${activeProps.length} active property/properties remain assigned. Transfer or remove them first.`
        );
      }

      const previousScopeIds = assignment.scopeIds || [];
      await this.replaceUserRoleAssignment({
        targetUserId: targetUser._id as Types.ObjectId,
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        scopeType: 'own_record',
        scopeIds: [],
        assignedByUserId: pmContext.internalUserId,
        session,
      });

      await this.recordAuditLog({
        actorId: pmContext.internalUserId,
        activeRole: pmContext.activeRole,
        action: 'delegation.hostel_owner.revoked',
        entityId: targetUser._id.toString(),
        scope: 'assigned_city',
        reason: 'Platform Manager revoked Hostel Owner delegation',
        before: {
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          scopeIds: previousScopeIds,
          city: existingProfile?.contact?.city,
        },
        after: {
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          scopeType: 'own_record',
          scopeIds: [],
        },
        meta,
        session,
      });

      return targetUser._id.toString();
    });

    void NotificationService.notifyUser(
      targetUserId,
      'system',
      'Hostel Owner Access Removed',
      'Your Hostel Owner role assignment has been revoked by your city Platform Manager.',
      'user',
      targetUserId
    );

    return {
      userId: targetUserId,
      revertedRoleKey: ROLE_KEYS.STUDENT_TENANT,
    };
  }

  /**
   * Invite an unregistered user via Clerk to onboard as Hostel Owner within PM's authorized city scope.
   */
  public static async inviteHostelOwner(
    pmContext: UserAuthorizationContext,
    dto: InviteHostelOwnerDto,
    meta?: DelegationAuditMetadata
  ): Promise<DelegationInvitationSummary> {
    const assignedCities = this.assertPmAuthority(pmContext, 'manage');
    let normalized: string;
    try {
      normalized = normalizeEmail(dto.email);
    } catch {
      throw new DelegationValidationError('Please provide a valid email address.');
    }

    const { canonicalCity, cityId } = await this.resolveAuthorizedCityForPm(
      dto.city,
      assignedCities
    );

    const existingUser = await UserModel.findOne({
      $or: [{ normalizedEmail: normalized }, { email: normalized }],
    }).lean();
    if (existingUser) {
      throw new DelegationConflictError(
        'An account with this email is already registered. Use "Assign Existing User" instead.'
      );
    }

    await this.expireStaleInvitations({ normalizedEmail: normalized });

    const existingPending = await DelegationInvitationModel.findOne({
      normalizedEmail: normalized,
      intendedRoleKey: 'hostel_owner',
      status: 'pending',
    }).lean();
    if (existingPending) {
      throw new DelegationConflictError(
        'A pending Hostel Owner invitation already exists for this email.'
      );
    }

    if (dto.propertyId) {
      const prop = await PropertyModel.findOne({
        _id: dto.propertyId,
        isDeleted: { $ne: true },
      }).lean();
      if (!prop) {
        throw new DelegationNotFoundError('Selected hostel/property was not found.');
      }
      if (!isCityInAssignedScope(prop.city, assignedCities, 'assigned_city')) {
        throw new DelegationScopeError(
          `Access denied: Property '${prop.name}' (${prop.city}) is outside your assigned city scope.`
        );
      }
      if (normalizeCityKey(prop.city) !== normalizeCityKey(canonicalCity)) {
        throw new DelegationValidationError(
          `Property '${prop.name}' is located in ${prop.city}, which does not match selected city '${canonicalCity}'.`
        );
      }
      if (prop.ownerId && prop.ownerId.toString() !== pmContext.internalUserId) {
        const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER }).lean();
        if (ownerRole) {
          const activeOwnerAssignment = await UserRoleAssignmentModel.findOne({
            userId: prop.ownerId,
            roleId: ownerRole._id,
            isActive: true,
          }).lean();
          if (activeOwnerAssignment) {
            const currentOwner = await UserModel.findById(prop.ownerId).select('normalizedEmail email').lean();
            const currentOwnerEmail = currentOwner?.normalizedEmail || currentOwner?.email;
            if (!currentOwnerEmail || currentOwnerEmail !== normalized) {
              throw new DelegationConflictError(
                `Property '${prop.name}' is already owned by another active Hostel Owner and cannot be reassigned without explicit authorization.`
              );
            }
          }
        }
      }
    }

    const clerkInv = await ClerkInvitationService.createInvitation({
      emailAddress: normalized,
      publicMetadata: {
        intendedRoleKey: ROLE_KEYS.HOSTEL_OWNER,
        city: canonicalCity,
      },
    });

    const expiresAt = clerkInv.expiresAt
      ? new Date(clerkInv.expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    try {
      const savedInv = await withRequiredTransaction(async (session) => {
        const [created] = await DelegationInvitationModel.create(
          [
            {
              email: normalized,
              normalizedEmail: normalized,
              clerkInvitationId: clerkInv.id,
              invitedByUserId: new Types.ObjectId(pmContext.internalUserId),
              intendedRoleKey: 'hostel_owner',
              city: canonicalCity,
              cityId: cityId || null,
              propertyIds: dto.propertyId ? [dto.propertyId] : [],
              businessName: dto.businessName?.trim(),
              reason: dto.reason?.trim(),
              status: 'pending',
              expiresAt,
            },
          ],
          { session }
        );

        await this.recordAuditLog({
          actorId: pmContext.internalUserId,
          activeRole: pmContext.activeRole,
          action: 'delegation.hostel_owner.invited',
          entityType: 'invitation',
          entityId: created._id.toString(),
          scope: 'assigned_city',
          reason: dto.reason || `Sent Clerk Hostel Owner invitation to ${normalized} (${canonicalCity})`,
          after: {
            email: normalized,
            intendedRoleKey: 'hostel_owner',
            city: canonicalCity,
            propertyId: dto.propertyId,
            clerkInvitationId: clerkInv.id,
          },
          meta,
          session,
        });

        return created;
      });

      return this.sanitizeInvitation(savedInv);
    } catch (err) {
      await ClerkInvitationService.revokeInvitation(clerkInv.id).catch(() => {});
      throw err;
    }
  }

  /**
   * List Hostel Owner invitations within Platform Manager's city scope.
   */
  public static async listOwnerInvitations(
    pmContext: UserAuthorizationContext,
    query: InvitationListQueryDto
  ): Promise<{
    invitations: DelegationInvitationSummary[];
    pagination: PaginationSummary;
  }> {
    const assignedCities = this.assertPmAuthority(pmContext, 'view');
    await this.expireStaleInvitations({ intendedRoleKey: 'hostel_owner' });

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
    const filter: Record<string, unknown> = {
      intendedRoleKey: 'hostel_owner',
      ...(cityRegex ? { city: cityRegex } : {}),
    };
    if (query.status) {
      filter.status = query.status;
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ email: rx }, { businessName: rx }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      DelegationInvitationModel.countDocuments(filter),
      DelegationInvitationModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      invitations: docs.map((d) =>
        this.sanitizeInvitation(d as unknown as IDelegationInvitation)
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  /**
   * Resend an eligible Hostel Owner invitation (revokes old Clerk invitation & issues fresh one).
   */
  public static async resendOwnerInvitation(
    pmContext: UserAuthorizationContext,
    invitationId: string,
    meta?: DelegationAuditMetadata
  ): Promise<DelegationInvitationSummary> {
    const assignedCities = this.assertPmAuthority(pmContext, 'manage');
    if (!Types.ObjectId.isValid(invitationId)) {
      throw new DelegationValidationError('Invalid invitation ID.');
    }

    const inv = await DelegationInvitationModel.findOne({
      _id: invitationId,
      intendedRoleKey: 'hostel_owner',
    });
    if (!inv) {
      throw new DelegationNotFoundError('Invitation not found.');
    }
    if (!inv.city || !isCityInAssignedScope(inv.city, assignedCities, 'assigned_city')) {
      throw new DelegationScopeError('Access denied: Invitation is outside your city scope.');
    }
    if (inv.status === 'accepted' || inv.status === 'revoked') {
      throw new DelegationConflictError(`Cannot resend an invitation that is already ${inv.status}.`);
    }

    if (inv.status === 'pending') {
      await ClerkInvitationService.revokeInvitation(inv.clerkInvitationId).catch(() => {});
    }

    const freshClerk = await ClerkInvitationService.createInvitation({
      emailAddress: inv.normalizedEmail,
      publicMetadata: {
        intendedRoleKey: ROLE_KEYS.HOSTEL_OWNER,
        city: inv.city,
      },
    });

    const newExpiresAt = freshClerk.expiresAt
      ? new Date(freshClerk.expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const updated = await withRequiredTransaction(async (session) => {
      const freshDoc = await DelegationInvitationModel.findById(inv._id).session(session);
      if (!freshDoc) throw new DelegationNotFoundError('Invitation not found.');

      const prevClerkId = freshDoc.clerkInvitationId;
      freshDoc.clerkInvitationId = freshClerk.id;
      freshDoc.status = 'pending';
      freshDoc.expiresAt = newExpiresAt;
      freshDoc.lastError = undefined;
      await freshDoc.save({ session });

      await this.recordAuditLog({
        actorId: pmContext.internalUserId,
        activeRole: pmContext.activeRole,
        action: 'delegation.hostel_owner.invitation_resent',
        entityType: 'invitation',
        entityId: freshDoc._id.toString(),
        scope: 'assigned_city',
        reason: `Resent Hostel Owner invitation to ${freshDoc.normalizedEmail}`,
        before: { clerkInvitationId: prevClerkId },
        after: { clerkInvitationId: freshClerk.id, expiresAt: newExpiresAt },
        meta,
        session,
      });

      return freshDoc;
    });

    return this.sanitizeInvitation(updated);
  }

  /**
   * Revoke a pending Hostel Owner invitation inside PM's city scope.
   */
  public static async revokeOwnerInvitation(
    pmContext: UserAuthorizationContext,
    invitationId: string,
    meta?: DelegationAuditMetadata
  ): Promise<DelegationInvitationSummary> {
    const assignedCities = this.assertPmAuthority(pmContext, 'manage');
    if (!Types.ObjectId.isValid(invitationId)) {
      throw new DelegationValidationError('Invalid invitation ID.');
    }

    const inv = await DelegationInvitationModel.findOne({
      _id: invitationId,
      intendedRoleKey: 'hostel_owner',
    });
    if (!inv) {
      throw new DelegationNotFoundError('Invitation not found.');
    }
    if (!inv.city || !isCityInAssignedScope(inv.city, assignedCities, 'assigned_city')) {
      throw new DelegationScopeError('Access denied: Invitation is outside your city scope.');
    }
    if (inv.status !== 'pending') {
      throw new DelegationConflictError(`Only pending invitations can be revoked (current: ${inv.status}).`);
    }

    await ClerkInvitationService.revokeInvitation(inv.clerkInvitationId).catch(() => {});

    const revoked = await withRequiredTransaction(async (session) => {
      const doc = await DelegationInvitationModel.findById(inv._id).session(session);
      if (!doc) throw new DelegationNotFoundError('Invitation not found.');
      doc.status = 'revoked';
      doc.revokedAt = new Date();
      doc.revokedByUserId = new Types.ObjectId(pmContext.internalUserId);
      await doc.save({ session });

      await this.recordAuditLog({
        actorId: pmContext.internalUserId,
        activeRole: pmContext.activeRole,
        action: 'delegation.hostel_owner.invitation_revoked',
        entityType: 'invitation',
        entityId: doc._id.toString(),
        scope: 'assigned_city',
        reason: `Revoked Hostel Owner invitation for ${doc.normalizedEmail}`,
        before: { status: 'pending' },
        after: { status: 'revoked' },
        meta,
        session,
      });

      return doc;
    });

    return this.sanitizeInvitation(revoked);
  }

  /**
   * Invite an unregistered user via Clerk to onboard as Hostel Warden for owned properties.
   */
  public static async inviteWarden(
    ownerContext: UserAuthorizationContext,
    dto: InviteWardenDto,
    meta?: DelegationAuditMetadata
  ): Promise<DelegationInvitationSummary> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can invite Hostel Wardens.');
    }

    let normalized: string;
    try {
      normalized = normalizeEmail(dto.email);
    } catch {
      throw new DelegationValidationError('Please provide a valid email address.');
    }

    const { allOwned, verifiedIds } = await this.resolveOwnedProperties(
      ownerContext.internalUserId,
      dto.propertyIds
    );
    const ownedMap = new Map(allOwned.map((p) => [p.id, p.name]));

    const existingUser = await UserModel.findOne({
      $or: [{ normalizedEmail: normalized }, { email: normalized }],
    }).lean();
    if (existingUser) {
      throw new DelegationConflictError(
        'An account with this email is already registered. Use "Assign Existing User" instead.'
      );
    }

    await this.expireStaleInvitations({ normalizedEmail: normalized });

    const existingPending = await DelegationInvitationModel.findOne({
      normalizedEmail: normalized,
      intendedRoleKey: 'property_manager_warden',
      status: 'pending',
    }).lean();
    if (existingPending) {
      throw new DelegationConflictError(
        'A pending Warden invitation already exists for this email.'
      );
    }

    const clerkInv = await ClerkInvitationService.createInvitation({
      emailAddress: normalized,
      publicMetadata: {
        intendedRoleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      },
    });

    const expiresAt = clerkInv.expiresAt
      ? new Date(clerkInv.expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    try {
      const savedInv = await withRequiredTransaction(async (session) => {
        const [created] = await DelegationInvitationModel.create(
          [
            {
              email: normalized,
              normalizedEmail: normalized,
              clerkInvitationId: clerkInv.id,
              invitedByUserId: new Types.ObjectId(ownerContext.internalUserId),
              intendedRoleKey: 'property_manager_warden',
              propertyIds: verifiedIds,
              reason: dto.reason?.trim(),
              status: 'pending',
              expiresAt,
            },
          ],
          { session }
        );

        await this.recordAuditLog({
          actorId: ownerContext.internalUserId,
          activeRole: ownerContext.activeRole,
          action: 'delegation.warden.invited',
          entityType: 'invitation',
          entityId: created._id.toString(),
          scope: 'owned_property',
          reason: dto.reason || `Sent Clerk Warden invitation to ${normalized}`,
          after: {
            email: normalized,
            intendedRoleKey: 'property_manager_warden',
            propertyIds: verifiedIds,
            clerkInvitationId: clerkInv.id,
          },
          meta,
          session,
        });

        return created;
      });

      return this.sanitizeInvitation(savedInv, ownedMap);
    } catch (err) {
      await ClerkInvitationService.revokeInvitation(clerkInv.id).catch(() => {});
      throw err;
    }
  }

  /**
   * List Warden invitations created by the calling Hostel Owner.
   */
  public static async listWardenInvitations(
    ownerContext: UserAuthorizationContext,
    query: InvitationListQueryDto
  ): Promise<{
    invitations: DelegationInvitationSummary[];
    pagination: PaginationSummary;
  }> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can view Warden invitations.');
    }

    await this.expireStaleInvitations({
      intendedRoleKey: 'property_manager_warden',
      invitedByUserId: new Types.ObjectId(ownerContext.internalUserId),
    });

    const { allOwned } = await this.resolveOwnedProperties(ownerContext.internalUserId);
    const ownedMap = new Map(allOwned.map((p) => [p.id, p.name]));

    const filter: Record<string, unknown> = {
      intendedRoleKey: 'property_manager_warden',
      invitedByUserId: new Types.ObjectId(ownerContext.internalUserId),
    };
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.email = new RegExp(escapeRegex(query.search), 'i');
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      DelegationInvitationModel.countDocuments(filter),
      DelegationInvitationModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      invitations: docs.map((d) =>
        this.sanitizeInvitation(d as unknown as IDelegationInvitation, ownedMap)
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  /**
   * Revoke a pending Warden invitation owned by the calling Hostel Owner.
   */
  public static async revokeWardenInvitation(
    ownerContext: UserAuthorizationContext,
    invitationId: string,
    meta?: DelegationAuditMetadata
  ): Promise<DelegationInvitationSummary> {
    if (ownerContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER) {
      throw new DelegationForbiddenError('Only Hostel Owners can revoke Warden invitations.');
    }
    if (!Types.ObjectId.isValid(invitationId)) {
      throw new DelegationValidationError('Invalid invitation ID.');
    }

    const inv = await DelegationInvitationModel.findOne({
      _id: invitationId,
      intendedRoleKey: 'property_manager_warden',
      invitedByUserId: new Types.ObjectId(ownerContext.internalUserId),
    });
    if (!inv) {
      throw new DelegationNotFoundError('Warden invitation not found.');
    }
    if (inv.status !== 'pending') {
      throw new DelegationConflictError(`Only pending invitations can be revoked (current: ${inv.status}).`);
    }

    await ClerkInvitationService.revokeInvitation(inv.clerkInvitationId).catch(() => {});

    const revoked = await withRequiredTransaction(async (session) => {
      const doc = await DelegationInvitationModel.findById(inv._id).session(session);
      if (!doc) throw new DelegationNotFoundError('Warden invitation not found.');
      doc.status = 'revoked';
      doc.revokedAt = new Date();
      doc.revokedByUserId = new Types.ObjectId(ownerContext.internalUserId);
      await doc.save({ session });

      await this.recordAuditLog({
        actorId: ownerContext.internalUserId,
        activeRole: ownerContext.activeRole,
        action: 'delegation.warden.invitation_revoked',
        entityType: 'invitation',
        entityId: doc._id.toString(),
        scope: 'owned_property',
        reason: `Revoked Warden invitation for ${doc.normalizedEmail}`,
        before: { status: 'pending' },
        after: { status: 'revoked' },
        meta,
        session,
      });

      return doc;
    });

    return this.sanitizeInvitation(revoked);
  }

  /**
   * Persist expired status outside any aborted role-granting transaction.
   */
  private static async persistExpiredStatusOutsideTransaction(
    invitationId: Types.ObjectId | string,
    reason = 'Invitation has expired and cannot be accepted.'
  ): Promise<void> {
    await DelegationInvitationModel.updateOne(
      {
        _id: invitationId,
        status: { $in: ['pending', 'failed'] },
      },
      {
        $set: {
          status: 'expired',
          lastError: reason,
        },
      }
    );
  }

  /**
   * Persist transient failure state outside any aborted transaction so recovery/retry can inspect it.
   */
  private static async persistFailedStatusOutsideTransaction(
    invitationId: Types.ObjectId | string,
    errorMessage: string
  ): Promise<void> {
    await DelegationInvitationModel.updateOne(
      {
        _id: invitationId,
        status: { $in: ['pending', 'failed'] },
      },
      {
        $set: {
          status: 'failed',
          lastError: errorMessage.slice(0, 500),
        },
      }
    );
  }

  /**
   * Atomically accept a pending/failed invitation for a verified user identity inside a transaction.
   */
  private static async acceptInvitationInTransaction(params: {
    invitation: IDelegationInvitation;
    user: IUser;
    webhookEventId?: string;
    session: ClientSession;
    meta?: DelegationAuditMetadata;
  }): Promise<void> {
    const { invitation, user, webhookEventId, session, meta } = params;

    if (invitation.status === 'accepted') {
      return; // Idempotent replay protection
    }
    if (invitation.status === 'revoked' || invitation.status === 'expired') {
      throw new DelegationForbiddenError(`Invitation is ${invitation.status} and cannot be accepted.`);
    }
    if (invitation.expiresAt < new Date()) {
      // Throw dedicated error so caller persists 'expired' outside the aborted transaction
      throw new InvitationExpiredError('Invitation has expired and cannot be accepted.');
    }
    if (user.normalizedEmail !== invitation.normalizedEmail) {
      throw new DelegationForbiddenError(
        'Verified identity email does not match the invited email address.'
      );
    }
    if (user.status !== 'active') {
      throw new DelegationForbiddenError(`Cannot activate invitation for ${user.status} account.`);
    }

    // Never allow invitation to overwrite Super Admin or Platform Manager
    const existingAssignment = await UserRoleAssignmentModel.findOne({
      userId: user._id,
    })
      .session(session)
      .populate<{ roleId: IRole }>('roleId');
    const existingRoleKey = (existingAssignment?.roleId as IRole)?.key;
    if (
      existingRoleKey === ROLE_KEYS.SUPER_ADMIN ||
      existingRoleKey === ROLE_KEYS.PLATFORM_MANAGER
    ) {
      throw new DelegationForbiddenError(
        `Cannot apply invitation to privileged user holding '${existingRoleKey}'.`
      );
    }

    if (invitation.intendedRoleKey === 'hostel_owner') {
      const boundPropSet = new Set<string>();
      for (const propId of invitation.propertyIds || []) {
        if (!Types.ObjectId.isValid(propId)) {
          throw new DelegationScopeError(`Invalid property ID '${propId}' in Hostel Owner invitation.`);
        }
        const prop = await PropertyModel.findOne({
          _id: propId,
          isDeleted: { $ne: true },
        }).session(session);
        if (!prop) {
          throw new DelegationScopeError(
            `Bound property '${propId}' no longer exists or has been deleted.`
          );
        }
        if (
          invitation.city &&
          normalizeCityKey(prop.city) !== normalizeCityKey(invitation.city)
        ) {
          throw new DelegationScopeError(
            `Property '${prop.name}' (${prop.city}) is outside the invitation city scope (${invitation.city}).`
          );
        }
        if (
          prop.ownerId &&
          prop.ownerId.toString() !== user._id.toString() &&
          prop.ownerId.toString() !== invitation.invitedByUserId.toString()
        ) {
          const ownerRole = await RoleModel.findOne({ key: ROLE_KEYS.HOSTEL_OWNER })
            .session(session)
            .lean();
          const currentOwnerIsHostelOwner = ownerRole
            ? Boolean(
                await UserRoleAssignmentModel.findOne({
                  userId: prop.ownerId,
                  roleId: ownerRole._id,
                  isActive: true,
                })
                  .session(session)
                  .lean()
              )
            : false;
          if (currentOwnerIsHostelOwner) {
            throw new DelegationForbiddenError(
              `Property '${prop.name}' is already owned by another Hostel Owner and cannot be reassigned without explicit authorization.`
            );
          }
        }
        prop.ownerId = user._id as Types.ObjectId;
        await prop.save({ session });
        boundPropSet.add(prop._id.toString());
      }

      // Include any existing non-deleted properties already owned by this user for scope consistency
      const existingOwnedProps = await PropertyModel.find({
        ownerId: user._id,
        isDeleted: { $ne: true },
      })
        .select('_id')
        .session(session)
        .lean();
      for (const ownedProp of existingOwnedProps) {
        boundPropSet.add(ownedProp._id.toString());
      }
      const boundPropIds = Array.from(boundPropSet);

      const { previousRoleKey, previousScopeIds } = await this.replaceUserRoleAssignment({
        targetUserId: user._id as Types.ObjectId,
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        scopeType: 'owned_property',
        scopeIds: boundPropIds,
        assignedByUserId: invitation.invitedByUserId.toString(),
        session,
      });

      const existingProfile = await OwnerProfileModel.findOne({ userId: user._id }).session(session);
      if (!existingProfile) {
        try {
          await OwnerProfileModel.create(
            [
              {
                userId: user._id,
                businessName: invitation.businessName || `${user.displayName} Hostels`,
                contact: {
                  email: user.email,
                  phone: user.phone,
                  city: invitation.city,
                  cityId: invitation.cityId || null,
                },
                verificationStatus: 'pending',
                documentRefs: [],
              },
            ],
            { session }
          );
        } catch (profileErr: any) {
          if (profileErr?.code !== 11000) {
            throw profileErr;
          }
        }
      }

      await this.recordAuditLog({
        actorId: invitation.invitedByUserId.toString(),
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        action: 'delegation.invitation.accepted',
        entityId: user._id.toString(),
        scope: 'assigned_city',
        reason: `Accepted Hostel Owner invitation (${invitation._id.toString()})`,
        before: { roleKey: previousRoleKey || ROLE_KEYS.STUDENT_TENANT, scopeIds: previousScopeIds },
        after: {
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          city: invitation.city,
          scopeIds: boundPropIds,
          boundPropertyIds: boundPropIds,
          invitationId: invitation._id.toString(),
          webhookEventId,
        },
        meta,
        session,
      });
    } else if (invitation.intendedRoleKey === 'property_manager_warden') {
      const validPropDocs = await PropertyModel.find({
        _id: { $in: invitation.propertyIds || [] },
        ownerId: invitation.invitedByUserId,
        isDeleted: { $ne: true },
      })
        .select('_id')
        .session(session)
        .lean();
      const verifiedPropIds = validPropDocs.map((p) => p._id.toString());
      if (verifiedPropIds.length === 0) {
        throw new DelegationScopeError('No valid owned properties remain bound to this warden invitation.');
      }

      const { previousRoleKey, previousScopeIds } = await this.replaceUserRoleAssignment({
        targetUserId: user._id as Types.ObjectId,
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        scopeType: 'assigned_property',
        scopeIds: verifiedPropIds,
        assignedByUserId: invitation.invitedByUserId.toString(),
        session,
      });

      await this.recordAuditLog({
        actorId: invitation.invitedByUserId.toString(),
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        action: 'delegation.invitation.accepted',
        entityId: user._id.toString(),
        scope: 'owned_property',
        reason: `Accepted Warden invitation (${invitation._id.toString()})`,
        before: { roleKey: previousRoleKey || ROLE_KEYS.STUDENT_TENANT, scopeIds: previousScopeIds },
        after: {
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          scopeIds: verifiedPropIds,
          invitationId: invitation._id.toString(),
          webhookEventId,
        },
        meta,
        session,
      });
    } else {
      throw new DelegationForbiddenError('Unsupported invitation role.');
    }

    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    invitation.acceptedByUserId = user._id as Types.ObjectId;
    invitation.lastError = undefined;
    if (webhookEventId) invitation.webhookEventId = webhookEventId;
    await invitation.save({ session });
  }

  /**
   * Reconcile a verified user's pending/failed invitation on authenticated login (fallback if webhook delayed).
   */
  public static async acceptPendingInvitationForVerifiedUser(user: IUser): Promise<boolean> {
    if (!user.normalizedEmail) return false;
    const pending = await DelegationInvitationModel.findOne({
      normalizedEmail: user.normalizedEmail,
      status: { $in: ['pending', 'failed'] },
    }).sort({ createdAt: -1 });
    if (!pending) return false;

    if (pending.expiresAt < new Date()) {
      await this.persistExpiredStatusOutsideTransaction(pending._id);
      return false;
    }

    let accepted = false;
    try {
      await withRequiredTransaction(async (session) => {
        const invDoc = await DelegationInvitationModel.findById(pending._id).session(session);
        const userDoc = await UserModel.findById(user._id).session(session);
        if (!invDoc || !userDoc || (invDoc.status !== 'pending' && invDoc.status !== 'failed')) {
          return;
        }

        await this.acceptInvitationInTransaction({
          invitation: invDoc,
          user: userDoc,
          session,
        });
        accepted = true;
      });
    } catch (error) {
      if (error instanceof InvitationExpiredError) {
        await this.persistExpiredStatusOutsideTransaction(pending._id, error.message);
        return false;
      }
      if (!(error instanceof DelegationForbiddenError)) {
        await this.persistFailedStatusOutsideTransaction(
          pending._id,
          error instanceof Error ? error.message : 'Activation failed'
        );
      }
      throw error;
    }

    return accepted;
  }

  /**
   * Process verified Clerk webhook events (`invitation.accepted`, `user.created`, `invitation.revoked`) idempotently.
   */
  public static async processClerkWebhookEvent(params: {
    eventType: string;
    eventId?: string;
    data: Record<string, any>;
    meta?: DelegationAuditMetadata;
  }): Promise<{ handled: boolean; action: string }> {
    const { eventType, eventId, data, meta } = params;

    if (eventType === 'invitation.revoked') {
      const clerkInvId = data?.id as string | undefined;
      if (!clerkInvId) return { handled: false, action: 'missing_invitation_id' };

      const updated = await DelegationInvitationModel.findOneAndUpdate(
        { clerkInvitationId: clerkInvId, status: { $in: ['pending', 'failed'] } },
        { $set: { status: 'revoked', revokedAt: new Date() } }
      );
      return { handled: Boolean(updated), action: updated ? 'invitation_revoked' : 'ignored' };
    }

    if (eventType === 'invitation.accepted') {
      const clerkInvId = data?.id as string | undefined;
      const rawEmail = data?.email_address as string | undefined;
      if (!clerkInvId || !rawEmail) {
        return { handled: false, action: 'missing_fields' };
      }

      const normalized = normalizeEmail(rawEmail);
      const existingInv = await DelegationInvitationModel.findOne({
        clerkInvitationId: clerkInvId,
      });
      if (!existingInv) {
        return { handled: false, action: 'no_matching_invitation' };
      }
      if (existingInv.status === 'accepted') {
        return { handled: true, action: 'idempotent_already_accepted' };
      }
      if (existingInv.status === 'revoked' || existingInv.status === 'expired') {
        throw new DelegationForbiddenError(
          `Invitation is ${existingInv.status} and cannot be accepted.`
        );
      }
      if (existingInv.expiresAt < new Date()) {
        await this.persistExpiredStatusOutsideTransaction(existingInv._id);
        throw new DelegationForbiddenError('Invitation has expired and cannot be accepted.');
      }
      if (existingInv.normalizedEmail !== normalized) {
        throw new DelegationForbiddenError('Webhook email does not match invited email.');
      }

      // If user already exists, accept immediately; otherwise user.created / first sign-in will accept it
      const existingUser = await UserModel.findOne({
        $or: [{ normalizedEmail: normalized }, { email: normalized }],
      });
      if (!existingUser) {
        return { handled: true, action: 'awaiting_user_creation' };
      }

      try {
        await withRequiredTransaction(async (session) => {
          const invDoc = await DelegationInvitationModel.findById(existingInv._id).session(session);
          const userDoc = await UserModel.findById(existingUser._id).session(session);
          if (!invDoc || !userDoc) return;
          await this.acceptInvitationInTransaction({
            invitation: invDoc,
            user: userDoc,
            webhookEventId: eventId,
            session,
            meta,
          });
        });
      } catch (error) {
        if (error instanceof InvitationExpiredError) {
          await this.persistExpiredStatusOutsideTransaction(existingInv._id, error.message);
          throw new DelegationForbiddenError(error.message);
        }
        if (!(error instanceof DelegationForbiddenError)) {
          await this.persistFailedStatusOutsideTransaction(
            existingInv._id,
            error instanceof Error ? error.message : 'Webhook activation failed'
          );
        }
        throw error;
      }

      return { handled: true, action: 'invitation_accepted' };
    }

    if (eventType === 'user.created') {
      const clerkUserId = data?.id as string | undefined;
      const primaryEmailId = data?.primary_email_address_id as string | undefined;
      const emailAddresses = (data?.email_addresses || []) as Array<{
        id: string;
        email_address: string;
        verification?: { status?: string };
      }>;
      const primaryEmailObj =
        emailAddresses.find((e) => e.id === primaryEmailId) || emailAddresses[0];

      if (
        !clerkUserId ||
        !primaryEmailObj?.email_address ||
        primaryEmailObj.verification?.status !== 'verified'
      ) {
        return { handled: false, action: 'unverified_or_missing_email' };
      }

      const normalized = normalizeEmail(primaryEmailObj.email_address);
      const pendingInv = await DelegationInvitationModel.findOne({
        normalizedEmail: normalized,
        status: { $in: ['pending', 'failed'] },
      }).sort({ createdAt: -1 });
      if (!pendingInv) {
        return { handled: false, action: 'no_pending_invitation' };
      }

      if (pendingInv.expiresAt < new Date()) {
        await this.persistExpiredStatusOutsideTransaction(pendingInv._id);
        throw new DelegationForbiddenError('Invitation has expired and cannot be accepted.');
      }

      const displayName =
        [data?.first_name, data?.last_name].filter(Boolean).join(' ').trim() ||
        normalized.split('@')[0] ||
        'User';

      try {
        await withRequiredTransaction(async (session) => {
          const invDoc = await DelegationInvitationModel.findById(pendingInv._id).session(session);
          if (!invDoc || invDoc.status === 'accepted') return;

          let user = await UserModel.findOne({
            $or: [{ clerkUserId }, { normalizedEmail: normalized }],
          }).session(session);

          if (user) {
            const isPlaceholder = user.clerkUserId.startsWith('pending_clerk_');
            if (!isPlaceholder && user.clerkUserId !== clerkUserId) {
              throw new DelegationForbiddenError(
                `Email "${normalized}" is already linked to a different Clerk identity.`
              );
            }
            if (isPlaceholder) {
              user.clerkUserId = clerkUserId;
              user.normalizedEmail = normalized;
              await user.save({ session });
            }
          } else {
            const [createdUser] = await UserModel.create(
              [
                {
                  clerkUserId,
                  email: normalized,
                  normalizedEmail: normalized,
                  displayName,
                  status: 'active',
                  lastSeenAt: new Date(),
                },
              ],
              { session }
            );
            user = createdUser;
          }

          await this.acceptInvitationInTransaction({
            invitation: invDoc,
            user,
            webhookEventId: eventId,
            session,
            meta,
          });
        });
      } catch (error) {
        if (error instanceof InvitationExpiredError) {
          await this.persistExpiredStatusOutsideTransaction(pendingInv._id, error.message);
          throw new DelegationForbiddenError(error.message);
        }
        if (!(error instanceof DelegationForbiddenError)) {
          await this.persistFailedStatusOutsideTransaction(
            pendingInv._id,
            error instanceof Error ? error.message : 'User creation activation failed'
          );
        }
        throw error;
      }

      return { handled: true, action: 'user_created_and_invitation_accepted' };
    }

    return { handled: false, action: 'ignored_event_type' };
  }
}
