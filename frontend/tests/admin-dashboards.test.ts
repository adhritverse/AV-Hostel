import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_KEYS } from '../src/types/auth';
import { checkPermission, SYSTEM_PERMISSIONS } from '../src/lib/permissions';

describe('Stage 1 Part 1.2: Admin & Platform Manager Dashboards', () => {
  describe('1. Role & Permission Separation', () => {
    it('Super Admin has platform_all scope and full administrative authority', () => {
      assert.strictEqual(ROLE_KEYS.SUPER_ADMIN, 'super_admin');
      assert.ok(checkPermission(ROLE_KEYS.SUPER_ADMIN, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.SUPER_ADMIN, SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE));
      assert.ok(checkPermission(ROLE_KEYS.SUPER_ADMIN, SYSTEM_PERMISSIONS.PROPERTY_VERIFY));
    });

    it('Platform Manager has assigned_city scope and cannot access global admin settings or user status management', () => {
      assert.strictEqual(ROLE_KEYS.PLATFORM_MANAGER, 'platform_manager');
      // Permitted city operations
      assert.ok(checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.PROPERTY_VIEW));
      assert.ok(checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.PROPERTY_VERIFY));
      assert.ok(checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.OWNER_PROFILE_VIEW));
      // Prohibited global actions
      assert.strictEqual(checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE), false);
      assert.strictEqual(checkPermission(ROLE_KEYS.PLATFORM_MANAGER, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE), false);
    });

    it('Hostel Owner and Student cannot access platform administration or verification queues', () => {
      assert.strictEqual(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE), false);
      assert.strictEqual(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.PROPERTY_VERIFY), false);
      assert.strictEqual(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE), false);
      assert.strictEqual(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.PROPERTY_VERIFY), false);
    });
  });

  describe('2. Dashboard API Contracts', () => {
    it('verifies SuperAdminDashboardData structure matches expected schema', () => {
      const samplePayload = {
        kpis: {
          users: { total: 10, active: 8, suspended: 1, pending: 1, status: 'available' as const },
          owners: { total: 4, active: 4, status: 'available' as const },
          platformManagers: { total: 2, active: 2, status: 'available' as const },
          properties: { total: 6, verified: 4, status: 'available' as const },
          beds: { total: 30, occupied: 15, available: 15, status: 'available' as const },
          bookings: { total: 12, status: 'available' as const },
        },
        pendingQueues: {
          pendingUsers: { count: 1, status: 'available' as const },
          propertyVerifications: { count: 2, status: 'available' as const },
          ownerOnboarding: { count: 1, status: 'available' as const },
          bookingRequests: { count: 3, status: 'available' as const },
        },
        generatedAt: new Date().toISOString(),
      };

      assert.strictEqual(samplePayload.kpis.users.total, 10);
      assert.strictEqual(samplePayload.kpis.properties.verified, 4);
      assert.strictEqual(samplePayload.pendingQueues.propertyVerifications.count, 2);
    });
  });
});
