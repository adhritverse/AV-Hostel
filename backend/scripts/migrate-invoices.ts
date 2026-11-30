import { connectDatabase, disconnectDatabase } from '../src/database/connection';
import { InvoiceModel } from '../src/database/models/finance/Invoice';

export interface InvoiceIntegrityResult {
  totalInvoices: number;
  duplicateNumbersCount: number;
  duplicates: Array<{ invoiceNumber: string; count: number }>;
  indexEnsured: boolean;
}

export async function auditAndInitInvoiceIndexes(options: { dryRun?: boolean } = {}): Promise<InvoiceIntegrityResult> {
  const { dryRun = false } = options;
  await connectDatabase();

  const totalInvoices = await InvoiceModel.countDocuments();

  // Find duplicates
  const dupes = await InvoiceModel.aggregate([
    {
      $group: {
        _id: '$invoiceNumber',
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  const duplicateGroups = dupes.map((d) => ({
    invoiceNumber: d._id,
    count: d.count,
  }));

  if (duplicateGroups.length > 0) {
    console.error(`[Invoice Integrity] Found ${duplicateGroups.length} duplicate invoice numbers in database!`);
    throw new Error(`Cannot safely enforce unique index: duplicates exist: ${JSON.stringify(duplicateGroups)}`);
  }

  if (!dryRun) {
    console.log('[Invoice Integrity] Verifying and building unique index on InvoiceModel...');
    await InvoiceModel.init();
    console.log('✅ Unique index on invoiceNumber verified and active.');
  }

  return {
    totalInvoices,
    duplicateNumbersCount: duplicateGroups.length,
    duplicates: duplicateGroups,
    indexEnsured: !dryRun,
  };
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`[Invoice Index Migration] Checking index & uniqueness... (dry-run: ${isDryRun})`);
  try {
    const res = await auditAndInitInvoiceIndexes({ dryRun: isDryRun });
    console.log('[Invoice Index Migration] Done:', JSON.stringify(res, null, 2));
  } catch (err) {
    console.error('[Invoice Index Migration] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module || (process.argv[1] && process.argv[1].endsWith('migrate-invoices.ts'))) {
  void main();
}
