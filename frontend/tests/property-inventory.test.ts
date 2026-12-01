import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canRoleEditPropertySetup,
  canRoleManagePropertyInventory,
  canRoleViewPropertyInventory,
  fetchPropertyAndBuildings,
  formatInventoryLoadError,
} from '../src/lib/inventory-loader';
import { ApiError } from '../src/lib/api-client';
import { ROLE_KEYS } from '../src/types/auth';

describe('Frontend Property Inventory Loading, Role Access & Error States', () => {
  const samplePropertyId = '609b1f77bcf86cd799439033';

  describe('1. Role Authorization Matrix for Inventory & Property Setup', () => {
    it('allows Super Admin, Platform Manager, Hostel Owner, and Warden to view property inventory', () => {
      assert.strictEqual(canRoleViewPropertyInventory(ROLE_KEYS.SUPER_ADMIN), true);
      assert.strictEqual(canRoleViewPropertyInventory(ROLE_KEYS.PLATFORM_MANAGER), true);
      assert.strictEqual(canRoleViewPropertyInventory(ROLE_KEYS.HOSTEL_OWNER), true);
      assert.strictEqual(canRoleViewPropertyInventory(ROLE_KEYS.PROPERTY_MANAGER_WARDEN), true);
      assert.strictEqual(canRoleViewPropertyInventory(ROLE_KEYS.STUDENT_TENANT), false);
      assert.strictEqual(canRoleViewPropertyInventory(null), false);
    });

    it('restricts inventory mutations to Hostel Owner and Property Setup editing to Owner & Super Admin', () => {
      assert.strictEqual(canRoleManagePropertyInventory(ROLE_KEYS.HOSTEL_OWNER), true);
      assert.strictEqual(canRoleManagePropertyInventory(ROLE_KEYS.SUPER_ADMIN), false);
      assert.strictEqual(canRoleEditPropertySetup(ROLE_KEYS.HOSTEL_OWNER), true);
      assert.strictEqual(canRoleEditPropertySetup(ROLE_KEYS.SUPER_ADMIN), true);
      assert.strictEqual(canRoleEditPropertySetup(ROLE_KEYS.PLATFORM_MANAGER), false);
    });
  });

  describe('2. Property & Inventory Fetch Integration & Header Propagation', () => {
    it('sends X-Active-Role=super_admin and resolves property + populated buildings', async () => {
      const originalFetch = globalThis.fetch;
      const calls: Array<{ url: string; activeRole: string | null }> = [];

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const headers = new Headers(init?.headers);
        calls.push({ url, activeRole: headers.get('X-Active-Role') });

        if (url.endsWith(`/api/v1/properties/${samplePropertyId}`)) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: samplePropertyId,
                name: 'Greenview Living',
                city: 'Bengaluru',
                locality: 'BTM Layout',
                status: 'active',
                verificationStatus: 'verified',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (url.endsWith(`/api/v1/properties/${samplePropertyId}/buildings`)) {
          return new Response(
            JSON.stringify({
              success: true,
              data: [{ id: 'b1', propertyId: samplePropertyId, name: 'Block A' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        return new Response(JSON.stringify({ success: false }), { status: 404 });
      }) as typeof fetch;

      try {
        const result = await fetchPropertyAndBuildings({
          token: 'test_token',
          propertyId: samplePropertyId,
          activeRole: ROLE_KEYS.SUPER_ADMIN,
        });

        assert.strictEqual(result.property.id, samplePropertyId);
        assert.strictEqual(result.property.name, 'Greenview Living');
        assert.strictEqual(result.buildings.length, 1);
        assert.strictEqual(result.buildings[0].name, 'Block A');
        assert.strictEqual(calls.length, 2);
        assert.ok(calls.every((c) => c.activeRole === ROLE_KEYS.SUPER_ADMIN));
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('resolves empty buildings array cleanly without treating empty inventory as an error', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.endsWith(`/api/v1/properties/${samplePropertyId}`)) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { id: samplePropertyId, name: 'Empty Hostel', city: 'Pune' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ success: true, data: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      try {
        const result = await fetchPropertyAndBuildings({
          token: 'test_token',
          propertyId: samplePropertyId,
          activeRole: ROLE_KEYS.SUPER_ADMIN,
        });
        assert.strictEqual(result.property.name, 'Empty Hostel');
        assert.deepStrictEqual(result.buildings, []);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('3. Error Handling Across HTTP 400, 401, 403, 404, 500 & Network Failures', () => {
    it('maps HTTP and network errors cleanly for display with Retry recovery', async () => {
      assert.ok(formatInventoryLoadError(new ApiError('Bad ID', 'VALIDATION_ERROR', 400)).includes('Bad ID'));
      assert.ok(formatInventoryLoadError(new ApiError('Unauthorized', 'UNAUTHORIZED', 401)).includes('401'));
      assert.ok(formatInventoryLoadError(new ApiError('Forbidden', 'FORBIDDEN', 403)).includes('Forbidden'));
      assert.ok(formatInventoryLoadError(new ApiError('Not Found', 'NOT_FOUND', 404)).includes('Not Found'));
      assert.ok(formatInventoryLoadError(new ApiError('Server Error', 'INTERNAL', 500)).includes('server error'));
      assert.ok(formatInventoryLoadError(new ApiError('Failed to connect', 'NETWORK_ERROR', 0)).includes('Failed to connect'));

      const originalFetch = globalThis.fetch;
      let attempt = 0;
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        attempt++;
        if (attempt <= 2) {
          return new Response(
            JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'Temporary failure' } }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
          );
        }
        const url = typeof input === 'string' ? input : input.toString();
        if (url.endsWith(`/api/v1/properties/${samplePropertyId}`)) {
          return new Response(
            JSON.stringify({ success: true, data: { id: samplePropertyId, name: 'Recovered Hostel' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ success: true, data: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      try {
        await assert.rejects(() =>
          fetchPropertyAndBuildings({
            token: 'test_token',
            propertyId: samplePropertyId,
            activeRole: ROLE_KEYS.SUPER_ADMIN,
          })
        );
        const recovered = await fetchPropertyAndBuildings({
          token: 'test_token',
          propertyId: samplePropertyId,
          activeRole: ROLE_KEYS.SUPER_ADMIN,
        });
        assert.strictEqual(recovered.property.name, 'Recovered Hostel');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
