import { ClientSession, Types } from 'mongoose';
import { createClerkClient } from '@clerk/express';
import { config } from '../../../config';
import { UserModel, IUser } from '../../../database/models/users/User';
import { normalizeEmail } from '../../../shared/email-normalization.utils';
import {
  RoleModel,
  UserRoleAssignmentModel,
  PermissionGrantModel,
  DelegationInvitationModel,
  IRole,
} from '../../../database/models/access-control';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { withRequiredTransaction } from '../../../database/transaction';
import { UserAuthorizationContext, RoleKey, ROLE_KEYS, SYSTEM_ROLES, ScopeType } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { sanitizeUser } from '../../users/services/user.service';
import { SanitizedUser } from '../../users/types';
import { AdminUserListItem, PaginationInfo, UserRoleAssignmentSummary } from '../types';
import {
  AdminUserQueryDto,
  CreateAdminUserDto,
  UpdateAdminUserDto,
} from '../validation/admin.validation';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { PaymentEventModel, InvoiceModel } from '../../../database/models/finance';
import { PropertyModel } from '../../../database/models/properties/Property';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';
import { SessionService } from '../../sessions/services/session.service';

export class UserNotFoundError extends Error {
  constructor(message = 'User not found.') {
    super(message);
    this.name = 'UserNotFoundError';
  }
}

export class SelfSuspensionError extends Error {
  constructor(message = 'Super Admin cannot suspend their own account.') {
    super(message);
    this.name = 'SelfSuspensionError';
  }
}

/**
 * Escapes special characters for safe use in MongoDB RegExp queries to prevent regex injection.
 */
function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

export class AdminUserService {
  /**
   * Synchronize all registered users from Clerk into MongoDB.
   */
  public static async syncClerkUsers(): Promise<{
    totalClerkUsers: number;
    createdCount: number;
    updatedCount: number;
  }> {
    if (!config.clerkSecretKey) {
      return { totalClerkUsers: 0, createdCount: 0, updatedCount: 0 };
    }

    try {
      const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
      const clerkUsers = await clerk.users.getUserList({ limit: 100 });

      let studentRole = await RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT });
      if (!studentRole) {
        studentRole = await RoleModel.create({
          key: ROLE_KEYS.STUDENT_TENANT,
          name: SYSTEM_ROLES.student_tenant.name,
          description: SYSTEM_ROLES.student_tenant.description,
          isSystemRole: true,
        });
      }

      let createdCount = 0;
      let updatedCount = 0;

      for (const clerkUser of clerkUsers.data || []) {
        const primaryEmail =
          clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
            ?.emailAddress ||
          clerkUser.emailAddresses[0]?.emailAddress ||
          `${clerkUser.id}@clerk.local`;

        const displayName =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
          clerkUser.username ||
          primaryEmail.split('@')[0] ||
          'User';

        let normalizedPrimaryEmail = primaryEmail.toLowerCase().trim();
        try {
          normalizedPrimaryEmail = normalizeEmail(primaryEmail);
        } catch {
          normalizedPrimaryEmail = primaryEmail.toLowerCase().trim();
        }

        const phone = clerkUser.phoneNumbers?.[0]?.phoneNumber || undefined;

        let user = await UserModel.findOne({ clerkUserId: clerkUser.id });

        if (!user) {
          user = await UserModel.findOne({
            $or: [{ normalizedEmail: normalizedPrimaryEmail }, { email: normalizedPrimaryEmail }],
          });
          if (user) {
            user.clerkUserId = clerkUser.id;
            user.normalizedEmail = normalizedPrimaryEmail;
            user.displayName = displayName;
            if (phone) user.phone = phone;
            user.lastSeenAt = new Date(clerkUser.lastSignInAt || clerkUser.createdAt || Date.now());
            await user.save();
            updatedCount++;
          } else {
            user = await UserModel.create({
              clerkUserId: clerkUser.id,
              email: normalizedPrimaryEmail,
              normalizedEmail: normalizedPrimaryEmail,
              displayName,
              phone,
              status: 'active',
              lastSeenAt: new Date(clerkUser.lastSignInAt || clerkUser.createdAt || Date.now()),
              createdAt: new Date(clerkUser.createdAt || Date.now()),
            });
            createdCount++;
          }
        } else {
          let changed = false;
          if (user.email !== normalizedPrimaryEmail || user.normalizedEmail !== normalizedPrimaryEmail) {
            user.email = normalizedPrimaryEmail;
            user.normalizedEmail = normalizedPrimaryEmail;
            changed = true;
          }
          if (user.displayName !== displayName && displayName !== 'User') {
            user.displayName = displayName;
            changed = true;
          }
          if (phone && user.phone !== phone) {
            user.phone = phone;
            changed = true;
          }
          if (changed) {
            await user.save();
            updatedCount++;
          }
        }

        const existingAssignment = await UserRoleAssignmentModel.findOne({
          userId: user._id,
          isActive: true,
        });

        if (!existingAssignment) {
          await UserRoleAssignmentModel.create({
            userId: user._id,
            roleId: studentRole._id,
            scopeType: 'own_record',
            scopeIds: [],
            isActive: true,
          });
        }
      }

      return {
        totalClerkUsers: clerkUsers.data.length,
        createdCount,
        updatedCount,
      };
    } catch (err) {
      console.error('[AdminUserService] Error during Clerk sync:', err);
      return { totalClerkUsers: 0, createdCount: 0, updatedCount: 0 };
    }
  }

  /**
   * Search and filter platform users with pagination and populated role assignments.
   */
  public static async listUsers(
    query: AdminUserQueryDto
  ): Promise<{ users: AdminUserListItem[]; pagination: PaginationInfo }> {
    // Auto-sync Clerk users on default first page load
    if (config.clerkSecretKey && (!query.page || query.page === 1) && !query.search) {
      try {
        await AdminUserService.syncClerkUsers();
      } catch (err) {
        console.error('[AdminUserService] Auto-sync skipped:', err);
      }
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, unknown> = {};

    // 1. Status filter
    if (query.status) {
      mongoFilter.status = query.status;
    }

    // 2. Role filter
    if (query.role) {
      const roleDoc = await RoleModel.findOne({ key: query.role });
      if (roleDoc) {
        const assignments = await UserRoleAssignmentModel.find({
          roleId: roleDoc._id,
          isActive: true,
        }).select('userId');
        const userIds = assignments.map((a) => a.userId);
        mongoFilter._id = { $in: userIds };
      } else {
        // Role key does not exist; return empty result
        return {
          users: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }
    }

    // 3. Search filter across displayName, email, phone
    if (query.search) {
      const safeSearch = escapeRegex(query.search);
      const searchRegex = new RegExp(safeSearch, 'i');
      const searchCondition = [
        { displayName: { $regex: searchRegex } },
        { email: { $regex: searchRegex } },
        { phone: { $regex: searchRegex } },
      ];

      if (mongoFilter._id) {
        mongoFilter.$and = [{ _id: mongoFilter._id }, { $or: searchCondition }];
        delete mongoFilter._id;
      } else {
        mongoFilter.$or = searchCondition;
      }
    }

    // 4. Query total count and paginated items
    const [total, userDocs] = await Promise.all([
      UserModel.countDocuments(mongoFilter),
      UserModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const totalPages = Math.ceil(total / limit) || 0;

    if (userDocs.length === 0) {
      return {
        users: [],
        pagination: { page, limit, total, totalPages },
      };
    }

    // 5. Populate role assignments for all returned users
    const userIds = userDocs.map((u) => u._id);
    const allAssignments = await UserRoleAssignmentModel.find({
      userId: { $in: userIds },
    }).populate<{ roleId: IRole }>('roleId');

    // Group assignments by userId
    const assignmentsByUser = new Map<string, UserRoleAssignmentSummary[]>();
    for (const assignment of allAssignments) {
      const uId = assignment.userId.toString();
      const role = assignment.roleId as IRole;
      if (!assignmentsByUser.has(uId)) {
        assignmentsByUser.set(uId, []);
      }
      assignmentsByUser.get(uId)!.push({
        id: assignment._id.toString(),
        roleKey: role ? (role.key as RoleKey) : ('student_tenant' as RoleKey),
        roleName: role ? role.name : 'Unknown Role',
        scopeType: assignment.scopeType,
        scopeIds: assignment.scopeIds || [],
        isActive: assignment.isActive,
      });
    }

    // 6. Assemble sanitized results
    const items: AdminUserListItem[] = userDocs.map((user) => {
      const sanitized = sanitizeUser(user);
      const roleAssignments = assignmentsByUser.get(user._id.toString()) || [];
      return {
        ...sanitized,
        roleAssignments,
      };
    });

    return {
      users: items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  /**
   * Ensure we never suspend, deactivate, delete, or demote the last remaining active Super Admin.
   */
  private static async assertNotLastActiveSuperAdmin(
    targetUserId: Types.ObjectId,
    session?: ClientSession
  ): Promise<void> {
    const superAdminRole = await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN }).session(
      session || null
    );
    if (!superAdminRole) return;

    const isTargetSuperAdmin = await UserRoleAssignmentModel.findOne({
      userId: targetUserId,
      roleId: superAdminRole._id,
      isActive: true,
    }).session(session || null);

    if (!isTargetSuperAdmin) return;

    const otherActiveAssignments = await UserRoleAssignmentModel.find({
      roleId: superAdminRole._id,
      isActive: true,
      userId: { $ne: targetUserId },
    })
      .select('userId')
      .session(session || null)
      .lean();

    if (otherActiveAssignments.length === 0) {
      throw new Error(
        'Safety safeguard: Cannot suspend, delete, or demote the last remaining active Super Admin.'
      );
    }

    const otherActiveUsersCount = await UserModel.countDocuments({
      _id: { $in: otherActiveAssignments.map((a) => a.userId) },
      status: 'active',
    }).session(session || null);

    if (otherActiveUsersCount === 0) {
      throw new Error(
        'Safety safeguard: Cannot suspend, delete, or demote the last remaining active Super Admin.'
      );
    }
  }

  /**
   * Suspend or reactivate an account with self-lockout and last-Super-Admin safeguards.
   */
  public static async updateUserStatus(
    targetUserId: string,
    newStatus: 'active' | 'suspended',
    adminContext: UserAuthorizationContext,
    reason?: string
  ): Promise<SanitizedUser> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new UserNotFoundError('Invalid user ID.');
    }

    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
      throw new UserNotFoundError();
    }

    // Self-lockout safeguard: Super Admin cannot suspend themselves
    if (
      (targetUser._id.toString() === adminContext.internalUserId ||
        targetUser.clerkUserId === adminContext.clerkUserId) &&
      newStatus === 'suspended'
    ) {
      throw new SelfSuspensionError();
    }

    const prevStatus = targetUser.status;
    const savedUser = await withRequiredTransaction(async (session) => {
      if (newStatus === 'suspended') {
        await this.assertNotLastActiveSuperAdmin(targetUser._id as Types.ObjectId, session);
      }

      const lockedUser = await UserModel.findByIdAndUpdate(
        targetUser._id,
        { $set: { status: newStatus } },
        { session, returnDocument: 'after' }
      );
      if (!lockedUser) {
        throw new UserNotFoundError();
      }

      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(adminContext.internalUserId),
            activeRole: adminContext.activeRole,
            action: newStatus === 'suspended' ? 'admin.user.suspended' : 'admin.user.reactivated',
            entityType: 'user',
            entityId: lockedUser._id.toString(),
            scope: 'platform_all',
            reason: reason?.trim() || `Account status changed to ${newStatus}`,
            before: { status: prevStatus },
            after: { status: newStatus },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      return lockedUser;
    });

    if (newStatus === 'suspended') {
      await SessionService.revokeAllUserSessions(savedUser._id.toString(), 'ADMIN_SUSPENDED');
    }

    return sanitizeUser(savedUser);
  }

  /**
   * Revoke/remove a specific role assignment from a user.
   */
  public static async removeRole(
    targetUserId: string,
    roleKeyOrAssignmentId: string,
    adminContext: UserAuthorizationContext
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new UserNotFoundError('Invalid user ID.');
    }

    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
      throw new UserNotFoundError();
    }

    // Find assignment: either by assignment _id or by role key
    let assignment = null;
    if (Types.ObjectId.isValid(roleKeyOrAssignmentId)) {
      assignment = await UserRoleAssignmentModel.findOne({
        _id: roleKeyOrAssignmentId,
        userId: targetUser._id,
      });
    }

    if (!assignment) {
      const role = await RoleModel.findOne({ key: roleKeyOrAssignmentId as any });
      if (role) {
        assignment = await UserRoleAssignmentModel.findOne({
          userId: targetUser._id,
          roleId: role._id,
        });
      }
    }

    if (!assignment) {
      throw new Error(`Role assignment not found for user "${targetUser.displayName}".`);
    }

    // Resolve the role key
    const roleDoc = await RoleModel.findById(assignment.roleId);
    const roleKey = roleDoc ? (roleDoc as unknown as IRole).key : undefined;

    // Self-lockout safeguard: Super Admin cannot revoke Super Admin role from themselves
    if (
      (targetUser._id.toString() === adminContext.internalUserId ||
        targetUser.clerkUserId === adminContext.clerkUserId) &&
      roleKey === ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new Error('Self-lockout safeguard: Super Admin cannot revoke the Super Admin role from their own account.');
    }

    await withRequiredTransaction(async (session) => {
      if (roleKey === ROLE_KEYS.SUPER_ADMIN) {
        await this.assertNotLastActiveSuperAdmin(targetUser._id as Types.ObjectId, session);
      }

      // Delete the assignment
      await UserRoleAssignmentModel.deleteOne({ _id: assignment._id }).session(session);

      // If platform manager, clean up any associated permission grants
      if (roleKey === ROLE_KEYS.PLATFORM_MANAGER) {
        await PermissionGrantModel.deleteMany({ roleAssignmentId: assignment._id }).session(session);
      }

      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(adminContext.internalUserId),
            activeRole: adminContext.activeRole,
            action: 'admin.user.role_removed',
            entityType: 'user',
            entityId: targetUser._id.toString(),
            scope: 'platform_all',
            reason: `Removed role '${roleKey || roleKeyOrAssignmentId}'`,
            before: { roleKey, scopeIds: assignment.scopeIds || [] },
            after: { removed: true },
            occurredAt: new Date(),
          },
        ],
        { session }
      );
    });

    return AdminUserService.getUserWithRoles(targetUser._id.toString());
  }

  /**
   * Assign a new role to a user.
   */
  public static async assignRole(
    targetUserId: string,
    roleKey: string,
    scopeType?: ScopeType,
    scopeIds: string[] = [],
    adminContext?: UserAuthorizationContext
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new UserNotFoundError('Invalid user ID.');
    }

    const resolvedUserId = await withRequiredTransaction(async (session) => {
      const targetUser = await UserModel.findById(targetUserId).session(session);
      if (!targetUser) {
        throw new UserNotFoundError();
      }

      let role = await RoleModel.findOne({ key: roleKey as any }).session(session);
      if (!role) {
        // Create role if system role definition exists
        const sysRole = SYSTEM_ROLES[roleKey as RoleKey];
        if (sysRole) {
          const [createdRole] = await RoleModel.create(
            [
              {
                key: roleKey as any,
                name: sysRole.name,
                description: sysRole.description,
                isSystemRole: true,
              },
            ],
            { session }
          );
          role = createdRole;
        } else {
          throw new Error(`Role "${roleKey}" does not exist in the system.`);
        }
      }

      const roleTyped = role as unknown as IRole & { _id: Types.ObjectId };

      // Default scope mapping
      const defaultScope: ScopeType =
        roleTyped.key === ROLE_KEYS.SUPER_ADMIN
          ? 'platform_all'
          : roleTyped.key === ROLE_KEYS.PLATFORM_MANAGER
          ? 'assigned_city'
          : roleTyped.key === ROLE_KEYS.HOSTEL_OWNER
          ? 'owned_property'
          : roleTyped.key === ROLE_KEYS.PROPERTY_MANAGER_WARDEN
          ? 'assigned_property'
          : 'own_record';

      const effectiveScope = scopeType || defaultScope;

      // Self-demotion / modification safeguard: acting user cannot modify their own privileged role
      if (
        adminContext &&
        (targetUser._id.toString() === adminContext.internalUserId ||
          targetUser.clerkUserId === adminContext.clerkUserId)
      ) {
        const currentAssignment = await UserRoleAssignmentModel.findOne({ userId: targetUser._id })
          .populate<{ roleId: IRole }>('roleId')
          .session(session);
        const currentRoleKey = (currentAssignment?.roleId as IRole)?.key;
        if (currentRoleKey === ROLE_KEYS.SUPER_ADMIN && roleTyped.key !== ROLE_KEYS.SUPER_ADMIN) {
          throw new Error('Self-lockout safeguard: Super Admin cannot demote their own account.');
        }
      }

      // Last-active-Super-Admin safeguard: cannot demote the last remaining active Super Admin
      if (roleTyped.key !== ROLE_KEYS.SUPER_ADMIN) {
        await AdminUserService.assertNotLastActiveSuperAdmin(targetUser._id, session);
      }

      // STRICT SINGLE ROLE ENFORCEMENT:
      // Atomic role replacement: remove any existing role assignment and grants before establishing the new one.
      const oldAssignments = await UserRoleAssignmentModel.find({ userId: targetUser._id }).session(session);
      const oldAssignmentIds = oldAssignments.map((a) => a._id);

      if (oldAssignmentIds.length > 0) {
        await PermissionGrantModel.deleteMany(
          { roleAssignmentId: { $in: oldAssignmentIds } },
          { session }
        );
      }

      const newAssignment = await UserRoleAssignmentModel.findOneAndUpdate(
        { userId: targetUser._id },
        {
          $set: {
            roleId: roleTyped._id,
            scopeType: effectiveScope,
            scopeIds,
            isActive: true,
            assignedBy: adminContext?.internalUserId
              ? new Types.ObjectId(adminContext.internalUserId)
              : undefined,
          },
        },
        { upsert: true, returnDocument: 'after', session }
      );

      // If assigned role is PLATFORM_MANAGER and no grants exist yet, seed standard baseline grants
      if (roleTyped.key === ROLE_KEYS.PLATFORM_MANAGER) {
        const pmBaselinePermissions = [
          SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW,
          SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE,
          SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT,
          SYSTEM_PERMISSIONS.OWNER_ONBOARDING_VIEW,
          SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE,
          SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
          SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
          SYSTEM_PERMISSIONS.AUDIT_LOGS_VIEW,
          SYSTEM_PERMISSIONS.REPORTS_VIEW,
          SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
        ];
        for (const permKey of pmBaselinePermissions) {
          await PermissionGrantModel.findOneAndUpdate(
            { roleAssignmentId: newAssignment._id, permissionKey: permKey },
            {
              roleAssignmentId: newAssignment._id,
              permissionKey: permKey,
              effect: 'allow',
              grantedBy: adminContext?.internalUserId
                ? new Types.ObjectId(adminContext.internalUserId)
                : targetUser._id,
            },
            { upsert: true, returnDocument: 'after', session }
          );
        }
      }

      // Record audit log for authoritative role replacement (durable)
      if (adminContext?.internalUserId) {
        await AuditLogModel.create(
          [
            {
              actorId: new Types.ObjectId(adminContext.internalUserId),
              activeRole: adminContext.activeRole,
              action: 'user.role.replaced',
              entityType: 'user',
              entityId: targetUser._id.toString(),
              scope: 'platform_all',
              reason: 'Admin single role reassignment',
              after: {
                newRole: roleTyped.key,
                scopeType: effectiveScope,
                scopeIds,
              },
              occurredAt: new Date(),
            },
          ],
          { session }
        );
      }

      return targetUser._id.toString();
    });

    return AdminUserService.getUserWithRoles(resolvedUserId);
  }

  /**
   * Create or provision a user administratively (Requirement C4).
   */
  public static async provisionUser(
    dto: CreateAdminUserDto,
    adminContext: UserAuthorizationContext
  ): Promise<AdminUserListItem> {
    const normalized = normalizeEmail(dto.email);

    const existing = await UserModel.findOne({
      $or: [{ normalizedEmail: normalized }, { email: normalized }],
    });

    if (existing) {
      throw new Error(`An account with email "${dto.email}" already exists.`);
    }

    let clerkId = `admin_created_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Try creating user in Clerk if clerkSecretKey is present
    if (config.clerkSecretKey) {
      try {
        const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
        const nameParts = dto.displayName.trim().split(' ');
        const firstName = nameParts[0] || 'User';
        const lastName = nameParts.slice(1).join(' ') || undefined;

        const clerkUser = await clerk.users.createUser({
          emailAddress: [normalized],
          firstName,
          lastName,
          skipPasswordRequirement: true,
        });
        clerkId = clerkUser.id;
      } catch (clerkErr) {
        console.warn(
          '[AdminUserService] Clerk remote user creation note:',
          clerkErr instanceof Error ? clerkErr.message : clerkErr
        );
      }
    }

    const newUser = await UserModel.create({
      clerkUserId: clerkId,
      email: normalized,
      normalizedEmail: normalized,
      displayName: dto.displayName.trim(),
      phone: dto.phone?.trim(),
      status: 'active',
      lastSeenAt: new Date(),
    });

    // Assign requested role
    await AdminUserService.assignRole(
      newUser._id.toString(),
      dto.roleKey || ROLE_KEYS.STUDENT_TENANT,
      dto.scopeType,
      dto.scopeIds,
      adminContext
    );

    return AdminUserService.getUserWithRoles(newUser._id.toString());
  }

  /**
   * Update user profile fields administratively.
   * Never modifies roles as a side effect of profile updates.
   */
  public static async updateUser(
    targetUserId: string,
    dto: UpdateAdminUserDto,
    adminContext: UserAuthorizationContext
  ): Promise<AdminUserListItem> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new UserNotFoundError('Invalid user ID.');
    }

    const user = await UserModel.findById(targetUserId);
    if (!user) throw new UserNotFoundError();

    if (
      dto.status === 'suspended' &&
      (user._id.toString() === adminContext.internalUserId ||
        user.clerkUserId === adminContext.clerkUserId)
    ) {
      throw new SelfSuspensionError();
    }

    const previousAvatarAssetId = user.avatarAssetId;
    const beforeState = {
      displayName: user.displayName,
      phone: user.phone,
      status: user.status,
    };

    const updatedUser = await withRequiredTransaction(async (session) => {
      if (dto.status === 'suspended') {
        await this.assertNotLastActiveSuperAdmin(user._id as Types.ObjectId, session);
      }

      const updateFields: Record<string, unknown> = {};
      if (dto.displayName !== undefined) updateFields.displayName = dto.displayName.trim();
      if (dto.phone !== undefined) updateFields.phone = dto.phone.trim();
      if (dto.avatarAssetId !== undefined) {
        updateFields.avatarAssetId = dto.avatarAssetId ? dto.avatarAssetId.trim() : undefined;
      }
      if (dto.status !== undefined) updateFields.status = dto.status;

      const saved = await UserModel.findByIdAndUpdate(
        user._id,
        { $set: updateFields },
        { session, returnDocument: 'after' }
      );
      if (!saved) throw new UserNotFoundError();

      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(adminContext.internalUserId),
            activeRole: adminContext.activeRole,
            action: 'admin.user.updated',
            entityType: 'user',
            entityId: saved._id.toString(),
            scope: 'platform_all',
            reason: dto.reason?.trim() || 'Administrative user profile update',
            before: beforeState,
            after: {
              displayName: saved.displayName,
              phone: saved.phone,
              status: saved.status,
            },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      return saved;
    });

    if (dto.status === 'suspended') {
      await SessionService.revokeAllUserSessions(updatedUser._id.toString(), 'ADMIN_SUSPENDED');
    }

    if (
      dto.avatarAssetId !== undefined &&
      previousAvatarAssetId &&
      previousAvatarAssetId !== updatedUser.avatarAssetId
    ) {
      await CloudinaryLifecycleService.enqueueAssetCleanup([
        {
          publicId: previousAvatarAssetId,
          resourceType: 'image',
          deliveryType: 'public',
          entityType: 'user_avatar',
          entityId: updatedUser._id.toString(),
          reason: 'avatar_replaced',
          requestedBy: adminContext.internalUserId,
        },
      ]);
    }

    return AdminUserService.getUserWithRoles(updatedUser._id.toString());
  }

  /**
   * Safe account deactivation/deletion with check for linked business/financial relationships.
   */
  public static async deactivateOrDeleteUser(
    targetUserId: string,
    adminContext: UserAuthorizationContext
  ): Promise<{ message: string; mode: 'deactivated' | 'deleted'; linkedRecordsCount: number }> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new UserNotFoundError('Invalid user ID.');
    }

    const user = await UserModel.findById(targetUserId);
    if (!user) throw new UserNotFoundError();

    // Guard against self deletion of Super Admin
    if (
      user._id.toString() === adminContext.internalUserId ||
      user.clerkUserId === adminContext.clerkUserId
    ) {
      throw new Error('Self-lockout safeguard: Super Admin cannot delete their own account.');
    }

    // Check if target is the last active Super Admin
    const superAdminRole = await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN });
    if (superAdminRole) {
      const isTargetSuperAdmin = await UserRoleAssignmentModel.findOne({
        userId: user._id,
        roleId: superAdminRole._id,
        isActive: true,
      });

      if (isTargetSuperAdmin) {
        const otherSuperAdminsCount = await UserRoleAssignmentModel.countDocuments({
          roleId: superAdminRole._id,
          isActive: true,
          userId: { $ne: user._id },
        });

        if (otherSuperAdminsCount === 0) {
          throw new Error('Safety safeguard: Cannot delete or deactivate the last remaining active Super Admin.');
        }
      }
    }

    // Inspect linked relationships to prevent destroying financial/operational integrity
    const [bookingsCount, tenantsCount, paymentsCount, invoicesCount, propertiesCount] =
      await Promise.all([
        BookingModel.countDocuments({ studentUserId: user._id }).catch(() => 0),
        TenantModel.countDocuments({ userId: user._id, isDeleted: { $ne: true } }).catch(() => 0),
        PaymentEventModel.countDocuments({ performedByUserId: user._id }).catch(() => 0),
        InvoiceModel.countDocuments({ studentUserId: user._id }).catch(() => 0),
        PropertyModel.countDocuments({ ownerId: user._id, isDeleted: { $ne: true } }).catch(() => 0),
      ]);

    const linkedRecordsCount =
      bookingsCount + tenantsCount + paymentsCount + invoicesCount + propertiesCount;

    // Revoke all active sessions immediately
    await SessionService.revokeAllUserSessions(user._id.toString(), 'ACCOUNT_DEACTIVATED');

    if (linkedRecordsCount > 0) {
      // Soft-deactivate to preserve historical, audit, and financial records
      user.status = 'suspended';
      await user.save();
      await UserRoleAssignmentModel.updateMany({ userId: user._id }, { isActive: false });

      await AuditLogModel.create({
        actorId: new Types.ObjectId(adminContext.internalUserId),
        activeRole: adminContext.activeRole,
        action: 'admin.user.deactivated',
        entityType: 'user',
        entityId: user._id.toString(),
        scope: 'platform_all',
        reason: `Deactivated account with ${linkedRecordsCount} linked records`,
        after: { status: 'suspended', mode: 'deactivated', linkedRecordsCount },
        occurredAt: new Date(),
      });

      return {
        message: `Account has ${linkedRecordsCount} linked historical records (bookings, tenants, invoices, or properties). Account status set to suspended and active roles deactivated to preserve financial integrity.`,
        mode: 'deactivated',
        linkedRecordsCount,
      };
    } else {
      const ownerProfile = await OwnerProfileModel.findOne({ userId: user._id }).lean();
      const assetsToCleanup = [];

      if (user.avatarAssetId) {
        assetsToCleanup.push({
          publicId: user.avatarAssetId,
          resourceType: 'image' as const,
          deliveryType: 'public' as const,
          entityType: 'user',
          entityId: user._id.toString(),
          reason: 'user_account_deleted',
          requestedBy: adminContext.internalUserId,
        });
      }

      if (ownerProfile?.documentRefs?.length) {
        for (const docRef of ownerProfile.documentRefs) {
          assetsToCleanup.push({
            publicId: docRef.assetId,
            resourceType: 'image' as const,
            deliveryType: 'authenticated' as const,
            entityType: 'owner_profile',
            entityId: ownerProfile._id.toString(),
            reason: 'owner_account_deleted',
            requestedBy: adminContext.internalUserId,
          });
        }
      }

      // Clean delete if no linked financial/operational dependencies
      await OwnerProfileModel.deleteOne({ userId: user._id });
      await UserRoleAssignmentModel.deleteMany({ userId: user._id });
      await UserModel.deleteOne({ _id: user._id });

      await AuditLogModel.create({
        actorId: new Types.ObjectId(adminContext.internalUserId),
        activeRole: adminContext.activeRole,
        action: 'admin.user.deleted',
        entityType: 'user',
        entityId: user._id.toString(),
        scope: 'platform_all',
        reason: 'Deleted account with zero linked operational/financial records',
        after: { mode: 'deleted', linkedRecordsCount: 0 },
        occurredAt: new Date(),
      });

      if (assetsToCleanup.length > 0) {
        await CloudinaryLifecycleService.enqueueAssetCleanup(assetsToCleanup);
      }

      // Attempt remote Clerk deletion if configured
      if (config.clerkSecretKey && user.clerkUserId && !user.clerkUserId.startsWith('admin_created_')) {
        try {
          const clerk = createClerkClient({ secretKey: config.clerkSecretKey });
          await clerk.users.deleteUser(user.clerkUserId);
        } catch (clerkErr) {
          console.warn('[AdminUserService] Clerk deletion note:', clerkErr);
        }
      }

      return {
        message: 'Account had no linked operational or financial records and was permanently deleted.',
        mode: 'deleted',
        linkedRecordsCount: 0,
      };
    }
  }

  /**
   * Helper to fetch single user with full role assignments.
   */
  public static async getUserWithRoles(userId: string): Promise<AdminUserListItem> {
    const user = await UserModel.findById(userId);
    if (!user) throw new UserNotFoundError();

    const [assignments, ownedPropertiesCount, invitationsCount] = await Promise.all([
      UserRoleAssignmentModel.find({
        userId: user._id,
        isActive: true,
      }).populate<{ roleId: IRole }>('roleId'),
      PropertyModel.countDocuments({ ownerId: user._id, isDeleted: { $ne: true } }).catch(() => 0),
      user.normalizedEmail
        ? DelegationInvitationModel.countDocuments({ normalizedEmail: user.normalizedEmail }).catch(
            () => 0
          )
        : Promise.resolve(0),
    ]);

    const formattedAssignments = assignments
      .filter((a) => a.roleId)
      .map((a) => {
        const role = a.roleId as IRole;
        return {
          id: a._id.toString(),
          roleKey: role.key,
          roleName: role.name,
          scopeType: a.scopeType,
          scopeIds: a.scopeIds || [],
          isActive: a.isActive,
        };
      });

    const assignedPropertiesCount = formattedAssignments.reduce(
      (sum, a) => sum + (a.scopeType === 'assigned_property' ? a.scopeIds.length : 0),
      0
    );

    return {
      ...sanitizeUser(user),
      roleAssignments: formattedAssignments,
      relatedSummary: {
        ownedPropertiesCount,
        assignedPropertiesCount,
        invitationsCount,
      },
    };
  }
}
