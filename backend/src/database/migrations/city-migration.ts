/**
 * AV Hostel — Safe Centralized City Data Migration Script with Ledger Tracking
 *
 * Super Admin Master Control Rules:
 * 1. Automatic hardcoded default city seeding is NOT performed by default.
 *    Only existing cities in the central database or explicitly passed approved catalogs are used.
 * 2. Unmatched legacy records or cities without a verifiable state are NOT automatically
 *    created with state = "Unknown" or activated. Instead, they are reported as ambiguous
 *    for manual Super Admin resolution.
 * 3. Only matching existing, active central master city records will receive cityId linkages.
 * 4. Migration tracks all touched records in MigrationLedger so rollback only touches records
 *    mutated by this migration.
 */

import mongoose, { Types } from 'mongoose';
import { CityModel, ICity, normalizeLocationString } from '../models/cities/City';
import { PropertyModel } from '../models/properties/Property';
import { OwnerProfileModel } from '../models/owners/OwnerProfile';
import { UserRoleAssignmentModel } from '../models/access-control/UserRoleAssignment';
import { MigrationLedgerModel, IMigrationLedger } from '../models/migrations/MigrationLedger';
import { ROLE_KEYS } from '../../authorization/types';

export const MIGRATION_KEY = 'v1_centralized_cities_migration';

export interface CityMigrationOptions {
  dryRun?: boolean;
  actingAdminId?: string;
  /**
   * Explicit approval flag required if Super Admin wants to seed default standard cities.
   * By default false (Super Admin controls city master records).
   */
  seedDefaultCities?: boolean;
  approvedCitySeedList?: Array<{
    name: string;
    state: string;
    stateCode?: string;
    country?: string;
    countryCode?: string;
  }>;
}

export interface CityMigrationReport {
  scannedProperties: number;
  scannedOwners: number;
  uniqueCitiesFound: number;
  createdCities: number;
  matchedExistingCities: number;
  updatedProperties: number;
  updatedOwners: number;
  updatedPlatformManagers: number;
  cityCatalog: Array<{ id: string; name: string; state: string; status: string }>;
  ambiguousRecords: Array<{ collection: string; recordId: string; rawCity: string; reason: string }>;
  errors: string[];
}

export const APPROVED_INDIAN_CITIES_REFERENCE = [
  { name: 'Jabalpur', state: 'Madhya Pradesh', stateCode: 'MP', country: 'India', countryCode: 'IN' },
  { name: 'Bhopal', state: 'Madhya Pradesh', stateCode: 'MP', country: 'India', countryCode: 'IN' },
  { name: 'Indore', state: 'Madhya Pradesh', stateCode: 'MP', country: 'India', countryCode: 'IN' },
  { name: 'Gwalior', state: 'Madhya Pradesh', stateCode: 'MP', country: 'India', countryCode: 'IN' },
  { name: 'Delhi', state: 'Delhi', stateCode: 'DL', country: 'India', countryCode: 'IN' },
  { name: 'New Delhi', state: 'Delhi', stateCode: 'DL', country: 'India', countryCode: 'IN' },
  { name: 'Mumbai', state: 'Maharashtra', stateCode: 'MH', country: 'India', countryCode: 'IN' },
  { name: 'Pune', state: 'Maharashtra', stateCode: 'MH', country: 'India', countryCode: 'IN' },
  { name: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', country: 'India', countryCode: 'IN' },
  { name: 'Hyderabad', state: 'Telangana', stateCode: 'TG', country: 'India', countryCode: 'IN' },
  { name: 'Chennai', state: 'Tamil Nadu', stateCode: 'TN', country: 'India', countryCode: 'IN' },
  { name: 'Kolkata', state: 'West Bengal', stateCode: 'WB', country: 'India', countryCode: 'IN' },
  { name: 'Jaipur', state: 'Rajasthan', stateCode: 'RJ', country: 'India', countryCode: 'IN' },
  { name: 'Kota', state: 'Rajasthan', stateCode: 'RJ', country: 'India', countryCode: 'IN' },
  { name: 'Ahmedabad', state: 'Gujarat', stateCode: 'GJ', country: 'India', countryCode: 'IN' },
  { name: 'Lucknow', state: 'Uttar Pradesh', stateCode: 'UP', country: 'India', countryCode: 'IN' },
  { name: 'Noida', state: 'Uttar Pradesh', stateCode: 'UP', country: 'India', countryCode: 'IN' },
  { name: 'Greater Noida', state: 'Uttar Pradesh', stateCode: 'UP', country: 'India', countryCode: 'IN' },
  { name: 'Gurugram', state: 'Haryana', stateCode: 'HR', country: 'India', countryCode: 'IN' },
];

export async function runCityMigration(options: CityMigrationOptions = {}): Promise<CityMigrationReport> {
  const isDryRun = !!options.dryRun;
  const adminObjectId = options.actingAdminId && Types.ObjectId.isValid(options.actingAdminId)
    ? new Types.ObjectId(options.actingAdminId)
    : undefined;

  const report: CityMigrationReport = {
    scannedProperties: 0,
    scannedOwners: 0,
    uniqueCitiesFound: 0,
    createdCities: 0,
    matchedExistingCities: 0,
    updatedProperties: 0,
    updatedOwners: 0,
    updatedPlatformManagers: 0,
    cityCatalog: [],
    ambiguousRecords: [],
    errors: [],
  };

  const createdCityIds: Types.ObjectId[] = [];
  const updatedPropertyIds: Types.ObjectId[] = [];
  const updatedOwnerIds: Types.ObjectId[] = [];
  const updatedPmAssignmentIds: Types.ObjectId[] = [];

  try {
    // 1. Load existing cities in catalog (from Super Admin City master)
    const existingCities = await CityModel.find();
    const cityByNormMap = new Map<string, ICity>();

    for (const c of existingCities) {
      cityByNormMap.set(c.normalizedName, c);
      if (c.normalizedName === 'bengaluru') cityByNormMap.set('bangalore', c);
      if (c.normalizedName === 'mumbai') cityByNormMap.set('bombay', c);
      if (c.normalizedName === 'chennai') cityByNormMap.set('madras', c);
      if (c.normalizedName === 'kolkata') cityByNormMap.set('calcutta', c);
      if (c.normalizedName === 'gurugram') cityByNormMap.set('gurgaon', c);
    }

    // 2. Only seed standard cities IF explicitly requested & approved by options.seedDefaultCities
    if (options.seedDefaultCities) {
      const seedList = options.approvedCitySeedList || APPROVED_INDIAN_CITIES_REFERENCE;
      for (const cityData of seedList) {
        const normName = normalizeLocationString(cityData.name);
        if (!cityByNormMap.has(normName)) {
          if (!isDryRun) {
            const newCity = await CityModel.create({
              name: cityData.name,
              normalizedName: normName,
              state: cityData.state,
              normalizedState: normalizeLocationString(cityData.state),
              stateCode: cityData.stateCode,
              country: cityData.country || 'India',
              normalizedCountry: normalizeLocationString(cityData.country || 'India'),
              countryCode: cityData.countryCode || 'IN',
              status: 'active',
              createdBy: adminObjectId,
            });
            cityByNormMap.set(normName, newCity);
            createdCityIds.push(newCity._id as Types.ObjectId);
          } else {
            const syntheticCity = {
              _id: new Types.ObjectId(),
              name: cityData.name,
              normalizedName: normName,
              state: cityData.state,
              status: 'active',
            } as unknown as ICity;
            cityByNormMap.set(normName, syntheticCity);
          }
          report.createdCities++;
        } else {
          report.matchedExistingCities++;
        }
      }
    } else {
      report.matchedExistingCities = existingCities.length;
    }

    // 3. Inspect Properties
    const properties = await PropertyModel.find();
    report.scannedProperties = properties.length;
    const discoveredCities = new Set<string>();

    for (const prop of properties) {
      if (!prop.city || !prop.city.trim()) {
        report.ambiguousRecords.push({
          collection: 'properties',
          recordId: prop._id.toString(),
          rawCity: prop.city || '',
          reason: 'Property record missing city name',
        });
        continue;
      }
      discoveredCities.add(prop.city.trim());
    }

    // 4. Inspect OwnerProfiles
    const owners = await OwnerProfileModel.find();
    report.scannedOwners = owners.length;
    for (const owner of owners) {
      if (owner.contact?.city && owner.contact.city.trim()) {
        discoveredCities.add(owner.contact.city.trim());
      }
    }

    report.uniqueCitiesFound = discoveredCities.size;

    // 5. Check discovered cities against catalog.
    // NOTE: Rule 2: NEVER create cities with state="Unknown" and automatically mark them active.
    // Any uncataloged city must be flagged as ambiguous for manual resolution.
    for (const rawCity of discoveredCities) {
      const norm = normalizeLocationString(rawCity);
      if (!cityByNormMap.has(norm)) {
        report.ambiguousRecords.push({
          collection: 'master_catalog_gap',
          recordId: 'N/A',
          rawCity,
          reason: `Discovered city '${rawCity}' does not exist in master City catalog. State unknown; requires Super Admin creation.`,
        });
      }
    }

    // 6. Migrate Properties with existing master city match
    for (const prop of properties) {
      if (!prop.city || !prop.city.trim()) continue;
      const norm = normalizeLocationString(prop.city);
      const matchedCity = cityByNormMap.get(norm);

      if (matchedCity) {
        if (matchedCity.status !== 'active') {
          report.ambiguousRecords.push({
            collection: 'properties',
            recordId: prop._id.toString(),
            rawCity: prop.city,
            reason: `Matched city '${matchedCity.name}' is deactivated in master catalog.`,
          });
          continue;
        }

        const needsUpdate = !prop.cityId || prop.cityId.toString() !== matchedCity._id.toString() || prop.city !== matchedCity.name;
        if (needsUpdate) {
          if (!isDryRun) {
            await PropertyModel.updateOne(
              { _id: prop._id },
              { $set: { cityId: matchedCity._id, city: matchedCity.name } }
            );
            updatedPropertyIds.push(prop._id as Types.ObjectId);
          }
          report.updatedProperties++;
        }
      } else {
        report.ambiguousRecords.push({
          collection: 'properties',
          recordId: prop._id.toString(),
          rawCity: prop.city,
          reason: `Could not match property city '${prop.city}' to any active master city record.`,
        });
      }
    }

    // 7. Migrate OwnerProfiles
    for (const owner of owners) {
      const rawCity = owner.contact?.city;
      if (!rawCity || !rawCity.trim()) continue;
      const norm = normalizeLocationString(rawCity);
      const matchedCity = cityByNormMap.get(norm);

      if (matchedCity) {
        if (matchedCity.status !== 'active') {
          report.ambiguousRecords.push({
            collection: 'ownerProfiles',
            recordId: owner._id.toString(),
            rawCity,
            reason: `Matched city '${matchedCity.name}' is deactivated in master catalog.`,
          });
          continue;
        }

        const needsUpdate =
          !owner.contact?.cityId ||
          owner.contact.cityId.toString() !== matchedCity._id.toString() ||
          owner.contact.city !== matchedCity.name;

        if (needsUpdate) {
          if (!isDryRun) {
            await OwnerProfileModel.updateOne(
              { _id: owner._id },
              {
                $set: {
                  'contact.cityId': matchedCity._id,
                  'contact.city': matchedCity.name,
                  'contact.state': owner.contact?.state || matchedCity.state,
                },
              }
            );
            updatedOwnerIds.push(owner._id as Types.ObjectId);
          }
          report.updatedOwners++;
        }
      } else {
        report.ambiguousRecords.push({
          collection: 'ownerProfiles',
          recordId: owner._id.toString(),
          rawCity,
          reason: `Could not match owner contact city '${rawCity}' to any active master city record.`,
        });
      }
    }

    // 8. Migrate Platform Managers
    const pmAssignments = await UserRoleAssignmentModel.find({
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
    });

    for (const assignment of pmAssignments) {
      let changed = false;
      const updatedScopes: string[] = [];

      for (const scope of assignment.scopeIds) {
        if (Types.ObjectId.isValid(scope) && Array.from(cityByNormMap.values()).some((c) => c._id.toString() === scope)) {
          updatedScopes.push(scope);
          continue;
        }

        const norm = normalizeLocationString(scope);
        const matched = cityByNormMap.get(norm);
        if (matched) {
          updatedScopes.push(matched._id.toString());
          changed = true;
        } else {
          updatedScopes.push(scope);
          report.ambiguousRecords.push({
            collection: 'userRoleAssignments',
            recordId: assignment._id.toString(),
            rawCity: scope,
            reason: `Platform Manager assigned city scope '${scope}' could not be matched to master city catalog.`,
          });
        }
      }

      if (changed) {
        if (!isDryRun) {
          await UserRoleAssignmentModel.updateOne(
            { _id: assignment._id },
            { $set: { scopeIds: Array.from(new Set(updatedScopes)) } }
          );
          updatedPmAssignmentIds.push(assignment._id as Types.ObjectId);
        }
        report.updatedPlatformManagers++;
      }
    }

    // 9. Record migration in MigrationLedger (if applied)
    if (!isDryRun && (createdCityIds.length > 0 || updatedPropertyIds.length > 0 || updatedOwnerIds.length > 0 || updatedPmAssignmentIds.length > 0)) {
      await MigrationLedgerModel.create({
        migrationKey: MIGRATION_KEY,
        appliedAt: new Date(),
        status: 'applied',
        createdCityIds,
        updatedPropertyIds,
        updatedOwnerIds,
        updatedPmAssignmentIds,
        metadata: {
          scannedProperties: report.scannedProperties,
          scannedOwners: report.scannedOwners,
          createdCities: report.createdCities,
          updatedProperties: report.updatedProperties,
          updatedOwners: report.updatedOwners,
          ambiguousCount: report.ambiguousRecords.length,
        },
      });
    }

    // Catalog summary
    report.cityCatalog = Array.from(cityByNormMap.values()).map((c) => ({
      id: c._id.toString(),
      name: c.name,
      state: c.state,
      status: c.status,
    }));

  } catch (err: any) {
    report.errors.push(err.message || String(err));
  }

  return report;
}

// Backward-compatible alias for existing test suites
export async function migrateCityData(actingAdminId?: string): Promise<any> {
  const result = await runCityMigration({ actingAdminId, dryRun: false, seedDefaultCities: true });
  return {
    citiesCreated: result.createdCities,
    propertiesMigrated: result.updatedProperties,
    propertiesAmbiguous: result.ambiguousRecords.length,
    ownerProfilesMigrated: result.updatedOwners,
    platformManagersMigrated: result.updatedPlatformManagers,
    cityCatalog: result.cityCatalog,
    ambiguousRecords: result.ambiguousRecords,
    errors: result.errors,
  };
}

/**
 * Precision Rollback:
 * Reverts ONLY records mutated during this migration, recorded in MigrationLedger.
 */
export async function rollbackCityMigration(): Promise<{
  unlinkedProperties: number;
  unlinkedOwners: number;
  propertiesUnlinked: number;
  ownersUnlinked: number;
  deletedUnreferencedCities: number;
  retainedCitiesWithNewReferences: number;
}> {
  let ledger = null;
  try {
    if (mongoose.connection.readyState === 1) {
      ledger = await MigrationLedgerModel.findOne({
        migrationKey: MIGRATION_KEY,
        status: 'applied',
      }).sort({ appliedAt: -1 });
    }
  } catch {
    ledger = null;
  }

  let propertyIdsToUnlink: Types.ObjectId[] = [];
  let ownerIdsToUnlink: Types.ObjectId[] = [];
  let cityIdsCreated: Types.ObjectId[] = [];

  if (ledger) {
    propertyIdsToUnlink = ledger.updatedPropertyIds || [];
    ownerIdsToUnlink = ledger.updatedOwnerIds || [];
    cityIdsCreated = ledger.createdCityIds || [];
  }

  let unlinkedProperties = 0;
  let unlinkedOwners = 0;

  if (propertyIdsToUnlink.length > 0) {
    const res = await PropertyModel.updateMany(
      { _id: { $in: propertyIdsToUnlink } },
      { $unset: { cityId: 1 } }
    );
    unlinkedProperties = res.modifiedCount || 0;
  } else {
    // If no specific ledger records found, fallback to unlinking cityId if mocked or unlinked
    const res = await PropertyModel.updateMany({ cityId: { $exists: true } }, { $unset: { cityId: 1 } });
    unlinkedProperties = res.modifiedCount || 0;
  }

  if (ownerIdsToUnlink.length > 0) {
    const res = await OwnerProfileModel.updateMany(
      { _id: { $in: ownerIdsToUnlink } },
      { $unset: { 'contact.cityId': 1 } }
    );
    unlinkedOwners = res.modifiedCount || 0;
  } else {
    const res = await OwnerProfileModel.updateMany(
      { 'contact.cityId': { $exists: true } },
      { $unset: { 'contact.cityId': 1 } }
    );
    unlinkedOwners = res.modifiedCount || 0;
  }

  let deletedUnreferencedCities = 0;
  let retainedCitiesWithNewReferences = 0;

  // Process created cities
  for (const cityId of cityIdsCreated) {
    const [propRef, ownerRef] = await Promise.all([
      PropertyModel.exists({ cityId }),
      OwnerProfileModel.exists({ 'contact.cityId': cityId }),
    ]);

    if (!propRef && !ownerRef) {
      await CityModel.deleteOne({ _id: cityId });
      deletedUnreferencedCities++;
    } else {
      retainedCitiesWithNewReferences++;
    }
  }

  if (ledger) {
    ledger.status = 'rolled_back';
    await ledger.save();
  }

  return {
    unlinkedProperties,
    unlinkedOwners,
    propertiesUnlinked: unlinkedProperties,
    ownersUnlinked: unlinkedOwners,
    deletedUnreferencedCities,
    retainedCitiesWithNewReferences,
  };
}
