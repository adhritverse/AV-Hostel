import { connectDatabase } from '../src/database';
import { UserModel } from '../src/database/models/users/User';
import { RoleModel, UserRoleAssignmentModel, PermissionGrantModel } from '../src/database/models/access-control';
import { ROLE_KEYS } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

export async function grantPlatformManagerPermissions(emailAddress: string): Promise<void> {
  await connectDatabase();

  const targetEmail = emailAddress.trim().toLowerCase();
  const user = await UserModel.findOne({ email: targetEmail });
  if (!user) {
    console.error(`User not found: ${targetEmail}`);
    process.exit(1);
  }

  const pmRole = await RoleModel.findOne({ key: ROLE_KEYS.PLATFORM_MANAGER });
  if (!pmRole) {
    console.error('Platform Manager role not found in database.');
    process.exit(1);
  }

  const assignment = await UserRoleAssignmentModel.findOne({
    userId: user._id,
    roleId: pmRole._id,
    isActive: true,
  });

  if (!assignment) {
    console.error(`No active Platform Manager assignment found for ${targetEmail}`);
    process.exit(1);
  }

  const permissionsToGrant = [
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

  for (const permKey of permissionsToGrant) {
    const res = await PermissionGrantModel.findOneAndUpdate(
      { roleAssignmentId: assignment._id, permissionKey: permKey },
      {
        roleAssignmentId: assignment._id,
        permissionKey: permKey,
        effect: 'allow',
        grantedBy: user._id,
      },
      { upsert: true, new: true }
    );
    console.log(`Granted '${permKey}' to ${targetEmail}`);
  }

  console.log(`\nAll Platform Manager permissions successfully granted to: ${targetEmail}`);
}

if (require.main === module) {
  const target = process.argv[2] || 'connectarox@gmail.com';
  grantPlatformManagerPermissions(target)
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('Permission grant failed:', err);
      process.exit(1);
    });
}
