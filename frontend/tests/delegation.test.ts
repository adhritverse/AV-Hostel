import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_NAVIGATION,
  PLATFORM_MANAGER_NAVIGATION,
  HOSTEL_OWNER_NAVIGATION,
  PROPERTY_MANAGER_WARDEN_NAVIGATION,
  getNavigationForRole,
} from '../src/components/shell/AdminNavigation';
import { checkPermission, SYSTEM_PERMISSIONS } from '../src/lib/permissions';
import { ROLE_KEYS } from '../src/types/auth';
import { delegationApi } from '../src/lib/delegation-api';

describe('Frontend Role Delegation Navigation, Permissions & API Client', () => {
  it('exposes /workspace/owners strictly to Platform Managers and preserves Super Admin & Warden navs', () => {
    const pmHrefs = PLATFORM_MANAGER_NAVIGATION.flatMap((i) => [
      i.href,
      ...(i.children ? i.children.map((c) => c.href) : []),
    ]);
    assert.ok(pmHrefs.includes('/workspace/owners'));
    assert.strictEqual(pmHrefs.includes('/workspace/staff'), false);

    const ownerHrefs = HOSTEL_OWNER_NAVIGATION.flatMap((i) => [
      i.href,
      ...(i.children ? i.children.map((c) => c.href) : []),
    ]);
    assert.ok(ownerHrefs.includes('/workspace/staff'));
    assert.strictEqual(ownerHrefs.includes('/workspace/owners'), false);

    // Super Admin navigation unchanged
    assert.strictEqual(ADMIN_NAVIGATION.length, 9);

    // Warden navigation excludes both /workspace/owners and /workspace/staff
    const wardenHrefs = PROPERTY_MANAGER_WARDEN_NAVIGATION.flatMap((i) => [
      i.href,
      ...(i.children ? i.children.map((c) => c.href) : []),
    ]);
    assert.strictEqual(wardenHrefs.includes('/workspace/owners'), false);
    assert.strictEqual(wardenHrefs.includes('/workspace/staff'), false);

    assert.strictEqual(
      getNavigationForRole(ROLE_KEYS.PLATFORM_MANAGER),
      PLATFORM_MANAGER_NAVIGATION
    );
    assert.strictEqual(getNavigationForRole(ROLE_KEYS.HOSTEL_OWNER), HOSTEL_OWNER_NAVIGATION);
  });

  it('grants delegation permissions strictly to appropriate roles', () => {
    assert.strictEqual(
      checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE),
      true
    );
    assert.strictEqual(
      checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
      true
    );
    assert.strictEqual(
      checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.OWNER_ONBOARDING_MANAGE),
      false
    );
    assert.strictEqual(
      checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
      false
    );
    assert.strictEqual(
      checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE),
      false
    );
  });

  it('exposes complete delegationApi methods for PM and Owner flows', () => {
    assert.strictEqual(typeof delegationApi.searchOwnerCandidates, 'function');
    assert.strictEqual(typeof delegationApi.listCityOwners, 'function');
    assert.strictEqual(typeof delegationApi.assignHostelOwner, 'function');
    assert.strictEqual(typeof delegationApi.searchWardenCandidates, 'function');
    assert.strictEqual(typeof delegationApi.listOwnerWardens, 'function');
    assert.strictEqual(typeof delegationApi.assignWarden, 'function');
    assert.strictEqual(typeof delegationApi.updateWardenProperties, 'function');
    assert.strictEqual(typeof delegationApi.removeWarden, 'function');
  });
});
