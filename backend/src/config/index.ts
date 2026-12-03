import fs from 'node:fs';
import path from 'node:path';

// Attempt to load .env file if it exists in the backend or current working directory
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'backend', '.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../.env'),
];

for (const candidatePath of candidateEnvPaths) {
  if (fs.existsSync(candidatePath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(candidatePath);
      break;
    } catch {
      // Fall back to next candidate or process.env
    }
  }
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  appName: string;
  frontendUrl: string;
  allowedOrigins: string[];
  mongodbUri: string;
  clerkSecretKey: string;
  clerkPublishableKey: string;
  clerkWebhookSigningSecret: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
}

function parsePort(val: string | undefined, defaultPort: number): number {
  if (!val) return defaultPort;
  const parsed = parseInt(val, 10);
  if (isNaN(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: "${val}". Must be a number between 1 and 65535.`);
  }
  return parsed;
}

function parseMongodbUri(val: string | undefined, nodeEnv: string): string {
  if (!val || !val.trim()) {
    if (nodeEnv === 'production') {
      throw new Error('Missing required environment variable: MONGODB_URI in production environment.');
    }
    // Safe local development fallback
    return 'mongodb://127.0.0.1:27017/av-hostel';
  }

  const trimmed = val.trim();
  if (!trimmed.startsWith('mongodb://') && !trimmed.startsWith('mongodb+srv://')) {
    throw new Error('Invalid MONGODB_URI format. Must start with "mongodb://" or "mongodb+srv://".');
  }

  return trimmed;
}

function parseClerkSecretKey(val: string | undefined, nodeEnv: string): string {
  if (!val || !val.trim()) {
    if (nodeEnv === 'production') {
      throw new Error('Missing required environment variable: CLERK_SECRET_KEY in production.');
    }
    return '';
  }
  return val.trim();
}

function parseClerkPublishableKey(val: string | undefined): string {
  if (!val || !val.trim()) {
    return 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k'; // Safe dev placeholder format
  }
  return val.trim();
}

function parseOptionalString(val: string | undefined): string {
  return (val || '').trim();
}

function parseAllowedOrigins(frontendUrlVal: string | undefined): string[] {
  const defaultOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'https://av-hostels-23pk.vercel.app',
    'https://av-hostels.vercel.app',
  ];

  if (!frontendUrlVal || !frontendUrlVal.trim()) {
    return defaultOrigins;
  }

  const customOrigins = frontendUrlVal
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return Array.from(new Set([...defaultOrigins, ...customOrigins]));
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const config: AppConfig = {
  nodeEnv,
  port: parsePort(process.env.PORT, 5000),
  appName: process.env.APP_NAME || 'AV-Hostel',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim(),
  allowedOrigins: parseAllowedOrigins(process.env.FRONTEND_URL),
  mongodbUri: parseMongodbUri(process.env.MONGODB_URI, nodeEnv),
  clerkSecretKey: parseClerkSecretKey(process.env.CLERK_SECRET_KEY, nodeEnv),
  clerkPublishableKey: parseClerkPublishableKey(process.env.CLERK_PUBLISHABLE_KEY),
  clerkWebhookSigningSecret: parseOptionalString(process.env.CLERK_WEBHOOK_SIGNING_SECRET),
  cloudinaryCloudName: parseOptionalString(process.env.CLOUDINARY_CLOUD_NAME),
  cloudinaryApiKey: parseOptionalString(process.env.CLOUDINARY_API_KEY),
  cloudinaryApiSecret: parseOptionalString(process.env.CLOUDINARY_API_SECRET),
};
