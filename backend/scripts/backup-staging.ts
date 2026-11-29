import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/database/connection';

const COLLECTIONS_TO_BACKUP = [
  'properties',
  'ownerProfiles',
  'cities',
  'userRoleAssignments',
  'bookings',
  'users',
  'migrationLedgers',
];

export async function backupStagingDatabase(outDir?: string): Promise<{
  backupPath: string;
  timestamp: string;
  collectionCounts: Record<string, number>;
}> {
  await connectDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection not established.');
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetDir = outDir || path.resolve(process.cwd(), 'backups', `staging-backup-${timestamp}`);

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const collectionCounts: Record<string, number> = {};

  for (const collName of COLLECTIONS_TO_BACKUP) {
    try {
      const coll = db.collection(collName);
      const docs = await coll.find({}).toArray();
      const filePath = path.join(targetDir, `${collName}.json`);
      fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf-8');
      collectionCounts[collName] = docs.length;
    } catch (err: any) {
      // If collection doesn't exist yet, write empty array
      const filePath = path.join(targetDir, `${collName}.json`);
      fs.writeFileSync(filePath, '[]', 'utf-8');
      collectionCounts[collName] = 0;
    }
  }

  // Write manifest
  const manifest = {
    timestamp,
    database: mongoose.connection.name,
    collections: collectionCounts,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');

  console.log(`[Backup Utility] Staging backup completed successfully at: ${targetDir}`);
  console.log('[Backup Utility] Records backed up:', collectionCounts);

  return { backupPath: targetDir, timestamp, collectionCounts };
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
