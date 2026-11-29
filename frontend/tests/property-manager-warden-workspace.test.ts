import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROPERTY_MANAGER_WARDEN_NAVIGATION,
  getNavigationForRole,
  isRouteActive,
} from '../src/components/shell/AdminNavigation';
import { ROLE_KEYS } from '../src/types/auth';
import { checkPermission, SYSTEM_PERMISSIONS } from '../src/lib/permissions';

describe('Property Manager / Warden Workspace & RBAC Verification (Section 8 Blueprint)', () => {
  describe('1. Navigation & Route Access Isolation', () => {
    it('resolves PROPERTY_MANAGER_WARDEN_NAVIGATION for property_manager_warden role', () => {
      const nav = getNavigationForRole(ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
      assert.strictEqual(nav, PROPERTY_MANAGER_WARDEN_NAVIGATION);
    });

    it('ensures unauthorized platform verification queue is completely excluded from Warden navigation', () => {
      const allHrefs = PROPERTY_MANAGER_WARDEN_NAVIGATION.flatMap((item) => [
        item.href,
        ...(item.children ? item.children.map((c) => c.href) : []),
      ]);

      assert.strictEqual(allHrefs.includes('/workspace/verifications'), false);
      assert.strictEqual(allHrefs.includes('/workspace/owner-kyc'), false);
      assert.strictEqual(allHrefs.includes('/workspace/platform-managers'), false);
      assert.strictEqual(allHrefs.includes('/admin'), false);
    });

    it('includes essential operational modules from Section 8 blueprint', () => {
      const allHrefs = PROPERTY_MANAGER_WARDEN_NAVIGATION.flatMap((item) => [
        item.href,
        ...(item.children ? item.children.map((c) => c.href) : []),
      ]);

      assert.ok(allHrefs.includes('/workspace'));
      assert.ok(allHrefs.includes('/workspace/allocations'));
      assert.ok(allHrefs.includes('/workspace/tenants'));
      assert.ok(allHrefs.includes('/workspace/attendance'));
      assert.ok(allHrefs.includes('/workspace/visitors'));
      assert.ok(allHrefs.includes('/workspace/operations'));
      assert.ok(allHrefs.includes('/workspace/operations/services'));
      assert.ok(allHrefs.includes('/workspace/notices'));
      assert.ok(allHrefs.includes('/workspace/move-out'));
      assert.ok(allHrefs.includes('/workspace/agreements'));
      assert.ok(allHrefs.includes('/workspace/finance'));
      assert.ok(allHrefs.includes('/workspace/support'));
      assert.ok(allHrefs.includes('/workspace/profile'));
    });
  });

  describe('2. Permission Matrix Boundaries (Section 8.3 & Section 9)', () => {
    it('grants operational bed allocation and tenant viewing to Property Manager/Warden', () => {
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW),
        true
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE),
        true
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.TENANT_VIEW),
        true
      );
    });

    it('grants roll call attendance, visitor passes, and complaints to Property Manager/Warden', () => {
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.ATTENDANCE_RECORD),
        true
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.ATTENDANCE_VIEW),
        true
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.VISITOR_MANAGE),
        true
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.COMPLAINT_MANAGE),
        true
      );
    });

    it('strictly denies platform verification and administrative governance to Property Manager/Warden', () => {
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.PROPERTY_VERIFY),
        false
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE),
        false
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.PLATFORM_MANAGER_MANAGE),
        false
      );
      assert.strictEqual(
        checkPermission(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE),
        false
      );
    });
  });
});
