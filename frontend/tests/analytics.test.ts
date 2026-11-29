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
    let interceptedHeaders: Record<string, string> = {};

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      interceptedUrl = url.toString();
      interceptedHeaders = (init?.headers as Record<string, string>) || {};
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
      } as unknown as Response;
    }) as typeof globalThis.fetch;

    try {
      const result = await analyticsApi.getOverview(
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
