import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateStaticPreflight, runStagingPreflight } from '../scripts/preflight-staging';

const validStagingEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'staging',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.mongodb.net/av-hostel-staging',
  CLERK_SECRET_KEY: 'sk_test_staging_secret_123',
  CLERK_PUBLISHABLE_KEY: 'pk_test_staging_pub_123',
  CLOUDINARY_CLOUD_NAME: 'demo-staging',
  CLOUDINARY_API_KEY: '12345',
  CLOUDINARY_API_SECRET: 'cloud_secret_123',
  FRONTEND_URL: 'https://staging.av-hostel.example.com',
};

const validAllowedOrigins = ['https://staging.av-hostel.example.com'];

describe('Staging Preflight Security & Fail-Fast Safety', () => {
  it('1. NODE_ENV=production fails fast with zero connect() or disconnect() calls', async () => {
    let connectCalls = 0;
    let disconnectCalls = 0;

    const report = await runStagingPreflight({
      env: { ...validStagingEnv, NODE_ENV: 'production' },
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
      disconnect: async () => {
        disconnectCalls++;
      },
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(connectCalls, 0);
    assert.strictEqual(disconnectCalls, 0);
    assert.strictEqual(report.checks.find((c) => c.name === 'node_env_safety')?.status, 'fail');
  });

  it('2. production-like database name in MONGODB_URI fails fast with zero connect() calls', async () => {
    let connectCalls = 0;
    let disconnectCalls = 0;

    const report = await runStagingPreflight({
      env: {
        ...validStagingEnv,
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.mongodb.net/av-hostel-production',
      },
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
      disconnect: async () => {
        disconnectCalls++;
      },
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(connectCalls, 0);
    assert.strictEqual(disconnectCalls, 0);
    assert.strictEqual(report.checks.find((c) => c.name === 'mongodb_uri_isolation')?.status, 'fail');
  });

  it('3. missing Clerk keys fail fast with zero connect() calls', async () => {
    let connectCalls = 0;

    const report = await runStagingPreflight({
      env: { ...validStagingEnv, CLERK_SECRET_KEY: '', CLERK_PUBLISHABLE_KEY: '' },
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(connectCalls, 0);
    assert.strictEqual(report.checks.find((c) => c.name === 'clerk_separation')?.status, 'fail');
  });

  it('4. live Clerk keys (sk_live_ / pk_live_) fail fast with zero connect() calls', async () => {
    let connectCalls = 0;

    const secretReport = await runStagingPreflight({
      env: { ...validStagingEnv, CLERK_SECRET_KEY: 'sk_live_secret_value_should_not_appear' },
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
    });
    assert.strictEqual(secretReport.ok, false);
    assert.strictEqual(connectCalls, 0);
    assert.ok(!JSON.stringify(secretReport).includes('sk_live_secret_value_should_not_appear'));

    const pubReport = await runStagingPreflight({
      env: { ...validStagingEnv, CLERK_PUBLISHABLE_KEY: 'pk_live_pub_value_should_not_appear' },
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
    });
    assert.strictEqual(pubReport.ok, false);
    assert.strictEqual(connectCalls, 0);
    assert.ok(!JSON.stringify(pubReport).includes('pk_live_pub_value_should_not_appear'));
  });

  it('5. invalid, wildcard, and production CORS origins fail fast with zero connect() calls', async () => {
    let connectCalls = 0;

    for (const badUrl of ['*', 'not-a-valid-url', 'https://av-hostels.vercel.app']) {
      const report = await runStagingPreflight({
        env: { ...validStagingEnv, FRONTEND_URL: badUrl },
        allowedOrigins: [...validAllowedOrigins, badUrl],
        connect: async () => {
          connectCalls++;
        },
      });
      assert.strictEqual(report.ok, false);
      assert.strictEqual(connectCalls, 0);
      assert.strictEqual(report.checks.find((c) => c.name === 'cors_frontend_url')?.status, 'fail');
    }
  });

  it('6. valid staging configuration connects, executes hello, and disconnects cleanly', async () => {
    let connectCalls = 0;
    let helloCalls = 0;
    let disconnectCalls = 0;

    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
      },
      disconnect: async () => {
        disconnectCalls++;
      },
      getHealth: () => ({ status: 'connected', readyState: 1 }),
      getDbName: () => 'av-hostel-staging',
      runHello: async () => {
        helloCalls++;
        return { setName: 'atlas-rs0' };
      },
    });

    assert.strictEqual(report.ok, true);
    assert.strictEqual(connectCalls, 1);
    assert.strictEqual(helloCalls, 1);
    assert.strictEqual(disconnectCalls, 1);
    assert.ok(report.checks.every((c) => c.status === 'pass'));
  });

  it('7. rejects standalone MongoDB deployment (missing setName)', async () => {
    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => undefined,
      disconnect: async () => undefined,
      getHealth: () => ({ status: 'connected', readyState: 1 }),
      getDbName: () => 'av-hostel-staging',
      runHello: async () => ({}),
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(report.checks.find((c) => c.name === 'mongodb_replica_set')?.status, 'fail');
  });

  it('8. failed connection is safely cleaned up and redacts secrets', async () => {
    let connectCalls = 0;
    let disconnectCalls = 0;

    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        connectCalls++;
        throw new Error('Failed connecting to mongodb+srv://user:supersecret@cluster.mongodb.net/db');
      },
      disconnect: async () => {
        disconnectCalls++;
      },
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(connectCalls, 1);
    assert.strictEqual(disconnectCalls, 1);
    const connCheck = report.checks.find((c) => c.name === 'mongodb_connectivity');
    assert.strictEqual(connCheck?.status, 'fail');
    assert.ok(!connCheck?.detail.includes('supersecret'));
    assert.ok(connCheck?.detail.includes('[REDACTED_MONGODB_URI]'));
  });

  it('9. never exposes secret values in serialized preflight output', async () => {
    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => undefined,
      disconnect: async () => undefined,
      getHealth: () => ({ status: 'connected', readyState: 1 }),
      getDbName: () => 'av-hostel-staging',
      runHello: async () => ({ setName: 'atlas-rs0' }),
    });

    const serialized = JSON.stringify(report);
    assert.ok(!serialized.includes('sk_test_staging_secret_123'));
    assert.ok(!serialized.includes('cloud_secret_123'));
    assert.ok(!serialized.includes('user:pass@'));
  });
});
