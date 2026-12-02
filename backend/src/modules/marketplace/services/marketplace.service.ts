import { Types } from 'mongoose';
import { config } from '../../../config';
import { PropertyModel, IProperty } from '../../../database/models/properties/Property';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { BuildingModel } from '../../../database/models/inventory/Building';
import { FloorModel } from '../../../database/models/inventory/Floor';
import { RoomModel } from '../../../database/models/inventory/Room';
import { BedModel } from '../../../database/models/inventory/Bed';
import {
  MarketplacePropertyCard,
  MarketplaceListResponse,
  MarketplacePropertyDetail,
  MarketplaceRoomDetail,
} from '../types/marketplace.types';
import { MarketplaceQueryDto } from '../validation/marketplace.validation';

export class MarketplacePropertyNotFoundError extends Error {
  constructor(message = 'Property not found or is not available on the marketplace.') {
    super(message);
    this.name = 'MarketplacePropertyNotFoundError';
  }
}

/**
 * Escapes regex special characters to prevent ReDoS / NoSQL injection in text queries.
 */
function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

export class MarketplaceService {
  /**
   * Search, filter, and paginate approved published property listings for public discovery (SRS §6.5, §7.5).
   * Enforces strict publication boundary: status === 'active' AND verificationStatus === 'verified'.
   */
  public static async searchProperties(
    query: MarketplaceQueryDto
  ): Promise<MarketplaceListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    // 1. Authoritative public listing boundary (SRS §4.7, §7.5)
    // Only properties that are active, verified, and not soft-deleted are discoverable
    // (Owner KYC verificationStatus === 'verified' is enforced database-side via $lookup)
    const mongoFilter: Record<string, unknown> = {
      status: 'active',
      verificationStatus: 'verified',
      isDeleted: { $ne: true },
    };

    // 2. Text Search across name, locality, city, address
    if (query.search && query.search.trim()) {
      const safeSearch = escapeRegex(query.search.trim());
      const regex = new RegExp(safeSearch, 'i');
      mongoFilter.$or = [
        { name: { $regex: regex } },
        { locality: { $regex: regex } },
        { city: { $regex: regex } },
        { address: { $regex: regex } },
      ];
    }

    // 3. Location filtering
    if (query.city && query.city.trim()) {
      mongoFilter.city = new RegExp(`^${escapeRegex(query.city.trim())}$`, 'i');
    }

    if (query.locality && query.locality.trim()) {
      mongoFilter.locality = new RegExp(escapeRegex(query.locality.trim()), 'i');
    }

    // 4. Category & Type filtering
    if (query.genderCategory) {
      mongoFilter.genderCategory = query.genderCategory;
    }

    if (query.propertyType) {
      mongoFilter.propertyType = query.propertyType;
    }

    // 5. Amenities filtering
    if (query.amenities && query.amenities.length > 0) {
      mongoFilter.amenities = { $all: query.amenities };
    }

    // 6. Inventory-level filters: availability and price range (SRS §6.5, §7.5)
    // Query BedModel server-side to resolve eligible property IDs via MongoDB index
    if (query.availableOnly || query.minPrice !== undefined || query.maxPrice !== undefined) {
      const bedFilter: Record<string, unknown> = { isDeleted: { $ne: true } };

      if (query.availableOnly) {
        bedFilter.status = 'available';
      }

      if (query.minPrice !== undefined || query.maxPrice !== undefined) {
        const rentFilter: Record<string, unknown> = {};
        if (query.minPrice !== undefined) rentFilter.$gte = query.minPrice;
        if (query.maxPrice !== undefined) rentFilter.$lte = query.maxPrice;
        bedFilter.rentAmountMinor = rentFilter;
      }

      const matchingPropertyIds = await BedModel.distinct('propertyId', bedFilter);
      mongoFilter._id = { $in: matchingPropertyIds };
    }

    // 7. Server-side sorting & paginated retrieval with DB-side Owner KYC eligibility $lookup
    const sortOrder: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;
    const ownerKycStages: any[] = [
      {
        $lookup: {
          from: OwnerProfileModel.collection.name,
          let: { ownerUserId: '$ownerId' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$userId', '$$ownerUserId'] },
                    { $eq: ['$verificationStatus', 'verified'] },
                  ],
                },
              },
            },
            { $project: { _id: 1 } },
          ],
          as: '_verifiedOwnerProfile',
        },
      },
      {
        $match: {
          '_verifiedOwnerProfile.0': { $exists: true },
        },
      },
      {
        $project: {
          _verifiedOwnerProfile: 0,
        },
      },
    ];

    let properties: any[] = [];
    let total = 0;

    if (query.sortBy === 'price') {
      // Execute database aggregation pipeline to calculate minRentAmountMinor before skip & limit
      const pipeline: any[] = [
        { $match: mongoFilter },
        ...ownerKycStages,
        {
          $lookup: {
            from: 'beds',
            let: { propId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$propertyId', '$$propId'] },
                      { $ne: ['$isDeleted', true] },
                    ],
                  },
                },
              },
              { $project: { rentAmountMinor: 1, status: 1 } },
            ],
            as: 'bedsData',
          },
        },
        {
          $addFields: {
            computedMinRent: {
              $ifNull: [{ $min: '$bedsData.rentAmountMinor' }, sortOrder === 1 ? Number.MAX_SAFE_INTEGER : 0],
            },
          },
        },
        {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              { $sort: { computedMinRent: sortOrder, _id: 1 } },
              { $skip: skip },
              { $limit: limit },
            ],
          },
        },
      ];

      const aggResult = await PropertyModel.aggregate(pipeline);
      const facetData = aggResult[0] || { metadata: [], data: [] };
      total = facetData.metadata[0]?.total || 0;
      properties = facetData.data;
    } else {
      let sortOptions: Record<string, 1 | -1> = { createdAt: -1 };
      if (query.sortBy === 'name') {
        sortOptions = { name: sortOrder };
      } else if (query.sortBy === 'createdAt' || query.sortBy === 'newest') {
        sortOptions = { createdAt: sortOrder };
      }

      const pipeline: any[] = [
        { $match: mongoFilter },
        ...ownerKycStages,
        {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              { $sort: sortOptions },
              { $skip: skip },
              { $limit: limit },
            ],
          },
        },
      ];

      const aggResult = await PropertyModel.aggregate(pipeline);
      const facetData = aggResult[0] || { metadata: [], data: [] };
      total = facetData.metadata[0]?.total || 0;
      properties = facetData.data;
    }

    // 8. Batch-fetch bed inventory for paginated properties (avoids N+1 per-property queries)
    const propertyIds = properties.map((p) => p._id);
    const beds = await BedModel.find({
      propertyId: { $in: propertyIds },
      isDeleted: { $ne: true },
    })
      .select('propertyId status rentAmountMinor')
      .lean();

    const bedsByProperty = new Map<string, typeof beds>();
    for (const b of beds) {
      const key = b.propertyId.toString();
      const existing = bedsByProperty.get(key) || [];
      existing.push(b);
      bedsByProperty.set(key, existing);
    }

    // 9. Construct sanitized public listing cards
    const cards: MarketplacePropertyCard[] = properties.map((p) => {
      const pBeds = bedsByProperty.get(p._id.toString()) || [];
      const rentAmounts = pBeds.map((b) => b.rentAmountMinor);
      const availableBeds = pBeds.filter((b) => b.status === 'available').length;

      // Exclude private KYC documents; strictly expose public images only
      const publicImages = (p.media || [])
        .filter((m: any) => m.category === 'image')
        .map((m: any) => {
          const cloudName = config.cloudinaryCloudName || 'rbxeal7i';
          const fullUrl = m.assetId.startsWith('http')
            ? m.assetId
            : `https://res.cloudinary.com/${cloudName}/image/upload/${m.assetId}`;
          return {
            id: m._id ? m._id.toString() : undefined,
            assetId: fullUrl,
            url: fullUrl,
            caption: m.caption,
            isCover: m.isCover,
          };
        });

      return {
        id: p._id.toString(),
        name: p.name,
        slug: p.slug,
        city: p.city,
        locality: p.locality,
        address: p.address,
        geo: p.geo
          ? { type: 'Point', coordinates: [p.geo.coordinates[0], p.geo.coordinates[1]] }
          : undefined,
        propertyType: p.propertyType,
        genderCategory: p.genderCategory,
        description: p.description,
        amenities: p.amenities || [],
        images: publicImages,
        pricing: {
          minRentAmountMinor: rentAmounts.length > 0 ? Math.min(...rentAmounts) : 0,
          maxRentAmountMinor: rentAmounts.length > 0 ? Math.max(...rentAmounts) : 0,
          currency: 'INR',
        },
        availability: {
          totalBeds: pBeds.length,
          availableBeds,
          hasAvailability: availableBeds > 0,
        },
        status: p.status,
        publishedAt: p.publishedAt,
      };
    });

    const totalPages = Math.ceil(total / limit) || 0;

    return {
      properties: cards,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };

  }

  /**
   * Retrieve approved property details by slug for public display (SRS §6.5, §7.5).
   * Enforces 404 for unverified, draft, suspended, archived, or soft-deleted properties.
   */
  public static async getPropertyBySlug(slug: string): Promise<MarketplacePropertyDetail> {
    const cleanSlug = slug.toLowerCase().trim();

    const property = await PropertyModel.findOne({
      slug: cleanSlug,
      status: 'active',
      verificationStatus: 'verified',
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new MarketplacePropertyNotFoundError();
    }

    const isOwnerKycVerified = await OwnerProfileModel.exists({
      userId: property.ownerId,
      verificationStatus: 'verified',
    });
    if (!isOwnerKycVerified) {
      throw new MarketplacePropertyNotFoundError();
    }

    // Query inventory models
    const [buildings, floors, rooms, beds] = await Promise.all([
      BuildingModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      FloorModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      RoomModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      BedModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
    ]);

    // Public images only (documents are strictly excluded)
    const publicImages = (property.media || [])
      .filter((m) => m.category === 'image')
      .map((m) => {
        const cloudName = config.cloudinaryCloudName || 'rbxeal7i';
        const fullUrl = m.assetId.startsWith('http')
          ? m.assetId
          : `https://res.cloudinary.com/${cloudName}/image/upload/${m.assetId}`;
        return {
          id: m._id ? m._id.toString() : undefined,
          assetId: fullUrl,
          url: fullUrl,
          caption: m.caption,
          isCover: m.isCover,
        };
      });

    // Group beds by room
    const roomConfigs: MarketplaceRoomDetail[] = rooms.map((room) => {
      const roomBeds = beds.filter((b) => b.roomId.toString() === room._id.toString());
      const rentAmounts = roomBeds.map((b) => b.rentAmountMinor);
      const depositAmounts = roomBeds.map((b) => b.depositAmountMinor);
      const availableBeds = roomBeds.filter((b) => b.status === 'available').length;

      return {
        roomId: room._id.toString(),
        roomNumber: room.roomNumber,
        sharingType: room.sharingType,
        capacity: room.capacity,
        amenities: room.amenities || [],
        totalBeds: roomBeds.length,
        availableBeds,
        rentAmountMinor: rentAmounts.length > 0 ? Math.min(...rentAmounts) : 0,
        depositAmountMinor: depositAmounts.length > 0 ? Math.min(...depositAmounts) : 0,
        beds: roomBeds.map((b) => ({
          id: b._id.toString(),
          bedCode: b.bedCode,
          status: b.status,
          rentAmountMinor: b.rentAmountMinor,
          depositAmountMinor: b.depositAmountMinor,
        })),
      };
    });

    const allRents = beds.map((b) => b.rentAmountMinor);
    const totalAvailableBeds = beds.filter((b) => b.status === 'available').length;

    return {
      id: property._id.toString(),
      name: property.name,
      slug: property.slug,
      address: property.address,
      locality: property.locality,
      city: property.city,
      geo: property.geo
        ? { type: 'Point', coordinates: [property.geo.coordinates[0], property.geo.coordinates[1]] }
        : undefined,
      propertyType: property.propertyType,
      genderCategory: property.genderCategory,
      description: property.description,
      rules: property.rules || [],
      amenities: property.amenities || [],
      images: publicImages,
      pricing: {
        minRentAmountMinor: allRents.length > 0 ? Math.min(...allRents) : 0,
        maxRentAmountMinor: allRents.length > 0 ? Math.max(...allRents) : 0,
        currency: 'INR',
      },
      availability: {
        totalBeds: beds.length,
        availableBeds: totalAvailableBeds,
        hasAvailability: totalAvailableBeds > 0,
      },
      inventorySummary: {
        totalBuildings: buildings.length,
        totalFloors: floors.length,
        totalRooms: rooms.length,
        totalBeds: beds.length,
        roomConfigurations: roomConfigs,
      },
      publishedAt: property.publishedAt,
    };
  }
}
