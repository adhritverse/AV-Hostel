import { RoleModel } from '../../models/access-control/Role';
import { PermissionModel } from '../../models/access-control/Permission';
import { PermissionGrantModel } from '../../models/access-control/PermissionGrant';
import { ROLE_KEYS, SYSTEM_ROLES } from '../../../authorization/types';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';

export async function seedRolesAndPermissions(): Promise<{ rolesSeeded: number; permissionsSeeded: number }> {
  let rolesSeeded = 0;
  let permissionsSeeded = 0;

  // 1. Ensure System Roles exist
  for (const roleKey of Object.values(ROLE_KEYS)) {
    const meta = SYSTEM_ROLES[roleKey];
    const existing = await RoleModel.findOne({ key: roleKey });
    if (!existing) {
      await RoleModel.create({
        key: roleKey,
        name: meta.name,
        description: meta.description,
        isSystemRole: true,
      });
      rolesSeeded++;
    }
  }

  // 2. Ensure Permissions exist
  for (const permKey of Object.values(SYSTEM_PERMISSIONS)) {
    const existing = await PermissionModel.findOne({ key: permKey });
    if (!existing) {
      const parts = permKey.split(':');
      const mod = parts[0] || 'general';
      const act = parts[1] || 'access';
      await PermissionModel.create({
        key: permKey,
        module: mod,
        resource: mod,
        action: act,
        description: `Permission grant for ${permKey}`,
        allowedScopes: ['platform_all', 'assigned_city', 'owned_property', 'assigned_property', 'own_record'],
      });
      permissionsSeeded++;
    }
  }

  return { rolesSeeded, permissionsSeeded };
}
