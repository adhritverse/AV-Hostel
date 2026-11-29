import { connectDatabase, disconnectDatabase } from '../src/database/connection';
import { runCityMigration, rollbackCityMigration } from '../src/database/migrations/city-migration';
import { CityModel } from '../src/database/models/cities/City';

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isRollback = args.includes('--rollback');
  const seedDefaultCities = args.includes('--seed-default-cities');

  console.log(`[City Migration CLI] Starting... Mode: ${isRollback ? 'ROLLBACK' : isDryRun ? 'DRY-RUN' : 'APPLY'}`);
  if (seedDefaultCities) {
    console.log('[City Migration CLI] Explicit Flag Provided: Standard approved city seed enabled.');
  } else {
    console.log('[City Migration CLI] Super Admin Master Control: Automatic default city seeding disabled.');
  }

  try {
    await connectDatabase();

    if (!isDryRun) {
      console.log('[City Migration CLI] Ensuring database indexes on City collection...');
      await CityModel.init();
      console.log('[City Migration CLI] Indexes synced successfully.');
    } else {
      console.log('[City Migration CLI] DRY-RUN MODE: Database writes and index creations are suppressed.');
    }

    if (isRollback) {
      console.log('[City Migration CLI] Executing rollback...');
      const rollbackResult = await rollbackCityMigration();
      console.log('----------------------------------------------------');
      console.log('ROLLBACK REPORT:');
      console.log(`- Properties unlinked:             ${rollbackResult.unlinkedProperties}`);
      console.log(`- Owners unlinked:                 ${rollbackResult.unlinkedOwners}`);
      console.log(`- Unreferenced cities deleted:     ${rollbackResult.deletedUnreferencedCities}`);
      console.log(`- Cities retained (active refs):   ${rollbackResult.retainedCitiesWithNewReferences}`);
      console.log('----------------------------------------------------');
      console.log('[City Migration CLI] Rollback finished successfully.');
    } else {
      console.log(`[City Migration CLI] Executing migration (dryRun=${isDryRun}, seedDefaultCities=${seedDefaultCities})...`);
      const report = await runCityMigration({ dryRun: isDryRun, seedDefaultCities });
      console.log('----------------------------------------------------');
      console.log('MIGRATION REPORT:');
      console.log(`- Total Legacy Property Cities: ${report.scannedProperties}`);
      console.log(`- Total Legacy Owner Cities:    ${report.scannedOwners}`);
      console.log(`- Unique Distinct Cities:       ${report.uniqueCitiesFound}`);
      console.log(`- Master Cities Seeded:         ${report.createdCities}`);
      console.log(`- Existing Master Cities Matched:${report.matchedExistingCities}`);
      console.log(`- Properties Updated with cityId:${report.updatedProperties}`);
      console.log(`- Owners Updated with cityId:    ${report.updatedOwners}`);
      console.log(`- Platform Managers Updated:    ${report.updatedPlatformManagers}`);
      if (report.ambiguousRecords.length > 0) {
        console.warn(`- Ambiguous / Unmatched Records: ${report.ambiguousRecords.length}`);
        console.warn(JSON.stringify(report.ambiguousRecords, null, 2));
      } else {
        console.log('- Ambiguous / Unmatched Records: 0 (Clean match)');
      }
      console.log('----------------------------------------------------');
      console.log(isDryRun ? '[City Migration CLI] Dry-run complete. No data was mutated.' : '[City Migration CLI] Migration applied successfully.');
    }
  } catch (error) {
    console.error('[City Migration CLI] Fatal migration error:', error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
    console.log('[City Migration CLI] Database connection closed.');
  }
}

void main();
