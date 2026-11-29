import mongoose from 'mongoose';
import {
  CityModel,
  ICity,
  normalizeCityName,
  normalizeLocationString,
  CityStatus,
} from '../../../database/models/cities/City';
import { PropertyModel } from '../../../database/models/properties/Property';
import { UserRoleAssignmentModel } from '../../../database/models/access-control/UserRoleAssignment';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { ROLE_KEYS } from '../../../authorization/types';
import {
  CityQueryDto,
  CreateCityDto,
  UpdateCityDto,
} from '../validation/city.validation';

export class CityDuplicateError extends Error {
  constructor(message = 'A city with this name and state already exists.') {
    super(message);
    this.name = 'CityDuplicateError';
  }
}

export class CityNotFoundError extends Error {
  constructor(message = 'City not found.') {
    super(message);
    this.name = 'CityNotFoundError';
  }
}

export class CityReferencedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CityReferencedError';
  }
}

export interface CityWithCounts {
  id: string;
  name: string;
  normalizedName: string;
  state: string;
  stateCode?: string;
  country: string;
  countryCode?: string;
  status: CityStatus;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: { id: string; email?: string; displayName?: string } | null;
  updatedBy?: { id: string; email?: string; displayName?: string } | null;
  propertyCount: number;
  platformManagerCount: number;
}

export class CityService {
  /**
   * List active cities for public or authenticated form dropdowns.
   */
  public static async listActiveCities(query: CityQueryDto): Promise<{
    cities: ICity[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const filter: Record<string, any> = { status: 'active' };

    if (query.search) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: searchRegex }, { state: searchRegex }];
    }

    if (query.state) {
      filter.state = new RegExp(`^${query.state.trim()}$`, 'i');
    }

    if (query.country) {
      filter.country = new RegExp(`^${query.country.trim()}$`, 'i');
    }

    const page = query.page || 1;
    const limit = query.limit || 100;
    const skip = (page - 1) * limit;

    const [cities, total] = await Promise.all([
      CityModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
      CityModel.countDocuments(filter),
    ]);

    return {
      cities,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Super Admin: List all cities (with counts for properties and platform managers).
   */
  public static async listAdminCities(query: CityQueryDto): Promise<{
    cities: CityWithCounts[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const filter: Record<string, any> = {};

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }

    if (query.search) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: searchRegex }, { state: searchRegex }];
    }

    if (query.state) {
      filter.state = new RegExp(`^${query.state.trim()}$`, 'i');
    }

    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const [cityDocs, total] = await Promise.all([
      CityModel.find(filter)
        .populate('createdBy', 'email displayName')
        .populate('updatedBy', 'email displayName')
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit),
      CityModel.countDocuments(filter),
    ]);

    // For each city, compute associated property count and PM assignment count
    const citiesWithCounts: CityWithCounts[] = await Promise.all(
      cityDocs.map(async (c) => {
        const cityIdStr = c._id.toString();
        const cityName = c.name;

        // Properties matching either cityId or city name
        const propertyCount = await PropertyModel.countDocuments({
          $or: [
            { cityId: c._id },
            { city: new RegExp(`^${cityName.trim()}$`, 'i') },
          ],
        });

        // Platform Managers assigned to this city (either by ID or name)
        const platformManagerCount = await UserRoleAssignmentModel.countDocuments({
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          scopeType: 'assigned_city',
          scopeIds: { $in: [cityIdStr, cityName, c.normalizedName] },
        });

        const createdByUser = c.createdBy as any;
        const updatedByUser = c.updatedBy as any;

        return {
          id: cityIdStr,
          name: c.name,
          normalizedName: c.normalizedName,
          state: c.state,
          stateCode: c.stateCode,
          country: c.country,
          countryCode: c.countryCode,
          status: c.status,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          createdBy: createdByUser
            ? {
                id: createdByUser._id?.toString() || createdByUser.toString(),
                email: createdByUser.email,
                displayName: createdByUser.displayName,
              }
            : null,
          updatedBy: updatedByUser
            ? {
                id: updatedByUser._id?.toString() || updatedByUser.toString(),
                email: updatedByUser.email,
                displayName: updatedByUser.displayName,
              }
            : null,
          propertyCount,
          platformManagerCount,
        };
      })
    );

    return {
      cities: citiesWithCounts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Super Admin: Create a new city.
   * Catches MongoDB duplicate key (E11000) under race conditions.
   */
  public static async createCity(
    dto: CreateCityDto,
    actingUserId?: string
  ): Promise<ICity> {
    const normName = normalizeLocationString(dto.name);
    const normState = normalizeLocationString(dto.state);
    const normCountry = normalizeLocationString(dto.country || 'India');

    // Prevent duplicate city records (normalizedName + normalizedState + normalizedCountry)
    const existing = await CityModel.findOne({
      normalizedName: normName,
      $and: [
        {
          $or: [
            { normalizedState: normState },
            { state: new RegExp(`^${dto.state.trim()}$`, 'i') },
          ],
        },
        {
          $or: [
            { normalizedCountry: normCountry },
            { country: new RegExp(`^${(dto.country || 'India').trim()}$`, 'i') },
          ],
        },
      ],
    });

    if (existing) {
      throw new CityDuplicateError(
        `City '${dto.name}' in state '${dto.state}' already exists.`
      );
    }

    const createdBy = actingUserId && mongoose.Types.ObjectId.isValid(actingUserId)
      ? new mongoose.Types.ObjectId(actingUserId)
      : undefined;

    try {
      const city = await CityModel.create({
        name: dto.name.trim(),
        normalizedName: normName,
        state: dto.state.trim(),
        normalizedState: normState,
        stateCode: dto.stateCode?.trim().toUpperCase(),
        country: dto.country?.trim() || 'India',
        normalizedCountry: normCountry,
        countryCode: dto.countryCode?.trim().toUpperCase() || 'IN',
        status: dto.status || 'active',
        createdBy,
      });

      return city;
    } catch (err: any) {
      if (err.code === 11000 || err.name === 'MongoServerError') {
        throw new CityDuplicateError(
          `City '${dto.name}' in state '${dto.state}' already exists.`
        );
      }
      throw err;
    }
  }

  /**
   * Super Admin: Edit an existing city.
   */
  public static async updateCity(
    cityId: string,
    dto: UpdateCityDto,
    actingUserId?: string
  ): Promise<ICity> {
    const city = await CityModel.findById(cityId);
    if (!city) {
      throw new CityNotFoundError();
    }

    if (dto.name || dto.state || dto.country) {
      const newName = dto.name ? dto.name.trim() : city.name;
      const newState = dto.state ? dto.state.trim() : city.state;
      const newCountry = dto.country ? dto.country.trim() : city.country;

      const newNormName = normalizeLocationString(newName);
      const newNormState = normalizeLocationString(newState);
      const newNormCountry = normalizeLocationString(newCountry);

      // Check duplicate with different ID
      const duplicate = await CityModel.findOne({
        _id: { $ne: city._id },
        normalizedName: newNormName,
        $and: [
          {
            $or: [
              { normalizedState: newNormState },
              { state: new RegExp(`^${newState}$`, 'i') },
            ],
          },
          {
            $or: [
              { normalizedCountry: newNormCountry },
              { country: new RegExp(`^${newCountry}$`, 'i') },
            ],
          },
        ],
      });

      if (duplicate) {
        throw new CityDuplicateError(
          `City '${newName}' in state '${newState}' already exists.`
        );
      }

      city.name = newName;
      city.normalizedName = newNormName;
      city.state = newState;
      city.normalizedState = newNormState;
      city.country = newCountry;
      city.normalizedCountry = newNormCountry;
    }

    if (dto.stateCode !== undefined) city.stateCode = dto.stateCode.trim().toUpperCase();
    if (dto.countryCode !== undefined) city.countryCode = dto.countryCode.trim().toUpperCase();
    if (dto.status !== undefined) city.status = dto.status;

    if (actingUserId && mongoose.Types.ObjectId.isValid(actingUserId)) {
      city.updatedBy = new mongoose.Types.ObjectId(actingUserId);
    }

    try {
      await city.save();
    } catch (err: any) {
      if (err.code === 11000 || err.name === 'MongoServerError') {
        throw new CityDuplicateError(
          `City '${city.name}' in state '${city.state}' already exists.`
        );
      }
      throw err;
    }

    // If city name updated, cascade update properties and owner profiles with matching cityId
    if (dto.name) {
      await Promise.all([
        PropertyModel.updateMany(
          { cityId: city._id },
          { $set: { city: city.name } }
        ),
        OwnerProfileModel.updateMany(
          { 'contact.cityId': city._id },
          { $set: { 'contact.city': city.name } }
        ),
      ]);
    }

    return city;
  }

  /**
   * Super Admin: Activate or deactivate a city.
   */
  public static async updateCityStatus(
    cityId: string,
    status: CityStatus,
    actingUserId?: string
  ): Promise<ICity> {
    const city = await CityModel.findById(cityId);
    if (!city) {
      throw new CityNotFoundError();
    }

    city.status = status;
    if (actingUserId && mongoose.Types.ObjectId.isValid(actingUserId)) {
      city.updatedBy = new mongoose.Types.ObjectId(actingUserId);
    }

    await city.save();
    return city;
  }

  /**
   * Super Admin: Check if city is referenced by properties or platform managers before deletion.
   */
  public static async deleteCity(cityId: string): Promise<void> {
    const city = await CityModel.findById(cityId);
    if (!city) {
      throw new CityNotFoundError();
    }

    // Check references across properties and owner profiles
    const propCount = await PropertyModel.countDocuments({
      $or: [
        { cityId: city._id },
        { city: new RegExp(`^${city.name.trim()}$`, 'i') },
      ],
    });

    if (propCount > 0) {
      throw new CityReferencedError(
        `Cannot delete city '${city.name}' because it is referenced by ${propCount} property record(s). Deactivate the city instead.`
      );
    }

    const ownerCount = await OwnerProfileModel.countDocuments({
      $or: [
        { 'contact.cityId': city._id },
        { 'contact.city': new RegExp(`^${city.name.trim()}$`, 'i') },
      ],
    });

    if (ownerCount > 0) {
      throw new CityReferencedError(
        `Cannot delete city '${city.name}' because it is referenced by ${ownerCount} owner profile(s). Deactivate the city instead.`
      );
    }

    const pmCount = await UserRoleAssignmentModel.countDocuments({
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
      scopeIds: { $in: [city._id.toString(), city.name, city.normalizedName] },
    });

    if (pmCount > 0) {
      throw new CityReferencedError(
        `Cannot delete city '${city.name}' because it is assigned to ${pmCount} Platform Manager(s). Deactivate the city instead.`
      );
    }

    await CityModel.findByIdAndDelete(cityId);
  }

  /**
   * Get city by ID or normalized name.
   */
  public static async getCityById(cityId: string): Promise<ICity | null> {
    if (mongoose.Types.ObjectId.isValid(cityId)) {
      return CityModel.findById(cityId);
    }
    return CityModel.findOne({ normalizedName: normalizeCityName(cityId) });
  }
}
