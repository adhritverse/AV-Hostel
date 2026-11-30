import { connectDatabase } from '../src/database';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel } from '../src/database/models/access-control';
import { ROLE_KEYS, SYSTEM_ROLES } from '../src/authorization/types';
import { normalizeEmail } from '../src/shared/email-normalization.utils';

export async function assignSuperAdmin(emailAddress: string, displayName = 'Super Admin'): Promise<void> {
  await connectDatabase();

  // Normalize the target email consistently — same logic used throughout the system
  let targetEmail: string;
  try {
    targetEmail = normalizeEmail(emailAddress);
  } catch {
    targetEmail = emailAddress.trim().toLowerCase();
  }

  // 1. Ensure super_admin role exists in database
  let superAdminRole = await RoleModel.findOne({ key: ROLE_KEYS.SUPER_ADMIN });
  if (!superAdminRole) {
    superAdminRole = await RoleModel.create({
      key: ROLE_KEYS.SUPER_ADMIN,
      name: SYSTEM_ROLES.super_admin.name,
      description: SYSTEM_ROLES.super_admin.description,
      isSystemRole: true,
    });
    console.log(`Created system role: ${ROLE_KEYS.SUPER_ADMIN}`);
  }

  // 2. Find or prepare user record — search by BOTH normalizedEmail AND raw email
  //    to avoid creating a duplicate when the record exists under slightly different casing.
  let user = await UserModel.findOne({
    $or: [{ normalizedEmail: targetEmail }, { email: targetEmail }],
  });
  if (!user) {
    const placeholderClerkId = `pending_clerk_${Date.now()}`;
    user = await UserModel.create({
      clerkUserId: placeholderClerkId,
      email: targetEmail,
      normalizedEmail: targetEmail,
      displayName,
      status: 'active',
      lastSeenAt: new Date(),
    });
    console.log(`Provisioned pre-registered User record for ${targetEmail} (ID: ${user._id})`);
  } else {
    if (user.status === 'suspended') {
      console.warn(`[SAFEGUARD] User account for ${targetEmail} is suspended. Preserving suspended status to prevent accidental reactivation.`);
    } else if (user.status !== 'active') {
      user.status = 'active';
      await user.save();
      console.log(`Reactivated user account for ${targetEmail}`);
    }
    console.log(`Found existing user record for ${targetEmail} (ID: ${user._id})`);
  }

  // 3. Ensure UserRoleAssignment with platform_all scope
  const existingSuperAdminAssignment = await UserRoleAssignmentModel.findOne({
    userId: user._id,
    roleId: superAdminRole._id,
    isActive: true,
  });

  if (!existingSuperAdminAssignment) {
    await UserRoleAssignmentModel.create({
      userId: user._id,
      roleId: superAdminRole._id,
      scopeType: 'platform_all',
      scopeIds: [],
      isActive: true,
    });
    console.log(`Successfully assigned '${ROLE_KEYS.SUPER_ADMIN}' role with 'platform_all' scope to ${targetEmail}`);
  } else {
    if (existingSuperAdminAssignment.scopeType !== 'platform_all') {
      existingSuperAdminAssignment.scopeType = 'platform_all';
      await existingSuperAdminAssignment.save();
      console.log(`Updated existing assignment scope to 'platform_all' for ${targetEmail}`);
    } else {
      console.log(`User ${targetEmail} is already actively assigned as Super Admin with platform_all scope.`);
    }
  }
}

if (require.main === module) {
  const target = process.argv[2] || 'tanayagrawal.av@gmail.com';
  assignSuperAdmin(target)
    .then(() => {
      console.log(`\nSuper Admin assignment verified for: ${target}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Super Admin assignment failed:', err);
      process.exit(1);
    });
}
