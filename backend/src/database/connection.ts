import mongoose from 'mongoose';
import { config } from '../config';

export type DatabaseConnectionStatus = 'connected' | 'connecting' | 'disconnected' | 'disconnecting';

export interface DatabaseHealth {
  status: DatabaseConnectionStatus;
  readyState: number;
}

/**
 * Map Mongoose numeric readyState to a readable status string
 * 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
 */
export function mapReadyState(state: number): DatabaseConnectionStatus {
  switch (state) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    case 0:
    default:
      return 'disconnected';
  }
}

/**
 * Return current database health state without exposing sensitive connection details
 */
export function getDatabaseHealth(): DatabaseHealth {
  const readyState = mongoose.connection.readyState;
  return {
    status: mapReadyState(readyState),
    readyState,
  };
}

let isEventListenersRegistered = false;

function registerConnectionEvents(): void {
  if (isEventListenersRegistered) return;
  isEventListenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log(`[${config.appName}] MongoDB connection established successfully.`);
  });

  mongoose.connection.on('error', (err) => {
    const errorMessage = err instanceof Error ? err.message : 'Unknown database connection error';
    console.error(`[${config.appName}] MongoDB connection error: ${errorMessage}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.log(`[${config.appName}] MongoDB connection disconnected.`);
  });
}

/**
 * Connect to MongoDB using Mongoose.
 * Avoids duplicate connections if already connected or connecting.
 */
export async function connectDatabase(customUri?: string): Promise<typeof mongoose> {
  const readyState = mongoose.connection.readyState;

  // Already connected
  if (readyState === 1) {
    return mongoose;
  }

  // Already connecting: wait for current attempt to settle
  if (readyState === 2) {
    await new Promise<void>((resolve, reject) => {
      mongoose.connection.once('connected', () => resolve());
      mongoose.connection.once('error', (err) => reject(err));
    });
    return mongoose;
  }

  registerConnectionEvents();

  const uri = customUri || config.mongodbUri;

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 10000,
    });

    // Ensure tenant index migration for bookingId partial filter
    try {
      const collections = await mongoose.connection.db?.listCollections({ name: 'tenants' }).toArray();
      if (collections && collections.length > 0) {
        const tenantCollection = mongoose.connection.db?.collection('tenants');
        const indexes = await tenantCollection?.indexes();
        const oldBookingIndex = indexes?.find((idx) => idx.name === 'propertyId_1_bookingId_1');
        if (oldBookingIndex && (!oldBookingIndex.partialFilterExpression || oldBookingIndex.sparse)) {
          console.log(`[${config.appName}] Migrating legacy propertyId_1_bookingId_1 index on tenants collection...`);
          await tenantCollection?.dropIndex('propertyId_1_bookingId_1');
        }
      }
    } catch (indexSyncErr) {
      console.warn(`[${config.appName}] [WARN] Tenant index migration check:`, indexSyncErr);
    }

    return mongoose;
  } catch (error) {
    const safeMessage = error instanceof Error ? error.message : 'Failed to connect to MongoDB';
    console.error(`[${config.appName}] [ERROR] MongoDB connection failed: ${safeMessage}`);
    throw new Error(`Database connection failed: ${safeMessage}`);
  }
}

/**
 * Disconnect from MongoDB gracefully during shutdown
 */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log(`[${config.appName}] MongoDB disconnected successfully.`);
  }
}

export const dbConnectionManager = {
  connect: connectDatabase,
  disconnect: disconnectDatabase,
};

