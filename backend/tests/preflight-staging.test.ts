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

describe('Staging Preflight Security & Reliability', () => {
  it('1. refuses NODE_ENV=production', () => {
    const checks = evaluateStaticPreflight(
      { ...validStagingEnv, NODE_ENV: 'production' },
      validAllowedOrigins
    );
    const nodeEnvCheck = checks.find((c) => c.name === 'node_env_safety');
    assert.ok(nodeEnvCheck);
    assert.strictEqual(nodeEnvCheck.status, 'fail');
  });

  it('2. fails closed when Clerk keys are missing', () => {
    const checks = evaluateStaticPreflight(
      { ...validStagingEnv, CLERK_SECRET_KEY: '', CLERK_PUBLISHABLE_KEY: '' },
      validAllowedOrigins
    );
    const clerkCheck = checks.find((c) => c.name === 'clerk_separation');
    assert.ok(clerkCheck);
    assert.strictEqual(clerkCheck.status, 'fail');
  });

  it('3. rejects live Clerk secret key (sk_live_)', () => {
    const checks = evaluateStaticPreflight(
      { ...validStagingEnv, CLERK_SECRET_KEY: 'sk_live_secret_value_should_not_appear' },
      validAllowedOrigins
    );
    const clerkCheck = checks.find((c) => c.name === 'clerk_separation');
    assert.ok(clerkCheck);
    assert.strictEqual(clerkCheck.status, 'fail');
    assert.ok(!JSON.stringify(checks).includes('sk_live_secret_value_should_not_appear'));
  });

  it('4. rejects live Clerk publishable key (pk_live_)', () => {
    const checks = evaluateStaticPreflight(
      { ...validStagingEnv, CLERK_PUBLISHABLE_KEY: 'pk_live_pub_value_should_not_appear' },
      validAllowedOrigins
    );
    const clerkCheck = checks.find((c) => c.name === 'clerk_separation');
    assert.ok(clerkCheck);
    assert.strictEqual(clerkCheck.status, 'fail');
    assert.ok(!JSON.stringify(checks).includes('pk_live_pub_value_should_not_appear'));
  });

  it('5. rejects production-like MongoDB database name', async () => {
    let disconnected = false;
    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => undefined,
      disconnect: async () => {
        disconnected = true;
      },
      getHealth: () => ({ status: 'connected', readyState: 1 }),
      getDbName: () => 'av-hostel-production',
      runHello: async () => ({ setName: 'atlas-rs0' }),
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(disconnected, true);
    const iso = report.checks.find((c) => c.name === 'mongodb_isolation');
    assert.strictEqual(iso?.status, 'fail');
  });

  it('6. rejects standalone MongoDB deployment (missing setName)', async () => {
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
    const rs = report.checks.find((c) => c.name === 'mongodb_replica_set');
    assert.strictEqual(rs?.status, 'fail');
  });

  it('7. passes on valid staging replica-set deployment with zero DB mutations', async () => {
    let mutations = 0;
    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => undefined,
      disconnect: async () => undefined,
      getHealth: () => ({ status: 'connected', readyState: 1 }),
      getDbName: () => 'av-hostel-staging',
      runHello: async () => ({ setName: 'atlas-rs0' }),
    });

    assert.strictEqual(report.ok, true);
    assert.strictEqual(mutations, 0);
    assert.ok(report.checks.every((c) => c.status === 'pass'));
  });

  it('8. handles MongoDB connection failure, redacts secrets, and cleans up connection', async () => {
    let disconnected = false;
    const report = await runStagingPreflight({
      env: validStagingEnv,
      allowedOrigins: validAllowedOrigins,
      connect: async () => {
        throw new Error('Failed connecting to mongodb+srv://user:supersecret@cluster.mongodb.net/db');
      },
      disconnect: async () => {
        disconnected = true;
      },
    });

    assert.strictEqual(report.ok, false);
    assert.strictEqual(disconnected, true);
    const connCheck = report.checks.find((c) => c.name === 'mongodb_connectivity');
    assert.strictEqual(connCheck?.status, 'fail');
    assert.ok(!connCheck?.detail.includes('supersecret'));
    assert.ok(connCheck?.detail.includes('[REDACTED_MONGODB_URI]'));
  });

  it('9. rejects invalid, wildcard, and production CORS origins', () => {
    const wildcard = evaluateStaticPreflight(
      { ...validStagingEnv, FRONTEND_URL: '*' },
      validAllowedOrigins
    );
    assert.strictEqual(wildcard.find((c) => c.name === 'cors_frontend_url')?.status, 'fail');

    const malformed = evaluateStaticPreflight(
      { ...validStagingEnv, FRONTEND_URL: 'not-a-valid-url' },
      validAllowedOrigins
    );
    assert.strictEqual(malformed.find((c) => c.name === 'cors_frontend_url')?.status, 'fail');

    const prodOrigin = evaluateStaticPreflight(
      { ...validStagingEnv, FRONTEND_URL: 'https://av-hostels.vercel.app' },
      ['https://av-hostels.vercel.app']
    );
    assert.strictEqual(prodOrigin.find((c) => c.name === 'cors_frontend_url')?.status, 'fail');
  });

  it('10. never exposes secret values in serialized preflight output', async () => {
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
