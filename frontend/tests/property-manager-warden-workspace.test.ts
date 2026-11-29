import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROPERTY_MANAGER_WARDEN_NAVIGATION,
  SUPER_ADMIN_NAVIGATION,
  HOSTEL_OWNER_NAVIGATION,
  STUDENT_TENANT_NAVIGATION,
  PLATFORM_MANAGER_NAVIGATION,
  getNavigationForRole,
  isRouteActive,
  isGroupActive,
} from '../src/components/shell/AdminNavigation';
import { ROLE_KEYS } from '../src/types/auth';
import { checkPermission, SYSTEM_PERMISSIONS } from '../src/lib/permissions';

describe('Property Manager / Warden Workspace & RBAC Verification (Section 8 Blueprint)', () => {
  describe('1. Navigation & Route Access Isolation', () => {
    it('resolves PROPERTY_MANAGER_WARDEN_NAVIGATION for property_manager_warden role', () => {
      const nav = getNavigationForRole(ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
      assert.strictEqual(nav, PROPERTY_MANAGER_WARDEN_NAVIGATION);
    });

    it('ensures other roles resolve their respective navigation without conflict', () => {
      assert.strictEqual(getNavigationForRole(ROLE_KEYS.SUPER_ADMIN), SUPER_ADMIN_NAVIGATION);
      assert.strictEqual(getNavigationForRole(ROLE_KEYS.HOSTEL_OWNER), HOSTEL_OWNER_NAVIGATION);
      assert.strictEqual(getNavigationForRole(ROLE_KEYS.STUDENT_TENANT), STUDENT_TENANT_NAVIGATION);
      assert.strictEqual(getNavigationForRole(ROLE_KEYS.PLATFORM_MANAGER), PLATFORM_MANAGER_NAVIGATION);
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
      assert.strictEqual(allHrefs.includes('/workspace/cities'), false);
      assert.strictEqual(allHrefs.includes('/workspace/finance/monetization'), false);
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

    it('verifies route active matching for property manager routes', () => {
      assert.strictEqual(isRouteActive('/workspace/allocations', '/workspace/allocations'), true);
      assert.strictEqual(isRouteActive('/workspace/tenants', '/workspace/tenants'), true);
      assert.strictEqual(isRouteActive('/workspace/tenants', '/workspace/tenants/t-123'), true);
      assert.strictEqual(isRouteActive('/workspace/allocations', '/workspace/tenants'), false);
      assert.strictEqual(isRouteActive('/workspace/operations/services', '/workspace/operations/services'), true);
    });

    it('verifies expandable group active state', () => {
      const residentsGroup = PROPERTY_MANAGER_WARDEN_NAVIGATION.find(
        (i) => i.id === 'residents-group'
      );
      assert.ok(residentsGroup);
      assert.strictEqual(isGroupActive(residentsGroup, '/workspace/tenants'), true);
      assert.strictEqual(isGroupActive(residentsGroup, '/workspace/allocations'), true);
      assert.strictEqual(isGroupActive(residentsGroup, '/workspace/attendance'), true);
      assert.strictEqual(isGroupActive(residentsGroup, '/workspace/visitors'), true);
      assert.strictEqual(isGroupActive(residentsGroup, '/workspace/finance'), false);

      const opsGroup = PROPERTY_MANAGER_WARDEN_NAVIGATION.find(
        (i) => i.id === 'operations-group'
      );
      assert.ok(opsGroup);
      assert.strictEqual(isGroupActive(opsGroup, '/workspace/operations'), true);
      assert.strictEqual(isGroupActive(opsGroup, '/workspace/operations/services'), true);
      assert.strictEqual(isGroupActive(opsGroup, '/workspace/notices'), true);
      assert.strictEqual(isGroupActive(opsGroup, '/workspace/move-out'), true);
      assert.strictEqual(isGroupActive(opsGroup, '/workspace/allocations'), false);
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

  describe('3. Reusable Property Manager Design System Export Verification', () => {
    it('verifies all expected property manager components are exported cleanly', async () => {
      const pmComponents = await import('../src/components/property-manager');
      assert.ok(pmComponents.PropertyManagerPageHeader);
      assert.ok(pmComponents.PropertyManagerMetricCard);
      assert.ok(pmComponents.PropertyManagerSection);
      assert.ok(pmComponents.PropertyManagerFilterBar);
      assert.ok(pmComponents.PropertyManagerStatusBadge);
      assert.ok(pmComponents.PropertyManagerPropertySelector);
      assert.ok(pmComponents.PropertyManagerEmptyState);
      assert.ok(pmComponents.PropertyManagerLoadingState);
      assert.ok(pmComponents.PropertyManagerActionBar);
    });
  });
});
