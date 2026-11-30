/**
 * fix-duplicate-email.ts
 * ---------------------
 * One-time cleanup script that finds all duplicate-email user records,
 * identifies the "real" account vs the orphan placeholder, and removes
 * the orphan after migrating any role assignments.
 *
 * Usage (dry-run first — ALWAYS review before executing):
 *   npx tsx scripts/fix-duplicate-email.ts
 *
 * Execute (actually deletes orphans):
 *   npx tsx scripts/fix-duplicate-email.ts --execute
 */

import mongoose from 'mongoose';
import { config } from '../src/config';
import { UserModel } from '../src/database/models/users/User';
import { UserRoleAssignmentModel } from '../src/database/models/access-control';
import { normalizeEmail } from '../src/shared/email-normalization.utils';

const IS_DRY_RUN = !process.argv.includes('--execute');

async function connect() {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(config.mongodbUri);
    console.log('[DupFix] Connected to MongoDB.');
  }
}

/** Score a user record to pick the "canonical" account.
 *  Higher = more trustworthy. */
function trustScore(user: any): number {
  let score = 0;
  // Real Clerk IDs start with "user_" — placeholder IDs start with "pending_clerk_"
  if (!user.clerkUserId.startsWith('pending_clerk_')) score += 100;
  // Active status
  if (user.status === 'active') score += 10;
  // Has a recognizable display name (not just "Super Admin" placeholder)
  if (user.displayName && user.displayName !== 'Super Admin') score += 5;
  // Older records tend to be "real" first-registered accounts
  score -= Math.floor(new Date(user.createdAt).getTime() / 1e9); // subtract creation epoch (smaller = older = better)
  return score;
}

async function main() {
  await connect();

  console.log(`\n[DupFix] Mode: ${IS_DRY_RUN ? 'DRY RUN (no changes will be made)' : '*** EXECUTE — changes WILL be applied ***'}`);
  console.log('[DupFix] Scanning for duplicate email records...\n');

  const allUsers = await UserModel.find({}).lean();
  const groups = new Map<string, typeof allUsers>();

  for (const user of allUsers) {
    let norm: string;
    try {
      norm = normalizeEmail(user.email);
    } catch {
      norm = user.email.trim().toLowerCase();
    }
    if (!groups.has(norm)) groups.set(norm, []);
    groups.get(norm)!.push(user as any);
  }

  const duplicateGroups = [...groups.entries()].filter(([, users]) => users.length > 1);

  if (duplicateGroups.length === 0) {
    console.log('[DupFix] ✅ No duplicate email groups found. Database is clean.');
    process.exit(0);
  }

  console.log(`[DupFix] Found ${duplicateGroups.length} duplicate email group(s):\n`);

  let totalOrphansRemoved = 0;
  let totalRolesMigrated = 0;

  for (const [normEmail, users] of duplicateGroups) {
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`Email: ${normEmail}  (${users.length} records)`);

    // Sort: highest trust score first = canonical account
    users.sort((a: any, b: any) => trustScore(b) - trustScore(a));

    const canonical = users[0];
    const orphans = users.slice(1);

    console.log(`  KEEP  → _id=${canonical._id}  clerkUserId=${canonical.clerkUserId}  displayName="${canonical.displayName}"  status=${canonical.status}`);
    for (const orphan of orphans) {
      console.log(`  ORPHAN→ _id=${orphan._id}  clerkUserId=${orphan.clerkUserId}  displayName="${orphan.displayName}"  status=${orphan.status}`);
    }

    for (const orphan of orphans) {
      // Find role assignments on the orphan
      const orphanRoles = await UserRoleAssignmentModel.find({ userId: orphan._id }).lean();

      if (orphanRoles.length > 0) {
        console.log(`  Orphan has ${orphanRoles.length} role assignment(s) — migrating to canonical...`);
        for (const ra of orphanRoles) {
          const exists = await UserRoleAssignmentModel.findOne({
            userId: canonical._id,
            roleId: ra.roleId,
            isActive: ra.isActive,
          }).lean();

          if (!exists) {
            if (!IS_DRY_RUN) {
              await UserRoleAssignmentModel.create({
                userId: canonical._id,
                roleId: ra.roleId,
                scopeType: (ra as any).scopeType,
                scopeIds: (ra as any).scopeIds ?? [],
                isActive: (ra as any).isActive,
              });
            }
            console.log(`    [${IS_DRY_RUN ? 'DRY' : 'DONE'}] Migrated roleId=${ra.roleId} to canonical`);
            totalRolesMigrated++;
          } else {
            console.log(`    Canonical already has roleId=${ra.roleId} — skipping duplicate assignment`);
          }

          // Delete the orphan's role assignment
          if (!IS_DRY_RUN) {
            await UserRoleAssignmentModel.deleteOne({ _id: ra._id });
          }
          console.log(`    [${IS_DRY_RUN ? 'DRY' : 'DONE'}] Removed orphan role assignment _id=${ra._id}`);
        }
      } else {
        console.log(`  Orphan has no role assignments — safe to delete directly.`);
      }

      // Delete the orphan user record
      if (!IS_DRY_RUN) {
        await UserModel.deleteOne({ _id: orphan._id });
      }
      console.log(`  [${IS_DRY_RUN ? 'DRY' : 'DONE'}] Deleted orphan user _id=${orphan._id}`);
      totalOrphansRemoved++;
    }
  }

  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`[DupFix] Summary:`);
  console.log(`  Duplicate groups:   ${duplicateGroups.length}`);
  console.log(`  Orphans processed:  ${totalOrphansRemoved}`);
  console.log(`  Roles migrated:     ${totalRolesMigrated}`);
  console.log(`  Mode:               ${IS_DRY_RUN ? 'DRY RUN — no changes made' : 'EXECUTED — changes applied'}`);

  if (IS_DRY_RUN) {
    console.log('\n[DupFix] ⚠️  This was a dry run. Run with --execute to apply changes.');
  } else {
    console.log('\n[DupFix] ✅ Cleanup complete.');
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('[DupFix] Fatal error:', err);
  process.exit(1);
});
