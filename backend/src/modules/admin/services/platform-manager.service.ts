import { Types } from 'mongoose';
import { UserModel, IUser } from '../../../database/models/users/User';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  IRole,
  IUserRoleAssignment,
  IPermissionGrant,
} from '../../../database/models/access-control';
import {
  ROLE_KEYS,
  SYSTEM_ROLES,
  RoleKey,
  UserAuthorizationContext,
} from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { PermissionResolutionService } from '../../../authorization/permission-resolution.service';
import { CityModel } from '../../../database/models/cities/City';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { SessionService } from '../../sessions/services/session.service';
import {
  PlatformManagerSummary,
  PlatformManagerPermissionGrant,
  PaginationInfo,
} from '../types';
import {
  CreatePlatformManagerDto,
  UpdatePlatformManagerDto,
  PlatformManagerQueryDto,
} from '../validation/admin.validation';

export class PlatformManagerNotFoundError extends Error {
  constructor(message = 'Platform Manager not found.') {
    super(message);
    this.name = 'PlatformManagerNotFoundError';
  }
}

export class DuplicateRoleAssignmentError extends Error {
  constructor(message = 'User already has an active Platform Manager role assignment.') {
    super(message);
    this.name = 'DuplicateRoleAssignmentError';
  }
}

export class InvalidPermissionGrantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPermissionGrantError';
  }
}

export class ScopeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScopeValidationError';
  }
}

export class InvalidOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidOperationError';
  }
}

function normalizePermissionKey(key: string): string {
  const aliases: Record<string, string> = {
    'owner.kyc.review': 'owner.onboarding.manage',
    'owner.kyc.view': 'owner.onboarding.view',
    'support.ticket.manage': 'operations.complaint.manage',
    'support.ticket.view': 'operations.complaint.view',
  };
  return aliases[key] || key;
}

export class PlatformManagerService {
  /**
   * Helper to fetch or create the system Platform Manager role document.
   */
  private static async getOrCreatePlatformManagerRole(): Promise<IRole> {
    let role = await RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER });
    if (!role) {
      role = await RoleModel.create({
        key: ROLE_KEYS.PLATFORM_MANAGER,
        name: SYSTEM_ROLES.platform_manager.name,
        description: SYSTEM_ROLES.platform_manager.description,
        isSystemRole: true,
      });
    }
    return role;
  }

  /**
   * List Platform Managers with pagination, filters, assigned cities, and explicit grants.
   */
  public static async listPlatformManagers(
    query: PlatformManagerQueryDto
  ): Promise<{ managers: PlatformManagerSummary[]; pagination: PaginationInfo }> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const pmRole = await this.getOrCreatePlatformManagerRole();

    // 1. Build assignment filter
    const assignmentFilter: Record<string, unknown> = {
      roleId: pmRole._id,
    };

    if (query.city) {
      assignmentFilter.scopeIds = query.city;
    }

    const assignments = await UserRoleAssignmentModel.find(assignmentFilter);
    if (assignments.length === 0) {
      return {
        managers: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const userIds = assignments.map((a) => a.userId);

    // 2. Build user filter
    const userFilter: Record<string, unknown> = {
      _id: { $in: userIds },
    };

    if (query.status) {
      userFilter.status = query.status;
    }

    const [total, userDocs] = await Promise.all([
      UserModel.countDocuments(userFilter),
      UserModel.find(userFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const totalPages = Math.ceil(total / limit) || 0;

    if (userDocs.length === 0) {
      return {
        managers: [],
        pagination: { page, limit, total, totalPages },
      };
    }

    // 3. Map assignments by userId
    const assignmentMap = new Map<string, IUserRoleAssignment>();
    for (const a of assignments) {
      assignmentMap.set(a.userId.toString(), a);
    }

    // 4. Fetch permission grants for these assignments
    const pagedAssignmentIds = userDocs
      .map((u) => assignmentMap.get(u._id.toString())?._id)
      .filter((id): id is Types.ObjectId => Boolean(id));

    const grantDocs = await PermissionGrantModel.find({
      roleAssignmentId: { $in: pagedAssignmentIds },
    });

    const grantsByAssignment = new Map<string, PlatformManagerPermissionGrant[]>();
    for (const g of grantDocs) {
      const aId = g.roleAssignmentId.toString();
      if (!grantsByAssignment.has(aId)) {
        grantsByAssignment.set(aId, []);
      }
      grantsByAssignment.get(aId)!.push({
        id: g._id.toString(),
        permissionKey: g.permissionKey,
        effect: g.effect,
        cityId: g.cityId || undefined,
      });
    }

    // 5. Assemble sanitized summaries
    const managers: PlatformManagerSummary[] = userDocs.map((u) => {
      const assignment = assignmentMap.get(u._id.toString())!;
      const permissions = grantsByAssignment.get(assignment._id.toString()) || [];

      return {
        id: u._id.toString(),
        clerkUserId: u.clerkUserId,
        email: u.email,
        phone: u.phone || undefined,
        displayName: u.displayName,
        status: u.status,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        assignment: {
          id: assignment._id.toString(),
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          scopeType: assignment.scopeType,
          scopeIds: assignment.scopeIds || [],
          isActive: assignment.isActive,
        },
        permissions,
      };
    });

    return {
      managers,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  /**
   * Create or reconcile a Platform Manager, assign delegated city scope, and record explicit grants.
   */
  public static async createPlatformManager(
    dto: CreatePlatformManagerDto,
    adminContext: UserAuthorizationContext
  ): Promise<PlatformManagerSummary> {
    const { email, displayName, phone, clerkUserId, permissions } = dto;
    const scopeType = dto.scopeType || (dto.assignedProperties?.length ? 'assigned_property' : 'assigned_city');
    const scopeIds = scopeType === 'assigned_property' ? (dto.assignedProperties || []) : (dto.assignedCities || []);

    // 0. Enforce active cities check: only active registered cities can be newly assigned
    if (scopeType === 'assigned_city' && dto.assignedCities && dto.assignedCities.length > 0) {
      for (const cityIdentifier of dto.assignedCities) {
        const cityDoc = Types.ObjectId.isValid(cityIdentifier)
          ? await CityModel.findById(cityIdentifier)
          : await CityModel.findOne({
              $or: [
                { normalizedName: cityIdentifier.trim().toLowerCase() },
                { name: new RegExp(`^${cityIdentifier.trim()}$`, 'i') },
              ],
            });
        if (cityDoc && cityDoc.status !== 'active') {
          throw new ScopeValidationError(
            `Cannot assign deactivated city '${cityDoc.name}' to Platform Manager.`
          );
        }
      }
    }

    // 1. Validate each permission grant proposal
    if (permissions && permissions.length > 0) {
      for (const p of permissions) {
        p.permissionKey = normalizePermissionKey(p.permissionKey);
        const effect = p.effect || 'allow';
        const validation = PermissionResolutionService.validateGrant({
          permissionKey: p.permissionKey,
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          scopeType,
          effect,
          cityId: p.cityId,
        });

        if (!validation.valid) {
          throw new InvalidPermissionGrantError(
            validation.reason || `Invalid permission grant for '${p.permissionKey}'`
          );
        }

        if (scopeType === 'assigned_city' && p.cityId && !scopeIds.includes(p.cityId)) {
          throw new ScopeValidationError(
            `Permission grant for '${p.permissionKey}' specifies cityId '${p.cityId}', which is not within assigned cities: ${scopeIds.join(
              ', '
            )}`
          );
        }
      }
    }

    const pmRole = await this.getOrCreatePlatformManagerRole();

    // 2. Check if user already exists
    let user = await UserModel.findOne({ email: email.toLowerCase() });

    if (user) {
      // Check for existing active Platform Manager assignment
      const existingAssignment = await UserRoleAssignmentModel.findOne({
        userId: user._id,
        roleId: pmRole._id,
        isActive: true,
      });

      if (existingAssignment) {
        throw new DuplicateRoleAssignmentError();
      }
    } else {
      // Create user record
      const assignedClerkId = clerkUserId || `pending_clerk_${new Types.ObjectId().toString()}`;
      user = await UserModel.create({
        clerkUserId: assignedClerkId,
        email: email.toLowerCase(),
        displayName: displayName.trim(),
        phone: phone?.trim(),
        status: clerkUserId ? 'active' : 'pending',
      });
    }

    // 3. Atomically replace any prior role assignment (e.g. initial student_tenant) with the PM role
    const priorAssignments = await UserRoleAssignmentModel.find({ userId: user._id });
    const priorIds = priorAssignments.map((a) => a._id);
    if (priorIds.length > 0) {
      await PermissionGrantModel.deleteMany({ roleAssignmentId: { $in: priorIds } });
      await UserRoleAssignmentModel.deleteMany({ userId: user._id });
    }

    // Create role assignment with delegated scope (assigned_city or assigned_property)
    const assignment = await UserRoleAssignmentModel.create({
      userId: user._id,
      roleId: pmRole._id,
      scopeType,
      scopeIds,
      isActive: true,
      assignedBy: new Types.ObjectId(adminContext.internalUserId),
    });

    // 4. Create explicit permission grants (or seed standard baseline if none provided)
    const createdGrants: PlatformManagerPermissionGrant[] = [];
    const effectivePermissions =
      permissions && permissions.length > 0
        ? permissions
        : [
            { permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.AUDIT_LOGS_VIEW, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.REPORTS_VIEW, effect: 'allow' as const },
            { permissionKey: SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW, effect: 'allow' as const },
          ];

    for (const p of effectivePermissions) {
      const grantDoc = await PermissionGrantModel.create({
        roleAssignmentId: assignment._id,
        permissionKey: p.permissionKey,
        effect: p.effect || 'allow',
        cityId: (p as any).cityId || undefined,
        grantedBy: new Types.ObjectId(adminContext.internalUserId),
      });

      createdGrants.push({
        id: grantDoc._id.toString(),
        permissionKey: grantDoc.permissionKey,
        effect: grantDoc.effect,
        cityId: grantDoc.cityId || undefined,
      });
    }

    await AuditLogModel.create({
      actorId: new Types.ObjectId(adminContext.internalUserId),
      activeRole: adminContext.activeRole,
      action: 'platform_manager.created',
      entityType: 'user',
      entityId: user._id.toString(),
      scope: 'platform_all',
      reason: `Created Platform Manager (${scopeType})`,
      after: {
        roleKey: ROLE_KEYS.PLATFORM_MANAGER,
        scopeType,
        scopeIds,
        permissionsCount: createdGrants.length,
      },
      occurredAt: new Date(),
    });

    return {
      id: user._id.toString(),
      clerkUserId: user.clerkUserId,
      email: user.email,
      phone: user.phone || undefined,
      displayName: user.displayName,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      assignment: {
        id: assignment._id.toString(),
        roleKey: ROLE_KEYS.PLATFORM_MANAGER,
        scopeType: assignment.scopeType,
        scopeIds: assignment.scopeIds || [],
        isActive: assignment.isActive,
      },
      permissions: createdGrants,
    };
  }

  /**
   * Update a Platform Manager's scope, permissions or status.
   */
  public static async updatePlatformManager(
    managerId: string,
    dto: UpdatePlatformManagerDto,
    adminContext: UserAuthorizationContext
  ): Promise<PlatformManagerSummary> {
    if (!Types.ObjectId.isValid(managerId)) {
      throw new PlatformManagerNotFoundError('Invalid manager ID.');
    }

    const pmRole = await this.getOrCreatePlatformManagerRole();

    // 1. Find user and role assignment
    let user = await UserModel.findById(managerId);
    let assignment: IUserRoleAssignment | null = null;

    if (user) {
      assignment = await UserRoleAssignmentModel.findOne({
        userId: user._id,
        roleId: pmRole._id,
      });

      if (!assignment) {
        // Check if user is Super Admin
        const superAdminRole = await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN });
        if (superAdminRole) {
          const saAssignment = await UserRoleAssignmentModel.findOne({
            userId: user._id,
            roleId: superAdminRole._id,
          });
          if (saAssignment) {
            throw new InvalidOperationError(
              'Cannot manage Super Admin accounts via Platform Manager management endpoint.'
            );
          }
        }
        throw new PlatformManagerNotFoundError(
          'Platform Manager role assignment not found for this user.'
        );
      }
    } else {
      // Try resolving managerId as assignment ID
      assignment = await UserRoleAssignmentModel.findOne({
        _id: managerId,
        roleId: pmRole._id,
      });

      if (!assignment) {
        throw new PlatformManagerNotFoundError();
      }

      user = await UserModel.findById(assignment.userId);
      if (!user) {
        throw new PlatformManagerNotFoundError('Associated user not found.');
      }
    }

    // 2. Validate proposed permission updates and scope consistency
    const targetScopeType = dto.scopeType || assignment.scopeType;
    const effectiveScopeIds =
      dto.assignedProperties !== undefined
        ? dto.assignedProperties
        : dto.assignedCities !== undefined
        ? dto.assignedCities
        : assignment.scopeIds || [];

    // Enforce active cities check on update
    if (targetScopeType === 'assigned_city' && dto.assignedCities && dto.assignedCities.length > 0) {
      for (const cityIdentifier of dto.assignedCities) {
        const cityDoc = Types.ObjectId.isValid(cityIdentifier)
          ? await CityModel.findById(cityIdentifier)
          : await CityModel.findOne({
              $or: [
                { normalizedName: cityIdentifier.trim().toLowerCase() },
                { name: new RegExp(`^${cityIdentifier.trim()}$`, 'i') },
              ],
            });
        if (cityDoc && cityDoc.status !== 'active') {
          throw new ScopeValidationError(
            `Cannot assign deactivated city '${cityDoc.name}' to Platform Manager.`
          );
        }
      }
    }

    if (dto.permissions && dto.permissions.length > 0) {
      for (const p of dto.permissions) {
        p.permissionKey = normalizePermissionKey(p.permissionKey);
        const validation = PermissionResolutionService.validateGrant({
          permissionKey: p.permissionKey,
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          scopeType: targetScopeType,
          effect: p.effect,
          cityId: p.cityId,
        });

        if (!validation.valid) {
          throw new InvalidPermissionGrantError(
            validation.reason || `Invalid permission grant for '${p.permissionKey}'`
          );
        }

        if (targetScopeType === 'assigned_city' && p.cityId && !effectiveScopeIds.includes(p.cityId)) {
          throw new ScopeValidationError(
            `Permission grant for '${p.permissionKey}' specifies cityId '${p.cityId}', which is not within assigned cities: ${effectiveScopeIds.join(
              ', '
            )}`
          );
        }
      }
    }

    const previousStatus = user.status;
    const previousIsActive = assignment.isActive;
    const previousScopeIds = [...(assignment.scopeIds || [])];

    // 3. Apply updates to User status
    if (dto.status) {
      user.status = dto.status;
      await user.save();
      if (dto.status === 'suspended') {
        await SessionService.revokeAllUserSessions(
          user._id.toString(),
          'PLATFORM_MANAGER_SUSPENDED'
        );
      }
    }

    // 4. Apply updates to Assignment scope and isActive
    if (dto.scopeType !== undefined) {
      assignment.scopeType = dto.scopeType;
    }
    if (dto.assignedProperties !== undefined) {
      assignment.scopeIds = dto.assignedProperties;
    } else if (dto.assignedCities !== undefined) {
      assignment.scopeIds = dto.assignedCities;
    }

    if (dto.isActive !== undefined) {
      assignment.isActive = dto.isActive;
      if (dto.isActive === false) {
        await SessionService.revokeAllUserSessions(
          user._id.toString(),
          'PLATFORM_MANAGER_DEACTIVATED'
        );
      }
    }

    await assignment.save();

    // 5. Update permission grants
    if (dto.permissions !== undefined) {
      if (dto.replacePermissions) {
        // Replace: delete all existing grants on this assignment
        await PermissionGrantModel.deleteMany({ roleAssignmentId: assignment._id });
        for (const p of dto.permissions) {
          await PermissionGrantModel.create({
            roleAssignmentId: assignment._id,
            permissionKey: p.permissionKey,
            effect: p.effect,
            cityId: p.cityId || undefined,
            grantedBy: new Types.ObjectId(adminContext.internalUserId),
          });
        }
      } else {
        // Incremental update/upsert
        for (const p of dto.permissions) {
          const filter: Record<string, unknown> = {
            roleAssignmentId: assignment._id,
            permissionKey: p.permissionKey,
          };
          if (p.cityId) {
            filter.cityId = p.cityId;
          } else {
            filter.cityId = { $exists: false };
          }

          await PermissionGrantModel.updateOne(
            filter,
            {
              $set: {
                effect: p.effect,
                cityId: p.cityId || undefined,
                grantedBy: new Types.ObjectId(adminContext.internalUserId),
              },
            },
            { upsert: true }
          );
        }
      }
    }

    // 6. Query refreshed grants
    const currentGrants = await PermissionGrantModel.find({
      roleAssignmentId: assignment._id,
    });

    const formattedGrants: PlatformManagerPermissionGrant[] = currentGrants.map((g) => ({
      id: g._id.toString(),
      permissionKey: g.permissionKey,
      effect: g.effect,
      cityId: g.cityId || undefined,
    }));

    const auditAction =
      dto.status === 'suspended' || dto.isActive === false
        ? 'platform_manager.suspended'
        : dto.status === 'active' && previousStatus === 'suspended'
        ? 'platform_manager.reactivated'
        : 'platform_manager.updated';

    await AuditLogModel.create({
      actorId: new Types.ObjectId(adminContext.internalUserId),
      activeRole: adminContext.activeRole,
      action: auditAction,
      entityType: 'user',
      entityId: user._id.toString(),
      scope: 'platform_all',
      reason: `Updated Platform Manager governance state`,
      before: {
        status: previousStatus,
        isActive: previousIsActive,
        scopeIds: previousScopeIds,
      },
      after: {
        status: user.status,
        isActive: assignment.isActive,
        scopeIds: assignment.scopeIds || [],
        permissionsCount: formattedGrants.length,
      },
      occurredAt: new Date(),
    });

    return {
      id: user._id.toString(),
      clerkUserId: user.clerkUserId,
      email: user.email,
      phone: user.phone || undefined,
      displayName: user.displayName,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      assignment: {
        id: assignment._id.toString(),
        roleKey: ROLE_KEYS.PLATFORM_MANAGER,
        scopeType: assignment.scopeType,
        scopeIds: assignment.scopeIds || [],
        isActive: assignment.isActive,
      },
      permissions: formattedGrants,
    };
  }
}
