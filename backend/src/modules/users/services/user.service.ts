import { UserModel, IUser } from '../models/User';
import { normalizeEmail } from '../../../shared/email-normalization.utils';
import {
  RoleModel,
  UserRoleAssignmentModel,
  DelegationInvitationModel,
  IRole,
} from '../../access-control/models';
import {
  ROLE_KEYS,
  SYSTEM_ROLES,
  RoleKey,
} from '../../../authorization/types';
import {
  RoleNotAssignedError,
  UserAccountInactiveError,
  UserNotProvisionedError,
} from '../../access-control/services/access-control.service';
import { UpdateProfileDto } from '../validation/me.validation';
import { SanitizedUser, WorkspaceSummary } from '../types';
import { TenantService } from '../../tenants/services/tenant.service';
import { DelegationService } from '../../delegation/services/delegation.service';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';

export class IdentityConflictError extends Error {
  public readonly code = 'IDENTITY_CONFLICT';
  public readonly statusCode = 409;

  constructor(message = 'An account with this email address already exists and is associated with a different identity.') {
    super(message);
    this.name = 'IdentityConflictError';
  }
}

export { SanitizedUser, WorkspaceSummary };


export function sanitizeUser(user: IUser): SanitizedUser {
  return {
    id: user._id.toString(),
    clerkUserId: user.clerkUserId,
    email: user.email,
    normalizedEmail: user.normalizedEmail || user.email.toLowerCase().trim(),
    phone: user.phone || undefined,
    displayName: user.displayName,
    avatarAssetId: user.avatarAssetId || undefined,
    status: user.status,
    twoFactorEnabled: user.twoFactorEnabled || false,
    lastSeenAt: user.lastSeenAt || undefined,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export class UserService {
  /**
   * On first authenticated request, create or reconcile internal users record by clerkUserId (SRS §10.1).
   */
  public static async reconcileOrCreateUser(
    clerkUserId: string,
    claims?: Record<string, unknown>
  ): Promise<IUser> {
    let user = await UserModel.findOne({ clerkUserId });

    if (!user) {
      const email =
        (claims?.email as string) ||
        (claims?.sub as string) ||
        `${clerkUserId}@placeholder.local`;
      let normalizedEmail = email.toLowerCase().trim();
      try {
        normalizedEmail = normalizeEmail(email);
      } catch {
        normalizedEmail = email.toLowerCase().trim();
      }

      // Check if user record already exists by email (e.g. pre-assigned Super Admin or invited staff)
      // SECURITY GUARD (Part 1.2 Review):
      // 1. Email reconciliation requires verified email status from Clerk claims (`email_verified` === true)
      //    to prevent unverified or attacker-controlled email claims from claiming privileged accounts.
      // 2. Pre-provisioned user must be in a 'pending_clerk_' placeholder state. If existingByEmail already has
      //    a non-placeholder clerkUserId, an identity conflict exists; reject takeover.
      // 3. User status is strictly preserved (suspended accounts remain suspended).
      const isEmailVerified = claims?.email_verified === true;
      const existingByEmail = await UserModel.findOne({
        $or: [{ normalizedEmail }, { email: normalizedEmail }],
      });

      if (existingByEmail) {
        const isPlaceholder = existingByEmail.clerkUserId.startsWith('pending_clerk_');

        if (!isEmailVerified) {
          console.warn(
            `[SECURITY] Rejected email-based account linking for ${normalizedEmail} with clerkUserId ${clerkUserId}: Email is not verified by identity provider.`
          );
          throw new IdentityConflictError(
            `Email "${normalizedEmail}" is already registered, but the email claim from your identity provider has not been verified.`
          );
        } else if (!isPlaceholder && existingByEmail.clerkUserId !== clerkUserId) {
          console.error(
            `[SECURITY] Identity conflict detected for ${normalizedEmail}: Existing clerkUserId (${existingByEmail.clerkUserId}) cannot be overwritten by ${clerkUserId}.`
          );
          throw new IdentityConflictError(
            `Email "${normalizedEmail}" is already associated with an existing account. Please sign in using your original method.`
          );
        } else {
          existingByEmail.clerkUserId = clerkUserId;
          existingByEmail.normalizedEmail = normalizedEmail;
          existingByEmail.lastSeenAt = new Date();
          if (claims?.name || claims?.given_name) {
            existingByEmail.displayName =
              (claims.name as string) || (claims.given_name as string) || existingByEmail.displayName;
          }
          await existingByEmail.save();
          await this.reconcileVerifiedPostAuth(existingByEmail, claims);
          return existingByEmail;
        }
      }

      const displayName =
        (claims?.name as string) ||
        (claims?.given_name as string) ||
        email.split('@')[0] ||
        'User';

      try {
        user = await UserModel.create({
          clerkUserId,
          email: normalizedEmail,
          normalizedEmail,
          displayName,
          status: 'active',
          lastSeenAt: new Date(),
        });
      } catch (err: any) {
        if (err.code === 11000 || err.name === 'MongoServerError') {
          // Concurrent registration or race condition: re-fetch
          const concurrentUser = await UserModel.findOne({
            $or: [{ clerkUserId }, { normalizedEmail }],
          });
          if (concurrentUser && concurrentUser.clerkUserId === clerkUserId) {
            await this.reconcileVerifiedPostAuth(concurrentUser, claims);
            return concurrentUser;
          }
          throw new IdentityConflictError(
            `An account with email "${normalizedEmail}" is already registered.`
          );
        }
        throw err;
      }


      // Assign default student_tenant role if role assignments are empty
      let studentRole = await RoleModel.findOne({ key: ROLE_KEYS.STUDENT_TENANT });
      if (!studentRole) {
        studentRole = await RoleModel.create({
          key: ROLE_KEYS.STUDENT_TENANT,
          name: SYSTEM_ROLES.student_tenant.name,
          description: SYSTEM_ROLES.student_tenant.description,
          isSystemRole: true,
        });
      }

      await UserRoleAssignmentModel.create({
        userId: user._id,
        roleId: studentRole._id,
        scopeType: 'own_record',
        scopeIds: [],
        isActive: true,
      });
    } else {
      user.lastSeenAt = new Date();
      await user.save();
    }

    await this.reconcileVerifiedPostAuth(user, claims);

    return user;
  }

  /**
   * Run post-authentication reconciliation for verified identities:
   * 1. Accept any pending/failed delegation invitation (Hostel Owner / Warden).
   * 2. Link any pending tenant records matching the verified email.
   */
  private static async reconcileVerifiedPostAuth(
    user: IUser,
    claims?: Record<string, unknown>
  ): Promise<void> {
    if (claims?.email_verified !== true) {
      return;
    }

    try {
      await DelegationService.acceptPendingInvitationForVerifiedUser(user);
    } catch (delegationErr) {
      console.warn('[DELEGATION_RECONCILE] Non-fatal error reconciling invitation:', delegationErr);
    }

    try {
      await TenantService.reconcileUserTenancies(user);
    } catch (reconcileErr) {
      console.error('[TENANT_RECONCILE] Non-fatal error reconciling user tenancies:', reconcileErr);
    }
  }

  /**
   * Get current user profile and role context (SRS §6.1, §7.2 /api/v1/me).
   */
  public static async getUserProfile(
    clerkUserId: string,
    requestedRoleKey?: string
  ) {
    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new UserNotProvisionedError();
    }

    if (user.status !== 'active') {
      throw new UserAccountInactiveError(user.status);
    }

    // Fetch active role assignments
    const assignments = await UserRoleAssignmentModel.find({
      userId: user._id,
      isActive: true,
    }).populate<{ roleId: IRole }>('roleId');

    const availableRoles = assignments.map((assignment) => {
      const role = assignment.roleId as IRole;
      return {
        assignmentId: assignment._id.toString(),
        roleKey: role.key,
        roleName: role.name,
        scopeType: assignment.scopeType,
        scopeIds: assignment.scopeIds || [],
        isActive: assignment.isActive,
      };
    });

    // Resolve active workspace
    let activeWorkspace: (typeof availableRoles)[0] | null = null;
    let needsActiveRoleSelection = false;

    if (requestedRoleKey) {
      const matched = availableRoles.find((r) => r.roleKey === requestedRoleKey);
      if (!matched) {
        throw new RoleNotAssignedError(requestedRoleKey);
      }
      activeWorkspace = matched;
    } else {
      if (availableRoles.length === 1) {
        activeWorkspace = availableRoles[0];
      } else if (availableRoles.length > 1) {
        // Multi-role user without X-Active-Role header: profile is returned,
        // but active workspace remains unselected (SRS §2.1)
        needsActiveRoleSelection = true;
      }
    }

    // Fetch latest Hostel Owner invitation state for onboarding visibility (fail-safe if mocked)
    let ownerInvitationState: {
      status: string;
      city?: string;
      businessName?: string;
      expiresAt?: Date;
      acceptedAt?: Date;
      revokedAt?: Date;
      lastError?: string;
    } | null = null;
    if (user.normalizedEmail && typeof DelegationInvitationModel?.findOne === 'function') {
      try {
        const latestOwnerInv = await DelegationInvitationModel.findOne({
          normalizedEmail: user.normalizedEmail,
          intendedRoleKey: 'hostel_owner',
        })
          .sort({ createdAt: -1 })
          .select('status city businessName expiresAt acceptedAt revokedAt lastError')
          .lean();
        if (latestOwnerInv) {
          ownerInvitationState = {
            status: latestOwnerInv.status,
            city: latestOwnerInv.city,
            businessName: latestOwnerInv.businessName,
            expiresAt: latestOwnerInv.expiresAt,
            acceptedAt: latestOwnerInv.acceptedAt,
            revokedAt: latestOwnerInv.revokedAt,
            lastError: latestOwnerInv.lastError,
          };
        }
      } catch {
        // Non-fatal in mocked unit test environments
      }
    }

    return {
      user: sanitizeUser(user),
      activeWorkspace,
      availableRoles,
      needsActiveRoleSelection,
      ownerInvitationState,
    };
  }

  /**
   * Explicitly retry/reconcile pending or failed delegation invitation for the authenticated verified user.
   */
  public static async retryPendingInvitation(
    clerkUserId: string,
    claims?: Record<string, unknown>
  ): Promise<{
    accepted: boolean;
    profile: Awaited<ReturnType<typeof UserService.getUserProfile>>;
  }> {
    if (claims?.email_verified !== true) {
      throw new IdentityConflictError(
        'Your email address must be verified before activating an invitation.'
      );
    }

    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new UserNotProvisionedError();
    }
    if (user.status !== 'active') {
      throw new UserAccountInactiveError(user.status);
    }

    const accepted = await DelegationService.acceptPendingInvitationForVerifiedUser(user);
    const profile = await this.getUserProfile(clerkUserId);
    return { accepted, profile };
  }

  /**
   * Update permitted application profile fields (SRS §6.1, §7.2 PATCH /api/v1/me).
   * Prevents mass assignment by allow-listing strictly displayName, phone, avatarAssetId.
   */
  public static async updateUserProfile(
    clerkUserId: string,
    updateData: UpdateProfileDto
  ): Promise<SanitizedUser> {
    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new UserNotProvisionedError();
    }

    if (user.status !== 'active') {
      throw new UserAccountInactiveError(user.status);
    }

    const previousAvatarAssetId = user.avatarAssetId;

    if (updateData.displayName !== undefined) {
      user.displayName = updateData.displayName.trim();
    }

    if (updateData.phone !== undefined) {
      user.phone = updateData.phone ? updateData.phone.trim() : undefined;
    }

    if (updateData.avatarAssetId !== undefined) {
      user.avatarAssetId = updateData.avatarAssetId ? updateData.avatarAssetId.trim() : undefined;
    }

    await user.save();

    if (
      updateData.avatarAssetId !== undefined &&
      previousAvatarAssetId &&
      previousAvatarAssetId !== user.avatarAssetId
    ) {
      await CloudinaryLifecycleService.enqueueAssetCleanup([
        {
          publicId: previousAvatarAssetId,
          resourceType: 'image',
          deliveryType: 'public',
          entityType: 'user_avatar',
          entityId: user._id.toString(),
          reason: 'avatar_replaced',
          requestedBy: user._id.toString(),
        },
      ]);
    }

    return sanitizeUser(user);
  }

  /**
   * Get available workspaces and role assignments for the current user (SRS §4.1, §6.1, §7.2 GET /api/v1/me/workspaces).
   */
  public static async getUserWorkspaces(
    clerkUserId: string,
    requestedRoleKey?: string
  ) {
    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new UserNotProvisionedError();
    }

    if (user.status !== 'active') {
      throw new UserAccountInactiveError(user.status);
    }

    const assignments = await UserRoleAssignmentModel.find({
      userId: user._id,
      isActive: true,
    }).populate<{ roleId: IRole }>('roleId');

    // Determine current active role
    let activeRoleKey: RoleKey | null = null;
    if (requestedRoleKey) {
      const match = assignments.find((a) => (a.roleId as IRole).key === requestedRoleKey);
      if (match) {
        activeRoleKey = (match.roleId as IRole).key;
      }
    } else if (assignments.length === 1) {
      activeRoleKey = (assignments[0].roleId as IRole).key;
    }

    const workspaces: WorkspaceSummary[] = assignments.map((assignment) => {
      const role = assignment.roleId as IRole;
      const roleMeta = SYSTEM_ROLES[role.key];
      const isCurrentActive = activeRoleKey ? role.key === activeRoleKey : false;

      return {
        assignmentId: assignment._id.toString(),
        roleKey: role.key,
        roleName: role.name,
        description: role.description || roleMeta?.description || '',
        scopeType: assignment.scopeType,
        scopeIds: assignment.scopeIds || [],
        isActive: assignment.isActive,
        isCurrentActive,
        workspaceContext: {
          scopeType: assignment.scopeType,
          scopeEntitiesCount: assignment.scopeIds?.length || 0,
          allowedScopes: roleMeta?.allowedScopes || [assignment.scopeType],
        },
      };
    });

    return {
      activeRole: activeRoleKey,
      totalWorkspaces: workspaces.length,
      workspaces,
    };
  }

  /**
   * Validate and set active workspace context (SRS §7.2 POST /api/v1/me/active-workspace).
   */
  public static async setActiveWorkspace(
    clerkUserId: string,
    targetRoleKey: RoleKey
  ) {
    const user = await UserModel.findOne({ clerkUserId });
    if (!user) {
      throw new UserNotProvisionedError();
    }

    if (user.status !== 'active') {
      throw new UserAccountInactiveError(user.status);
    }

    const assignments = await UserRoleAssignmentModel.find({
      userId: user._id,
      isActive: true,
    }).populate<{ roleId: IRole }>('roleId');

    const matchedAssignment = assignments.find(
      (a) => (a.roleId as IRole).key === targetRoleKey
    );

    if (!matchedAssignment) {
      throw new RoleNotAssignedError(targetRoleKey);
    }

    const role = matchedAssignment.roleId as IRole;

    return {
      message: 'Active workspace context validated successfully.',
      activeWorkspace: {
        assignmentId: matchedAssignment._id.toString(),
        roleKey: role.key,
        roleName: role.name,
        scopeType: matchedAssignment.scopeType,
        scopeIds: matchedAssignment.scopeIds || [],
      },
      headerRequirement: {
        header: 'X-Active-Role',
        value: role.key,
        instruction: 'Include header "X-Active-Role: ' + role.key + '" in subsequent requests to operate within this active workspace context.',
      },
    };
  }
}
