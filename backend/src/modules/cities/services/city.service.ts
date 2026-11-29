import mongoose, { FilterQuery } from 'mongoose';
import { CityModel, ICity, normalizeCityName, CityStatus } from '../../../database/models/cities/City';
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
    const filter: FilterQuery<ICity> = { status: 'active' };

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
    const filter: FilterQuery<ICity> = {};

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
   */
  public static async createCity(
    dto: CreateCityDto,
    actingUserId?: string
  ): Promise<ICity> {
    const norm = normalizeCityName(dto.name);

    // Prevent duplicate city records (normalizedName + state)
    const existing = await CityModel.findOne({
      normalizedName: norm,
      state: new RegExp(`^${dto.state.trim()}$`, 'i'),
    });

    if (existing) {
      throw new CityDuplicateError(
        `City '${dto.name}' in state '${dto.state}' already exists.`
      );
    }

    const createdBy = actingUserId && mongoose.Types.ObjectId.isValid(actingUserId)
      ? new mongoose.Types.ObjectId(actingUserId)
      : undefined;

    const city = await CityModel.create({
      name: dto.name.trim(),
      normalizedName: norm,
      state: dto.state.trim(),
      stateCode: dto.stateCode?.trim().toUpperCase(),
      country: dto.country?.trim() || 'India',
      countryCode: dto.countryCode?.trim().toUpperCase() || 'IN',
      status: dto.status || 'active',
      createdBy,
    });

    return city;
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

    if (dto.name || dto.state) {
      const newName = dto.name ? dto.name.trim() : city.name;
      const newState = dto.state ? dto.state.trim() : city.state;
      const newNorm = normalizeCityName(newName);

      // Check duplicate with different ID
      const duplicate = await CityModel.findOne({
        _id: { $ne: city._id },
        normalizedName: newNorm,
        state: new RegExp(`^${newState}$`, 'i'),
      });

      if (duplicate) {
        throw new CityDuplicateError(
          `City '${newName}' in state '${newState}' already exists.`
        );
      }

      city.name = newName;
      city.normalizedName = newNorm;
      city.state = newState;
    }

    if (dto.stateCode !== undefined) city.stateCode = dto.stateCode.trim().toUpperCase();
    if (dto.country !== undefined) city.country = dto.country.trim();
    if (dto.countryCode !== undefined) city.countryCode = dto.countryCode.trim().toUpperCase();
    if (dto.status !== undefined) city.status = dto.status;

    if (actingUserId && mongoose.Types.ObjectId.isValid(actingUserId)) {
      city.updatedBy = new mongoose.Types.ObjectId(actingUserId);
    }

    await city.save();

    // If city name updated, cascade update properties with matching cityId
    if (dto.name) {
      await PropertyModel.updateMany(
        { cityId: city._id },
        { $set: { city: city.name } }
      );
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

    // Check references
    const propCount = await PropertyModel.countDocuments({
      $or: [
        { cityId: city._id },
        { city: new RegExp(`^${city.name.trim()}$`, 'i') },
      ],
    });

    if (propCount > 0) {
      throw new CityReferencedError(
        `Cannot delete city '${city.name}' because it is referenced by ${propCount} property records. Deactivate the city instead.`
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
