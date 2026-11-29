import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/database/connection';

export async function restoreStagingDatabase(backupDir: string): Promise<void> {
  if (!fs.existsSync(backupDir)) {
    throw new Error(`Backup directory not found: ${backupDir}`);
  }

  await connectDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection not established.');
  }

  console.log(`[Restore Utility] Restoring database from: ${backupDir}`);

  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json') && f !== 'manifest.json');

  for (const file of files) {
    const collName = path.basename(file, '.json');
    const fullPath = path.join(backupDir, file);
    const rawData = fs.readFileSync(fullPath, 'utf-8');
    const docs = JSON.parse(rawData);

    const coll = db.collection(collName);
    await coll.deleteMany({});
    if (docs.length > 0) {
      // Re-hydrate ObjectIds if present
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
    console.log(`[Restore Utility] Collection ${collName} restored with ${docs.length} records.`);
  }

  console.log('[Restore Utility] Restore completed successfully.');
}

async function main() {
  const targetDir = process.argv[2];
  if (!targetDir) {
    console.error('Usage: tsx scripts/restore-staging.ts <backup-directory-path>');
    process.exit(1);
  }
  try {
    await restoreStagingDatabase(targetDir);
  } catch (err) {
    console.error('[Restore Utility] Restore failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module || (process.argv[1] && process.argv[1].endsWith('restore-staging.ts'))) {
  void main();
}
