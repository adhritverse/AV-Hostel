import mongoose from 'mongoose';
import { config } from '../src/config';
import { connectDatabase, disconnectDatabase, getDatabaseHealth } from '../src/database/connection';

export interface PreflightCheckResult {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface PreflightReport {
  ok: boolean;
  environment: string;
  checks: PreflightCheckResult[];
}

export function evaluateStaticPreflight(env: NodeJS.ProcessEnv = process.env): PreflightCheckResult[] {
  const checks: PreflightCheckResult[] = [];

  const requiredVars = [
    'MONGODB_URI',
    'CLERK_SECRET_KEY',
    'CLERK_PUBLISHABLE_KEY',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
    'FRONTEND_URL',
  ];

  const missing = requiredVars.filter((key) => !env[key] || !env[key]!.trim());
  if (missing.length > 0) {
    checks.push({
      name: 'env_presence',
      status: 'fail',
      detail: `Missing required environment variables: ${missing.join(', ')}`,
    });
  } else {
    checks.push({
      name: 'env_presence',
      status: 'pass',
      detail: `All ${requiredVars.length} required environment variables are present.`,
    });
  }

  // Clerk staging vs production key separation check
  const clerkSecret = (env.CLERK_SECRET_KEY || '').trim();
  const clerkPub = (env.CLERK_PUBLISHABLE_KEY || '').trim();
  if (clerkSecret.startsWith('sk_live_') || clerkPub.startsWith('pk_live_')) {
    checks.push({
      name: 'clerk_separation',
      status: 'fail',
      detail: 'Live Clerk keys detected (sk_live_/pk_live_). Staging must use test/staging Clerk keys.',
    });
  } else if (clerkSecret && clerkPub) {
    checks.push({
      name: 'clerk_separation',
      status: 'pass',
      detail: 'Clerk keys are configured and not live production keys.',
    });
  } else {
    checks.push({
      name: 'clerk_separation',
      status: 'warn',
      detail: 'Clerk keys not fully configured.',
    });
  }

  // Frontend/backend URL consistency
  const frontendUrl = (env.FRONTEND_URL || '').trim();
  if (!frontendUrl) {
    checks.push({
      name: 'cors_frontend_url',
      status: 'warn',
      detail: 'FRONTEND_URL is not set; using default localhost/Vercel origins.',
    });
  } else {
    checks.push({
      name: 'cors_frontend_url',
      status: 'pass',
      detail: `FRONTEND_URL configured (${frontendUrl.split(',')[0].trim()}).`,
    });
  }

  return checks;
}

export async function runStagingPreflight(): Promise<PreflightReport> {
  const checks: PreflightCheckResult[] = evaluateStaticPreflight(process.env);

  try {
    await connectDatabase();
    const dbHealth = getDatabaseHealth();
    const dbName = mongoose.connection.name || 'unknown';

    if (dbName.toLowerCase().includes('prod') || dbName.toLowerCase().includes('production')) {
      checks.push({
        name: 'mongodb_isolation',
        status: 'fail',
        detail: `Database name '${dbName}' appears to be production. Aborting staging preflight.`,
      });
    } else {
      checks.push({
        name: 'mongodb_isolation',
        status: 'pass',
        detail: `Connected to non-production database '${dbName}' (status: ${dbHealth.status}).`,
      });
    }

    // Non-destructive replica-set capability check
    const db = mongoose.connection.db;
    if (db) {
      const hello = await db.admin().command({ hello: 1 });
      if (hello.setName) {
        checks.push({
          name: 'mongodb_replica_set',
          status: 'pass',
          detail: `Replica set '${hello.setName}' active (transactions supported).`,
        });
      } else {
        checks.push({
          name: 'mongodb_replica_set',
          status: 'fail',
          detail: 'MongoDB is not running as a replica set; transactions will fail closed.',
        });
      }
    }
  } catch (err) {
    checks.push({
      name: 'mongodb_connectivity',
      status: 'fail',
      detail: `MongoDB connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  } finally {
    await disconnectDatabase().catch(() => undefined);
  }

  const ok = checks.every((c) => c.status !== 'fail');
  return {
    ok,
    environment: config.nodeEnv,
    checks,
  };
}

if (require.main === module) {
  runStagingPreflight()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(report.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error('Preflight execution error:', err instanceof Error ? err.message : 'Unknown error');
      process.exit(1);
    });
}
