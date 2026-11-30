import mongoose from 'mongoose';
import { config } from '../src/config';
import { UserModel } from '../src/database/models/users/User';
import { normalizeEmail } from '../src/shared/email-normalization.utils';

interface DuplicateGroup {
  normalizedEmail: string;
  count: number;
  userIds: string[];
  clerkUserIds: string[];
  emails: string[];
}

/**
 * Migration & Audit script for duplicate accounts and normalized email indexing.
 * Requirements:
 * - Identifies all accounts with duplicate normalized emails.
 * - Does NOT destructively delete or merge accounts without explicit reviewed plan.
 * - Backfills missing normalizedEmail on existing UserModel records.
 * - Ensures database unique index on normalizedEmail is safe to build.
 */
export async function runEmailAuditAndMigration(dryRun: boolean = true) {
  console.log(`[Email Migration] Starting email audit & migration (dryRun=${dryRun})...`);

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(config.mongodbUri);
    console.log('[Email Migration] Connected to MongoDB.');
  }

  const allUsers = await UserModel.find({});
  console.log(`[Email Migration] Found ${allUsers.length} total user records to evaluate.`);

  const emailGroups = new Map<string, typeof allUsers>();
  let backfilledCount = 0;

  for (const user of allUsers) {
    let norm = user.normalizedEmail;
    if (!norm) {
      try {
        norm = normalizeEmail(user.email);
      } catch {
        norm = user.email.trim().toLowerCase();
      }

      if (!dryRun) {
        user.normalizedEmail = norm;
        await user.save();
      }
      backfilledCount++;
    }

    if (!emailGroups.has(norm)) {
      emailGroups.set(norm, []);
    }
    emailGroups.get(norm)!.push(user);
  }

  const duplicates: DuplicateGroup[] = [];
  for (const [normEmail, users] of emailGroups.entries()) {
    if (users.length > 1) {
      duplicates.push({
        normalizedEmail: normEmail,
        count: users.length,
        userIds: users.map((u) => u._id.toString()),
        clerkUserIds: users.map((u) => u.clerkUserId),
        emails: users.map((u) => u.email),
      });
    }
  }

  console.log(`[Email Migration] Backfill candidates: ${backfilledCount}`);
  console.log(`[Email Migration] Duplicate normalized email groups found: ${duplicates.length}`);

  if (duplicates.length > 0) {
    console.warn('[Email Migration] WARNING: Duplicate records detected:');
    console.table(duplicates);
    console.warn(
      '[Email Migration] Unique index creation on normalizedEmail will fail until duplicate accounts are resolved or deactivated according to business review.'
    );
  } else {
    console.log('[Email Migration] No duplicate email conflicts found! Normalized email index is safe to enforce.');
  }

  return {
    totalEvaluated: allUsers.length,
    backfilledCount,
    duplicates,
  };
}

// Direct CLI execution — works with both ESM (import.meta.url) and CJS (require.main)
const isMain =
  (typeof import.meta !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) ||
  (typeof require !== 'undefined' && require.main === module);

if (isMain) {
  const isDryRun = !process.argv.includes('--execute');
  runEmailAuditAndMigration(isDryRun)
    .then((res) => {
      console.log('[Email Migration] Audit complete:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Email Migration] Fatal error:', err);
      process.exit(1);
    });
}
