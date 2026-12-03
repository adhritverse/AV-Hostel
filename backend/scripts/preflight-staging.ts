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

export interface PreflightDeps {
  env?: NodeJS.ProcessEnv;
  allowedOrigins?: string[];
  connect?: () => Promise<void>;
  disconnect?: () => Promise<void>;
  getHealth?: () => { status: string; readyState: number };
  getDbName?: () => string;
  runHello?: () => Promise<{ setName?: string }>;
}

const KNOWN_PRODUCTION_ORIGINS = new Set([
  'https://av-hostels.vercel.app',
  'https://av-hostels-23pk.vercel.app',
]);

function redactSensitive(message: string): string {
  return message
    .replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, '[REDACTED_MONGODB_URI]')
    .replace(/(sk|pk)_(live|test)_[A-Za-z0-9]+/g, '[REDACTED_CLERK_KEY]');
}

export function evaluateStaticPreflight(
  env: NodeJS.ProcessEnv = process.env,
  allowedOrigins: string[] = config.allowedOrigins
): PreflightCheckResult[] {
  const checks: PreflightCheckResult[] = [];

  // 1. Refuse NODE_ENV=production
  const nodeEnv = (env.NODE_ENV || '').trim().toLowerCase();
  if (nodeEnv === 'production') {
    checks.push({
      name: 'node_env_safety',
      status: 'fail',
      detail: 'Refusing to run staging preflight with NODE_ENV=production.',
    });
  } else {
    checks.push({
      name: 'node_env_safety',
      status: 'pass',
      detail: `NODE_ENV is '${nodeEnv || 'development'}' (non-production).`,
    });
  }

  // 2. Required environment variables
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

  // 3. MongoDB URI format & pre-connect database-name safety check (without exposing URI)
  const mongoUri = (env.MONGODB_URI || '').trim();
  if (!mongoUri || (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://'))) {
    checks.push({
      name: 'mongodb_uri_format',
      status: 'fail',
      detail: 'MONGODB_URI is missing or has an invalid scheme.',
    });
  } else {
    checks.push({
      name: 'mongodb_uri_format',
      status: 'pass',
      detail: 'MONGODB_URI scheme is valid.',
    });

    try {
      const parsedUri = new URL(mongoUri);
      const uriDbName = parsedUri.pathname.replace(/^\/+/, '').split('/')[0] || '';
      if (
        uriDbName.toLowerCase().includes('prod') ||
        uriDbName.toLowerCase().includes('production')
      ) {
        checks.push({
          name: 'mongodb_uri_isolation',
          status: 'fail',
          detail: `MONGODB_URI target database '${uriDbName}' appears to be production. Refusing to connect.`,
        });
      } else {
        checks.push({
          name: 'mongodb_uri_isolation',
          status: 'pass',
          detail: uriDbName
            ? `MONGODB_URI target database '${uriDbName}' is non-production.`
            : 'MONGODB_URI has no production database name.',
        });
      }
    } catch {
      checks.push({
        name: 'mongodb_uri_isolation',
        status: 'fail',
        detail: 'MONGODB_URI could not be parsed safely.',
      });
    }
  }

  // 4. Clerk staging vs production key separation check (fail closed if missing or live)
  const clerkSecret = (env.CLERK_SECRET_KEY || '').trim();
  const clerkPub = (env.CLERK_PUBLISHABLE_KEY || '').trim();
  if (!clerkSecret || !clerkPub) {
    checks.push({
      name: 'clerk_separation',
      status: 'fail',
      detail: 'Clerk secret or publishable key is missing.',
    });
  } else if (clerkSecret.startsWith('sk_live_') || clerkPub.startsWith('pk_live_')) {
    checks.push({
      name: 'clerk_separation',
      status: 'fail',
      detail: 'Live Clerk keys detected (sk_live_/pk_live_). Staging must use test/staging Clerk keys.',
    });
  } else {
    checks.push({
      name: 'clerk_separation',
      status: 'pass',
      detail: 'Clerk keys are configured and not live production keys.',
    });
  }

  // 5. CORS / FRONTEND_URL validation
  const frontendUrlRaw = (env.FRONTEND_URL || '').trim();
  if (!frontendUrlRaw) {
    checks.push({
      name: 'cors_frontend_url',
      status: 'fail',
      detail: 'FRONTEND_URL is required for staging CORS validation.',
    });
  } else {
    const origins = frontendUrlRaw
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    const hasWildcard = origins.some((o) => o === '*');
    const invalidOrigin = origins.find((o) => {
      try {
        const parsed = new URL(o);
        return parsed.protocol !== 'http:' && parsed.protocol !== 'https:';
      } catch {
        return true;
      }
    });
    const prodOrigin = origins.find((o) => KNOWN_PRODUCTION_ORIGINS.has(o));
    const missingFromAllowed = origins.find((o) => !allowedOrigins.includes(o));

    if (hasWildcard) {
      checks.push({
        name: 'cors_frontend_url',
        status: 'fail',
        detail: 'Wildcard (*) origin is not allowed when credentials are enabled.',
      });
    } else if (invalidOrigin) {
      checks.push({
        name: 'cors_frontend_url',
        status: 'fail',
        detail: 'FRONTEND_URL contains a malformed or non-HTTP(S) origin.',
      });
    } else if (prodOrigin) {
      checks.push({
        name: 'cors_frontend_url',
        status: 'fail',
        detail: `Production origin '${prodOrigin}' cannot be used as a staging FRONTEND_URL.`,
      });
    } else if (missingFromAllowed) {
      checks.push({
        name: 'cors_frontend_url',
        status: 'fail',
        detail: `Staging origin '${missingFromAllowed}' is not present in allowedOrigins.`,
      });
    } else {
      checks.push({
        name: 'cors_frontend_url',
        status: 'pass',
        detail: `FRONTEND_URL origin(s) validated against allowedOrigins (${origins.length} origin).`,
      });
    }
  }

  return checks;
}

export async function runStagingPreflight(deps: PreflightDeps = {}): Promise<PreflightReport> {
  const env = deps.env ?? process.env;
  const allowedOrigins = deps.allowedOrigins ?? config.allowedOrigins;
  const connect = deps.connect ?? connectDatabase;
  const disconnect = deps.disconnect ?? disconnectDatabase;
  const getHealth = deps.getHealth ?? getDatabaseHealth;
  const getDbName = deps.getDbName ?? (() => mongoose.connection.name || 'unknown');
  const runHello =
    deps.runHello ??
    (async () => {
      const db = mongoose.connection.db;
      if (!db) {
        throw new Error('Database handle unavailable.');
      }
      return db.admin().command({ hello: 1 }) as Promise<{ setName?: string }>;
    });

  const checks: PreflightCheckResult[] = evaluateStaticPreflight(env, allowedOrigins);
  const environment = (env.NODE_ENV || config.nodeEnv || 'development').trim();

  // Fail fast: never attempt any external connection if mandatory static safety checks fail
  if (checks.some((c) => c.status === 'fail')) {
    return {
      ok: false,
      environment,
      checks,
    };
  }

  let connectAttempted = false;
  try {
    connectAttempted = true;
    await connect();
    const dbHealth = getHealth();
    const dbName = getDbName();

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

    const hello = await runHello();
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
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    checks.push({
      name: 'mongodb_connectivity',
      status: 'fail',
      detail: `MongoDB connection/check failed: ${redactSensitive(rawMsg)}`,
    });
  } finally {
    if (connectAttempted) {
      await disconnect().catch(() => undefined);
    }
  }

  const ok = checks.every((c) => c.status !== 'fail');
  return {
    ok,
    environment,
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
      const rawMsg = err instanceof Error ? err.message : 'Unknown error';
      console.error('Preflight execution error:', redactSensitive(rawMsg));
      process.exit(1);
    });
}
