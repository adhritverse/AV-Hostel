import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateStaticPreflight } from '../scripts/preflight-staging';

describe('Staging Preflight Checks', () => {
  it('fails when required environment variables are missing and never leaks secret values', () => {
    const checks = evaluateStaticPreflight({});
    const envCheck = checks.find((c) => c.name === 'env_presence');
    assert.ok(envCheck);
    assert.strictEqual(envCheck.status, 'fail');
    assert.ok(envCheck.detail.includes('MONGODB_URI'));
    assert.ok(envCheck.detail.includes('CLERK_SECRET_KEY'));
  });

  it('fails when live Clerk production keys are present in staging', () => {
    const checks = evaluateStaticPreflight({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/av-hostel-staging',
      CLERK_SECRET_KEY: 'sk_live_secret_value_should_not_appear',
      CLERK_PUBLISHABLE_KEY: 'pk_live_pub_value_should_not_appear',
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '12345',
      CLOUDINARY_API_SECRET: 'secret',
      FRONTEND_URL: 'https://staging.example.com',
    });

    const clerkCheck = checks.find((c) => c.name === 'clerk_separation');
    assert.ok(clerkCheck);
    assert.strictEqual(clerkCheck.status, 'fail');
    assert.ok(!clerkCheck.detail.includes('sk_live_secret_value_should_not_appear'));
    assert.ok(!clerkCheck.detail.includes('pk_live_pub_value_should_not_appear'));
  });

  it('passes when all required staging variables and test Clerk keys are configured', () => {
    const checks = evaluateStaticPreflight({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/av-hostel-staging',
      CLERK_SECRET_KEY: 'sk_test_staging_secret',
      CLERK_PUBLISHABLE_KEY: 'pk_test_staging_pub',
      CLOUDINARY_CLOUD_NAME: 'demo-staging',
      CLOUDINARY_API_KEY: '12345',
      CLOUDINARY_API_SECRET: 'secret',
      FRONTEND_URL: 'https://staging.example.com',
    });

    assert.ok(checks.every((c) => c.status === 'pass'));
    const serialized = JSON.stringify(checks);
    assert.ok(!serialized.includes('sk_test_staging_secret'));
    assert.ok(!serialized.includes('12345'));
  });
});
