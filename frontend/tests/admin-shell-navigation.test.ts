import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_NAVIGATION,
  isRouteActive,
  isGroupActive,
} from '../src/components/shell/AdminNavigation';
import { ROLE_KEYS } from '../src/types/auth';

describe('Dedicated Super Admin Shell & Navigation Foundation (Phase 2)', () => {
  describe('1. Information Architecture & Navigation Spec', () => {
    it('defines all authoritative navigation items in exact order including Locations', () => {
      const expectedIds = [
        'overview',
        'access-control-group',
        'properties-group',
        'locations-group',
        'bookings',
        'support',
        'monetization',
        'system-intelligence-group',
        'profile',
      ];

      assert.strictEqual(ADMIN_NAVIGATION.length, 9);
      expectedIds.forEach((id, idx) => {
        assert.strictEqual(ADMIN_NAVIGATION[idx].id, id);
      });
    });

    it('verifies exact route mapping for all sections', () => {
      const routeMap: Record<string, string> = {
        overview: '/admin',
        'access-control-group': '/workspace/users',
        'properties-group': '/workspace/verifications',
        'locations-group': '/workspace/cities',
        bookings: '/workspace/bookings',
        support: '/workspace/support',
        monetization: '/workspace/finance/monetization',
        'system-intelligence-group': '/workspace/metrics',
        profile: '/workspace/profile',
      };

      ADMIN_NAVIGATION.forEach((item) => {
        assert.strictEqual(item.href, routeMap[item.id]);
      });
    });

    it('verifies Locations expandable group sub-items', () => {
      const locGroup = ADMIN_NAVIGATION.find((item) => item.id === 'locations-group');
      assert.ok(locGroup);
      assert.ok(locGroup.children);
      assert.strictEqual(locGroup.children.length, 1);
      assert.strictEqual(locGroup.children[0].id, 'city-management');
      assert.strictEqual(locGroup.children[0].href, '/workspace/cities');
    });

    it('verifies Properties & Verifications expandable group sub-items', () => {
      const propGroup = ADMIN_NAVIGATION.find((item) => item.id === 'properties-group');
      assert.ok(propGroup);
      assert.ok(propGroup.children);
      assert.strictEqual(propGroup.children.length, 3);

      assert.strictEqual(propGroup.children[0].id, 'verification-queue');
      assert.strictEqual(propGroup.children[0].label, 'Verification Queue');
      assert.strictEqual(propGroup.children[0].href, '/workspace/verifications');

      assert.strictEqual(propGroup.children[1].id, 'owner-kyc');
      assert.strictEqual(propGroup.children[1].href, '/workspace/owner-kyc');

      assert.strictEqual(propGroup.children[2].id, 'properties-list');
      assert.strictEqual(propGroup.children[2].label, 'All Properties');
      assert.strictEqual(propGroup.children[2].href, '/workspace/properties');
    });

    it('verifies no fabricated or unsupported routes exist in the admin navigation', () => {
      const validPrefixes = [
        '/admin',
        '/workspace/users',
        '/workspace/platform-managers',
        '/workspace/owner-kyc',
        '/workspace/verifications',
        '/workspace/properties',
        '/workspace/cities',
        '/workspace/bookings',
        '/workspace/support',
        '/workspace/finance/monetization',
        '/workspace/metrics',
        '/workspace/audit',
        '/workspace/settings',
        '/workspace/profile',
      ];

      ADMIN_NAVIGATION.forEach((item) => {
        assert.ok(
          validPrefixes.includes(item.href),
          `Unexpected route ${item.href} found in admin navigation`
        );
        if (item.children) {
          item.children.forEach((c) => {
            assert.ok(
              validPrefixes.includes(c.href),
              `Unexpected sub-route ${c.href} found in admin navigation`
            );
          });
        }
      });
    });
  });

  describe('2. Active Route & Group Expansion Logic', () => {
    it('accurately identifies active single route', () => {
      assert.strictEqual(isRouteActive('/admin', '/admin'), true);
      assert.strictEqual(isRouteActive('/admin', '/workspace'), false);
      assert.strictEqual(isRouteActive('/workspace/users', '/workspace/users'), true);
      assert.strictEqual(isRouteActive('/workspace/users', '/workspace/users?page=2'), false);
      assert.strictEqual(isRouteActive('/workspace/properties', '/workspace/properties/prop-123'), true);
    });

    it('accurately identifies when an expandable group should be active', () => {
      const propGroup = ADMIN_NAVIGATION.find((item) => item.id === 'properties-group')!;
      assert.strictEqual(isGroupActive(propGroup, '/workspace/verifications'), true);
      assert.strictEqual(isGroupActive(propGroup, '/workspace/properties'), true);
      assert.strictEqual(isGroupActive(propGroup, '/workspace/properties/prop-99'), true);
      assert.strictEqual(isGroupActive(propGroup, '/workspace/bookings'), false);
    });
  });

  describe('3. Role Routing & Shell Isolation', () => {
    it('SUPER_ADMIN role key matches authoritative key', () => {
      assert.strictEqual(ROLE_KEYS.SUPER_ADMIN, 'super_admin');
    });

    it('other roles retain their canonical keys without conflict', () => {
      assert.strictEqual(ROLE_KEYS.PLATFORM_MANAGER, 'platform_manager');
      assert.strictEqual(ROLE_KEYS.HOSTEL_OWNER, 'hostel_owner');
      assert.strictEqual(ROLE_KEYS.PROPERTY_MANAGER_WARDEN, 'property_manager_warden');
      assert.strictEqual(ROLE_KEYS.STUDENT_TENANT, 'student_tenant');
    });
  });
});
