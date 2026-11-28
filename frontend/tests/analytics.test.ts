import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyticsApi } from '../src/lib/analytics-api';
import { ROLE_KEYS } from '../src/types/auth';

describe('Frontend Analytics & Business Intelligence API Client', () => {
  it('should expose getCatalog, getOverview, and downloadReport methods', () => {
    assert.equal(typeof analyticsApi.getCatalog, 'function');
    assert.equal(typeof analyticsApi.getOverview, 'function');
    assert.equal(typeof analyticsApi.downloadReport, 'function');
  });

  it('getOverview should format query parameters properly', async () => {
    const originalFetch = globalThis.fetch;
    let interceptedUrl = '';
    let interceptedHeaders: any = {};

    globalThis.fetch = async (url: any, init: any) => {
      interceptedUrl = url.toString();
      interceptedHeaders = init?.headers || {};
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            scope: 'platform_all',
            properties: { total: 5, verified: 4 },
          },
        }),
      } as any;
    };

    try {
      const result: any = await analyticsApi.getOverview(
        'mock-token',
        { period: '7d', city: 'Indore' },
        ROLE_KEYS.SUPER_ADMIN
      );

      assert.ok(interceptedUrl.includes('/api/v1/analytics/overview'));
      assert.ok(interceptedUrl.includes('period=7d'));
      assert.ok(interceptedUrl.includes('city=Indore'));
      assert.equal(interceptedHeaders['Authorization'], 'Bearer mock-token');
      assert.equal(interceptedHeaders['X-Active-Role'], ROLE_KEYS.SUPER_ADMIN);
      assert.equal(result.scope, 'platform_all');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
