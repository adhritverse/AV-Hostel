import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/database/connection';

export interface RestoreOptions {
  backupDir: string;
  confirmStagingDbName: string;
  isStagingConfirmed: boolean;
}

export async function restoreStagingDatabase(options: RestoreOptions): Promise<void> {
  const { backupDir, confirmStagingDbName, isStagingConfirmed } = options;

  if (!isStagingConfirmed) {
    throw new Error(
      '[Restore Utility] ACCIDENTAL PRODUCTION SAFEGUARD: Restore requires --confirm-staging-restore flag.'
    );
  }

  if (!backupDir || !fs.existsSync(backupDir)) {
    throw new Error(`[Restore Utility] Backup directory not found: ${backupDir}`);
  }

  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`[Restore Utility] Backup manifest missing at: ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  if (!manifest.verified) {
    throw new Error('[Restore Utility] Backup manifest integrity check failed: manifest is unverified.');
  }

  await connectDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('[Restore Utility] Database connection not established.');
  }

  const currentDbName = mongoose.connection.name;

  // Staging database confirmation validation
  if (!confirmStagingDbName || confirmStagingDbName.trim() !== currentDbName) {
    throw new Error(
      `[Restore Utility] SAFETY VIOLATION: Current database is '${currentDbName}', but confirmation provided was '${confirmStagingDbName}'. Restore aborted.`
    );
  }

  if (currentDbName.toLowerCase().includes('prod') || currentDbName.toLowerCase().includes('production')) {
    throw new Error(
      `[Restore Utility] PRODUCTION BLOCK: Database name '${currentDbName}' appears to be production. Staging restore cannot be executed.`
    );
  }

  // Validate manifest database identity matches target
  if (manifest.database && manifest.database !== currentDbName) {
    console.warn(
      `[Restore Utility] Warning: Backup originated from '${manifest.database}' but target DB is '${currentDbName}'.`
    );
  }

  console.log(`[Restore Utility] Verified staging target database: '${currentDbName}'. Beginning restore from: ${backupDir}`);

  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json') && f !== 'manifest.json');

  for (const file of files) {
    const collName = path.basename(file, '.json');
    const fullPath = path.join(backupDir, file);
    const rawData = fs.readFileSync(fullPath, 'utf-8');
    const docs = JSON.parse(rawData);

    // Verify against manifest collection counts
    const expectedCount = manifest.collections?.[collName];
    if (expectedCount !== undefined && expectedCount !== docs.length) {
      throw new Error(
        `[Restore Utility] Manifest count mismatch for '${collName}': expected ${expectedCount}, found ${docs.length} in file.`
      );
    }

    const coll = db.collection(collName);
    await coll.deleteMany({});
    if (docs.length > 0) {
      const hydratedDocs = docs.map((doc: any) => {
        const replaceIds = (obj: any): any => {
          if (!obj || typeof obj !== 'object') return obj;
          if (Array.isArray(obj)) return obj.map(replaceIds);
          for (const key of Object.keys(obj)) {
            if (obj[key] && typeof obj[key] === 'object' && obj[key].$oid) {
              obj[key] = new mongoose.Types.ObjectId(obj[key].$oid);
            } else if (key === '_id' && typeof obj[key] === 'string' && /^[0-9a-fA-F]{24}$/.test(obj[key])) {
              obj[key] = new mongoose.Types.ObjectId(obj[key]);
            } else if (key.endsWith('Id') && typeof obj[key] === 'string' && /^[0-9a-fA-F]{24}$/.test(obj[key])) {
              obj[key] = new mongoose.Types.ObjectId(obj[key]);
            } else {
              obj[key] = replaceIds(obj[key]);
            }
          }
          return obj;
        };
        return replaceIds(doc);
      });
      await coll.insertMany(hydratedDocs);
    }
    console.log(`[Restore Utility] Collection '${collName}' successfully restored (${docs.length} records).`);
  }

  console.log('[Restore Utility] Full staging restore completed successfully.');
}

async function main() {
  const args = process.argv.slice(2);
  const targetDir = args[0];
  const dbConfirmArg = args.find((a) => a.startsWith('--staging-db='))?.replace('--staging-db=', '');
  const isConfirmed = args.includes('--confirm-staging-restore');

  if (!targetDir || !dbConfirmArg || !isConfirmed) {
    console.error('Usage: tsx scripts/restore-staging.ts <backup-directory> --staging-db=<db-name> --confirm-staging-restore');
    console.error('Example: tsx scripts/restore-staging.ts backups/staging-backup-xxx --staging-db=test --confirm-staging-restore');
    process.exit(1);
  }

  try {
    await restoreStagingDatabase({
      backupDir: targetDir,
      confirmStagingDbName: dbConfirmArg,
      isStagingConfirmed: isConfirmed,
    });
  } catch (err: any) {
    console.error('[Restore Utility] Restore failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module || (process.argv[1] && process.argv[1].endsWith('restore-staging.ts'))) {
  void main();
}
