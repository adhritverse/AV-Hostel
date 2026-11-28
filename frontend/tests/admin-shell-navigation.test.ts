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
    it('defines all 12 authoritative navigation items in exact order', () => {
      const expectedIds = [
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
      ];

      assert.strictEqual(ADMIN_NAVIGATION.length, 12);
      expectedIds.forEach((id, idx) => {
        assert.strictEqual(ADMIN_NAVIGATION[idx].id, id);
      });
    });

    it('verifies exact route mapping for all 12 sections', () => {
      const routeMap: Record<string, string> = {
        overview: '/admin',
        users: '/workspace/users',
        'platform-managers': '/workspace/platform-managers',
        'owner-kyc': '/workspace/owner-kyc',
        'properties-group': '/workspace/verifications',
        bookings: '/workspace/bookings',
        support: '/workspace/support',
        monetization: '/workspace/finance/monetization',
        metrics: '/workspace/metrics',
        audit: '/workspace/audit',
        settings: '/workspace/settings',
        profile: '/workspace/profile',
      };

      ADMIN_NAVIGATION.forEach((item) => {
        assert.strictEqual(item.href, routeMap[item.id]);
      });
    });

    it('verifies Properties & Verifications expandable group sub-items', () => {
      const propGroup = ADMIN_NAVIGATION.find((item) => item.id === 'properties-group');
      assert.ok(propGroup);
      assert.ok(propGroup.children);
      assert.strictEqual(propGroup.children.length, 2);

      assert.strictEqual(propGroup.children[0].id, 'verification-queue');
      assert.strictEqual(propGroup.children[0].label, 'Verification Queue');
      assert.strictEqual(propGroup.children[0].href, '/workspace/verifications');

      assert.strictEqual(propGroup.children[1].id, 'properties-list');
      assert.strictEqual(propGroup.children[1].label, 'Properties');
      assert.strictEqual(propGroup.children[1].href, '/workspace/properties');
    });

    it('verifies no fabricated or unsupported routes exist in the admin navigation', () => {
      const validPrefixes = [
        '/admin',
        '/workspace/users',
        '/workspace/platform-managers',
        '/workspace/owner-kyc',
        '/workspace/verifications',
        '/workspace/properties',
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
