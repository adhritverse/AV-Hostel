/**
 * AV Hostel — Safe Centralized City Data Migration Script
 *
 * Requirements:
 * 1. Audit all existing records containing manually entered city names (Properties, OwnerProfiles, Platform Managers).
 * 2. Identify duplicate city names, normalize casing and whitespace.
 * 3. Seed/ensure default standard cities and insert new cities discovered in existing data.
 * 4. Match existing records with centralized city IDs and update cityId references while preserving city strings.
 * 5. Update Platform Manager scopeIds to centralized city IDs / names gracefully.
 * 6. Generate detailed migration report for ambiguous or unmatched records.
 */

import mongoose, { Types } from 'mongoose';
import { CityModel, ICity, normalizeCityName } from '../models/cities/City';
import { PropertyModel } from '../models/properties/Property';
import { OwnerProfileModel } from '../models/owners/OwnerProfile';
import { UserRoleAssignmentModel } from '../models/access-control/UserRoleAssignment';
import { ROLE_KEYS } from '../../authorization/types';

export interface CityMigrationReport {
  citiesCreated: number;
  propertiesMigrated: number;
  propertiesAmbiguous: number;
  ownerProfilesMigrated: number;
  platformManagersMigrated: number;
  cityCatalog: Array<{ id: string; name: string; state: string }>;
  ambiguousRecords: Array<{ collection: string; recordId: string; rawCity: string; reason: string }>;
  errors: string[];
}

const DEFAULT_INDIAN_CITIES = [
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
];

export async function migrateCityData(actingAdminId?: string): Promise<CityMigrationReport> {
  const report: CityMigrationReport = {
    citiesCreated: 0,
    propertiesMigrated: 0,
    propertiesAmbiguous: 0,
    ownerProfilesMigrated: 0,
    platformManagersMigrated: 0,
    cityCatalog: [],
    ambiguousRecords: [],
    errors: [],
  };

  try {
    const adminObjectId = actingAdminId && Types.ObjectId.isValid(actingAdminId)
      ? new Types.ObjectId(actingAdminId)
      : undefined;

    // 1. Seed standard cities if they don't already exist
    for (const cityData of DEFAULT_INDIAN_CITIES) {
      const norm = normalizeCityName(cityData.name);
      const existing = await CityModel.findOne({
        normalizedName: norm,
        state: cityData.state,
      });

      if (!existing) {
        const created = await CityModel.create({
          name: cityData.name,
          normalizedName: norm,
          state: cityData.state,
          stateCode: cityData.stateCode,
          country: cityData.country,
          countryCode: cityData.countryCode,
          status: 'active',
          createdBy: adminObjectId,
        });
        report.citiesCreated++;
      }
    }

    // 2. Discover cities from Properties collection
    const rawPropertyCities = await PropertyModel.distinct('city');
    for (const rawCity of rawPropertyCities) {
      if (!rawCity || typeof rawCity !== 'string' || !rawCity.trim()) continue;
      const trimmed = rawCity.trim();
      const norm = normalizeCityName(trimmed);

      let cityDoc = await CityModel.findOne({ normalizedName: norm });
      if (!cityDoc) {
        // Create new active city entry
        cityDoc = await CityModel.create({
          name: trimmed.charAt(0).toUpperCase() + trimmed.slice(1),
          normalizedName: norm,
          state: 'Unknown',
          country: 'India',
          countryCode: 'IN',
          status: 'active',
          createdBy: adminObjectId,
        });
        report.citiesCreated++;
      }
    }

    // 3. Discover cities from OwnerProfiles collection
    const rawOwnerCities = await OwnerProfileModel.distinct('contact.city');
    for (const rawCity of rawOwnerCities) {
      if (!rawCity || typeof rawCity !== 'string' || !rawCity.trim()) continue;
      const trimmed = rawCity.trim();
      const norm = normalizeCityName(trimmed);

      let cityDoc = await CityModel.findOne({ normalizedName: norm });
      if (!cityDoc) {
        cityDoc = await CityModel.create({
          name: trimmed.charAt(0).toUpperCase() + trimmed.slice(1),
          normalizedName: norm,
          state: 'Unknown',
          country: 'India',
          countryCode: 'IN',
          status: 'active',
          createdBy: adminObjectId,
        });
        report.citiesCreated++;
      }
    }

    // Load full city catalog in memory for efficient mapping
    const allCities = await CityModel.find();
    const cityByNormMap = new Map<string, ICity>();
    for (const c of allCities) {
      cityByNormMap.set(c.normalizedName, c);
      // Also map common aliases if useful
      if (c.normalizedName === 'bengaluru') cityByNormMap.set('bangalore', c);
      if (c.normalizedName === 'mumbai') cityByNormMap.set('bombay', c);
      if (c.normalizedName === 'chennai') cityByNormMap.set('madras', c);
      if (c.normalizedName === 'kolkata') cityByNormMap.set('calcutta', c);
    }

    // 4. Update Properties with cityId
    const properties = await PropertyModel.find({ cityId: { $exists: false } });
    for (const prop of properties) {
      if (!prop.city || !prop.city.trim()) {
        report.ambiguousRecords.push({
          collection: 'properties',
          recordId: prop._id.toString(),
          rawCity: prop.city || '',
          reason: 'Property missing city name',
        });
        report.propertiesAmbiguous++;
        continue;
      }

      const norm = normalizeCityName(prop.city);
      const matchedCity = cityByNormMap.get(norm);
      if (matchedCity) {
        await PropertyModel.updateOne(
          { _id: prop._id },
          { $set: { cityId: matchedCity._id, city: matchedCity.name } }
        );
        report.propertiesMigrated++;
      } else {
        report.ambiguousRecords.push({
          collection: 'properties',
          recordId: prop._id.toString(),
          rawCity: prop.city,
          reason: 'Could not match property city to catalog',
        });
        report.propertiesAmbiguous++;
      }
    }

    // 5. Update OwnerProfiles with cityId
    const owners = await OwnerProfileModel.find({ 'contact.city': { $exists: true, $ne: null } });
    for (const owner of owners) {
      const rawCity = owner.contact?.city;
      if (!rawCity || !rawCity.trim()) continue;
      const norm = normalizeCityName(rawCity);
      const matchedCity = cityByNormMap.get(norm);
      if (matchedCity) {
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
        report.ownerProfilesMigrated++;
      }
    }

    // 6. Update Platform Manager assignments
    const pmAssignments = await UserRoleAssignmentModel.find({
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
    });

    for (const assignment of pmAssignments) {
      let changed = false;
      const updatedScopes: string[] = [];

      for (const scope of assignment.scopeIds) {
        // If already an ObjectId of a known city, retain it
        if (Types.ObjectId.isValid(scope) && allCities.some((c) => c._id.toString() === scope)) {
          updatedScopes.push(scope);
          continue;
        }

        // Match string city name
        const norm = normalizeCityName(scope);
        const matched = cityByNormMap.get(norm);
        if (matched) {
          // Store both or canonical ID / name depending on lookup
          updatedScopes.push(matched._id.toString());
          changed = true;
        } else {
          updatedScopes.push(scope);
        }
      }

      if (changed) {
        await UserRoleAssignmentModel.updateOne(
          { _id: assignment._id },
          { $set: { scopeIds: Array.from(new Set(updatedScopes)) } }
        );
        report.platformManagersMigrated++;
      }
    }

    // Build summary catalog
    report.cityCatalog = allCities.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      state: c.state,
    }));

  } catch (err: any) {
    report.errors.push(err.message || String(err));
  }

  return report;
}
