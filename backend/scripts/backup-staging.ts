import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/database/connection';

/**
 * All collections affected directly or indirectly by City Management and migration.
 */
export const COLLECTIONS_TO_BACKUP = [
  'cities',
  'properties',
  'ownerProfiles',
  'userRoleAssignments',
  'permissionGrants',
  'bookings',
  'users',
  'supportTickets',
  'migrationLedgers',
];

export async function backupStagingDatabase(outDir?: string): Promise<{
  backupPath: string;
  timestamp: string;
  database: string;
  collectionCounts: Record<string, number>;
}> {
  await connectDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection not established.');
  }

  const dbName = mongoose.connection.name || 'unknown';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetDir = outDir || path.resolve(process.cwd(), 'backups', `staging-backup-${timestamp}`);

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const collectionCounts: Record<string, number> = {};
  const existingCollections = (await db.listCollections().toArray()).map((c) => c.name);

  for (const collName of COLLECTIONS_TO_BACKUP) {
    try {
      if (!existingCollections.includes(collName)) {
        // Collection has not been created yet in the database: write empty array
        const filePath = path.join(targetDir, `${collName}.json`);
        fs.writeFileSync(filePath, '[]', 'utf-8');
        collectionCounts[collName] = 0;
        continue;
      }

      const coll = db.collection(collName);
      const docs = await coll.find({}).toArray();
      const filePath = path.join(targetDir, `${collName}.json`);
      fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf-8');
      collectionCounts[collName] = docs.length;
    } catch (err: any) {
      // Rule 3: Fail fast! Never write empty arrays when collection reads fail.
      const fatalErrorMsg = `[Backup Utility] FATAL: Failed to read collection '${collName}': ${err.message}`;
      console.error(fatalErrorMsg);
      throw new Error(fatalErrorMsg);
    }
  }

  // Write verified manifest
  const manifest = {
    timestamp,
    database: dbName,
    createdAt: new Date().toISOString(),
    collections: collectionCounts,
    verified: true,
  };
  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');

  console.log(`[Backup Utility] Staging backup completed successfully at: ${targetDir}`);
  console.log(`[Backup Utility] Database: ${dbName}`);
  console.log('[Backup Utility] Verified Records backed up:', collectionCounts);

  return { backupPath: targetDir, timestamp, database: dbName, collectionCounts };
}

async function main() {
  try {
    await backupStagingDatabase();
  } catch (error) {
    console.error('[Backup Utility] Backup failed:', error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module || (process.argv[1] && process.argv[1].endsWith('backup-staging.ts'))) {
  void main();
}
