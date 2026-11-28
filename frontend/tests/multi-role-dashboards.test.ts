import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_KEYS, SUPPORTED_SCOPES } from '../src/types/auth';
import { ADMIN_NAVIGATION, isRouteActive, isGroupActive } from '../src/components/shell/AdminNavigation';

describe('Multi-Role Dashboard & Shared Component Integrity', () => {
  describe('1. Role Keys & Scope Isolation Verification', () => {
    test('all 5 roles must have strict authoritative keys', () => {
      assert.equal(ROLE_KEYS.SUPER_ADMIN, 'super_admin');
      assert.equal(ROLE_KEYS.PLATFORM_MANAGER, 'platform_manager');
      assert.equal(ROLE_KEYS.HOSTEL_OWNER, 'hostel_owner');
      assert.equal(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, 'property_manager_warden');
      assert.equal(ROLE_KEYS.STUDENT_TENANT, 'student_tenant');
    });

    test('scope types correspond to exact security boundaries', () => {
      assert.deepEqual(SUPPORTED_SCOPES, [
        'platform_all',
        'assigned_city',
        'owned_property',
        'assigned_property',
        'own_record',
      ]);
    });
  });

  describe('2. Navigation and Route Mapping', () => {
    test('Admin navigation includes 12 core sections without fabrication', () => {
      assert.equal(ADMIN_NAVIGATION.length, 12);
      const ids = ADMIN_NAVIGATION.map((n) => n.id);
      assert.deepEqual(ids, [
        'overview',
        'users',
        'platform-managers',
        'owner-kyc',
        'properties-group',
        'bookings',
        'support',
        'monetization',
        'metrics',
        'audit',
        'settings',
        'profile',
      ]);
    });

    test('active route matcher correctly identifies active routes and groups', () => {
      assert.equal(isRouteActive('/admin', '/admin'), true);
      assert.equal(isRouteActive('/workspace/users', '/workspace/users'), true);
      assert.equal(isRouteActive('/workspace/users', '/workspace/users/123'), true);
      assert.equal(isRouteActive('/workspace/users', '/workspace/properties'), false);

      const propGroup = ADMIN_NAVIGATION.find((n) => n.id === 'properties-group');
      assert.ok(propGroup);
      assert.equal(isGroupActive(propGroup!, '/workspace/verifications'), true);
      assert.equal(isGroupActive(propGroup!, '/workspace/properties'), true);
      assert.equal(isGroupActive(propGroup!, '/workspace/users'), false);
    });
  });
});
