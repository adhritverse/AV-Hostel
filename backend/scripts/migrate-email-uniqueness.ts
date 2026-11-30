import { connectDatabase, disconnectDatabase } from '../src/database/connection';
import { UserModel } from '../src/database/models/users/User';
import { normalizeEmail } from '../src/shared/email-normalization.utils';

export interface EmailIntegrityAuditResult {
  totalUsers: number;
  duplicateGroupsCount: number;
  unnormalizedUsersCount: number;
  duplicates: Array<{
    normalizedEmail: string;
    users: Array<{
      id: string;
      email: string;
      clerkUserId: string;
      status: string;
      createdAt: Date;
    }>;
  }>;
}

export async function auditAndMigrateEmailUniqueness(options: { dryRun?: boolean } = {}): Promise<EmailIntegrityAuditResult> {
  const { dryRun = false } = options;
  await connectDatabase();

  const allUsers = await UserModel.find({});
  let unnormalizedCount = 0;

  // 1. Backfill or correct any unnormalized emails
  for (const user of allUsers) {
    const expectedNormalized = normalizeEmail(user.email);
    if (!user.normalizedEmail || user.normalizedEmail !== expectedNormalized) {
      unnormalizedCount++;
      if (!dryRun) {
        user.normalizedEmail = expectedNormalized;
        await user.save();
      }
    }
  }

  // 2. Identify duplicates by normalizedEmail
  const duplicatesAgg = await UserModel.aggregate([
    {
      $group: {
        _id: '$normalizedEmail',
        count: { $sum: 1 },
        docs: {
          $push: {
            id: '$_id',
            email: '$email',
            clerkUserId: '$clerkUserId',
            status: '$status',
            createdAt: '$createdAt',
          },
        },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  const duplicateGroups = duplicatesAgg.map((g) => ({
    normalizedEmail: g._id,
    users: g.docs,
  }));

  if (duplicateGroups.length > 0) {
    console.warn(`[Email Integrity Audit] Found ${duplicateGroups.length} duplicate email groups requiring attention!`);
  } else {
    console.log('[Email Integrity Audit] Zero duplicate email groups detected. Database email uniqueness intact.');
  }

  if (!dryRun) {
    // Ensure index exists
    await UserModel.init();
    console.log('[Email Integrity Audit] UserModel unique index synced.');
  }

  return {
    totalUsers: allUsers.length,
    duplicateGroupsCount: duplicateGroups.length,
    unnormalizedUsersCount: unnormalizedCount,
    duplicates: duplicateGroups,
  };
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`[Email Migration CLI] Starting audit... (dry-run: ${isDryRun})`);
  try {
    const res = await auditAndMigrateEmailUniqueness({ dryRun: isDryRun });
    console.log('[Email Migration CLI] Result:', JSON.stringify(res, null, 2));
  } catch (err) {
    console.error('[Email Migration CLI] Error:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module || (process.argv[1] && process.argv[1].endsWith('migrate-email-uniqueness.ts'))) {
  void main();
}
