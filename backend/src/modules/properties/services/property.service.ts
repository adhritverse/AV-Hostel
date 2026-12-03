import { Types } from 'mongoose';
import { config } from '../../../config';
import {
  PropertyModel,
  IProperty,
  PropertyMediaCategory,
} from '../../../database/models/properties/Property';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { SanitizedProperty, PaginationInfo } from '../types';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  AddPropertyMediaDto,
} from '../validation/property.validation';
import {
  generateUploadSignature,
  UploadSignatureResult,
} from '../../../services/cloudinary.service';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';
import { BuildingModel } from '../../../database/models/inventory/Building';
import { FloorModel } from '../../../database/models/inventory/Floor';
import { RoomModel } from '../../../database/models/inventory/Room';
import { BedModel } from '../../../database/models/inventory/Bed';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { CityModel, ICity } from '../../../database/models/cities/City';
import {
  OwnerProfileModel,
  OwnerVerificationStatus,
} from '../../../database/models/owners/OwnerProfile';
import { buildCitiesRegex, isCityInAssignedScope } from '../../../shared/city-scope.utils';

export class PropertyNotFoundError extends Error {
  constructor(message = 'Property not found.') {
    super(message);
    this.name = 'PropertyNotFoundError';
  }
}

export class UnauthorizedPropertyAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this property.') {
    super(message);
    this.name = 'UnauthorizedPropertyAccessError';
  }
}

export class InvalidPropertyWorkflowStateError extends Error {
  constructor(message = 'Invalid property workflow state for submission.') {
    super(message);
    this.name = 'InvalidPropertyWorkflowStateError';
  }
}

export class OwnerKycNotVerifiedError extends Error {
  public readonly kycStatus: OwnerVerificationStatus | 'missing';

  constructor(
    kycStatus: OwnerVerificationStatus | 'missing',
    message?: string
  ) {
    super(
      message ||
        (kycStatus === 'missing'
          ? 'Owner KYC profile is missing. Complete and verify Owner KYC before proceeding.'
          : `Owner KYC verification is required (current status: ${kycStatus}).`)
    );
    this.name = 'OwnerKycNotVerifiedError';
    this.kycStatus = kycStatus;
  }
}

export class MediaNotFoundError extends Error {
  constructor(message = 'Property media reference not found.') {
    super(message);
    this.name = 'MediaNotFoundError';
  }
}

export class PropertyHasActiveDependenciesError extends Error {
  constructor(message = 'Cannot delete property while active bookings or tenants exist.') {
    super(message);
    this.name = 'PropertyHasActiveDependenciesError';
  }
}

export class InvalidAssetReferenceError extends Error {
  constructor(message = 'Invalid asset reference: assetId does not match the authorized property media path.') {
    super(message);
    this.name = 'InvalidAssetReferenceError';
  }
}

/**
 * Escapes special regex characters for safe use in MongoDB regex search.
 */
function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

/**
 * Transforms an arbitrary string into a URL-friendly slug.
 */
export function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric with -
    .replace(/^-+|-+$/g, '') // Trim leading and trailing hyphens
    .replace(/--+/g, '-'); // Collapse multiple hyphens
}

export function sanitizeProperty(doc: IProperty): SanitizedProperty {
  return {
    id: doc._id?.toString() || '',
    ownerId: doc.ownerId ? doc.ownerId.toString() : '',
    name: doc.name || '',
    slug: doc.slug || '',
    address: doc.address || '',
    locality: doc.locality || '',
    city: doc.city || '',
    geo:
      doc.geo && Array.isArray(doc.geo.coordinates) && doc.geo.coordinates.length >= 2
        ? { type: doc.geo.type || 'Point', coordinates: [doc.geo.coordinates[0], doc.geo.coordinates[1]] }
        : undefined,
    propertyType: doc.propertyType,
    genderCategory: doc.genderCategory,
    description: doc.description || undefined,
    rules: doc.rules || [],
    amenities: doc.amenities || [],
    media: (doc.media || []).map((m) => {
      const cloudName = config.cloudinaryCloudName || 'rbxeal7i';
      const fullUrl = m.assetId.startsWith('http')
        ? m.assetId
        : `https://res.cloudinary.com/${cloudName}/image/upload/${m.assetId}`;
      return {
        id: m._id ? m._id.toString() : undefined,
        assetId: m.assetId,
        url: fullUrl,
        category: m.category,
        caption: m.caption,
        isCover: m.isCover,
        uploadedAt: m.uploadedAt,
      };
    }),
    status: doc.status,
    verificationStatus: doc.verificationStatus,
    submittedAt: doc.submittedAt,
    publishedAt: doc.publishedAt,
    verificationDecision:
      doc.verificationDecision && doc.verificationDecision.decision
        ? {
            decision: doc.verificationDecision.decision,
            reason: doc.verificationDecision.reason,
            decidedBy: doc.verificationDecision.decidedBy ? doc.verificationDecision.decidedBy.toString() : '',
            decidedAt: doc.verificationDecision.decidedAt,
          }
        : undefined,
    verificationHistory: (doc.verificationHistory || []).map((h) => ({
      status: h.status,
      decision: h.decision,
      reason: h.reason,
      actorId: h.actorId ? h.actorId.toString() : '',
      occurredAt: h.occurredAt,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class PropertyService {
  /**
   * Generates a collision-resistant unique slug based on property name and city.
   */
  public static async generateUniqueSlug(name: string, city: string): Promise<string> {
    const baseSlug = slugify(`${name}-${city}`);
    let candidate = baseSlug || 'property';
    let counter = 1;

    while (await PropertyModel.exists({ slug: candidate })) {
      counter++;
      candidate = `${baseSlug}-${counter}`;
    }

    return candidate;
  }

  /**
   * Create a new property draft under the authenticated Owner's identity (SRS §4.4, §7.4).
   */
  public static async createProperty(
    ownerUserId: string,
    dto: CreatePropertyDto
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(ownerUserId)) {
      throw new Error('Invalid owner user ID.');
    }

    let cityId: Types.ObjectId | undefined = undefined;
    let canonicalCityName = dto.city.trim();

    if (dto.cityId && Types.ObjectId.isValid(dto.cityId)) {
      const cityDoc = await CityModel.findById(dto.cityId);
      if (cityDoc) {
        if (cityDoc.status !== 'active') {
          throw new Error(`Cannot associate property with deactivated city '${cityDoc.name}'.`);
        }
        cityId = cityDoc._id as Types.ObjectId;
        canonicalCityName = cityDoc.name;
      }
    }

    if (!cityId) {
      const cityDoc = await CityModel.findOne({
        $or: [
          { normalizedName: dto.city.trim().toLowerCase() },
          { name: new RegExp(`^${dto.city.trim()}$`, 'i') },
        ],
      });
      if (cityDoc) {
        if (cityDoc.status !== 'active') {
          throw new Error(`Cannot associate property with deactivated city '${cityDoc.name}'.`);
        }
        cityId = cityDoc._id as Types.ObjectId;
        canonicalCityName = cityDoc.name;
      }
    }

    const slug = await this.generateUniqueSlug(dto.name, canonicalCityName);

    const property = await PropertyModel.create({
      ownerId: new Types.ObjectId(ownerUserId),
      name: dto.name.trim(),
      slug,
      address: dto.address.trim(),
      locality: dto.locality.trim(),
      city: canonicalCityName,
      cityId,
      geo: dto.geo ? { type: 'Point', coordinates: dto.geo.coordinates } : undefined,
      propertyType: dto.propertyType || 'hostel',
      genderCategory: dto.genderCategory || 'coed',
      description: dto.description?.trim(),
      rules: dto.rules || [],
      amenities: dto.amenities || [],
      status: 'draft',
      verificationStatus: 'unverified',
    });

    return sanitizeProperty(property);
  }

  /**
   * List properties visible to the authenticated user adhering strictly to scope isolation (SRS §5.3, §7.4).
   */
  public static async listProperties(
    userContext: UserAuthorizationContext,
    query: PropertyQueryDto
  ): Promise<{ properties: SanitizedProperty[]; pagination: PaginationInfo }> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, unknown> = {
      isDeleted: { $ne: true },
    };

    // 1. Scope isolation
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      // Owner strictly sees only properties they own
      if (!Types.ObjectId.isValid(userContext.internalUserId)) {
        return {
          properties: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }
      mongoFilter.ownerId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Super Admin with platform_all scope can view all properties
      // No filter restriction
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      // Platform Manager supports assigned_city or assigned_property scope
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        const assignedPropIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        if (assignedPropIds.length === 0) {
          return {
            properties: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        mongoFilter._id = { $in: assignedPropIds };
      } else if (scopeType !== 'platform_all' && scopeIds.length > 0) {
        // assigned_city scope
        const cityRegex = buildCitiesRegex(scopeIds);
        if (cityRegex) {
          mongoFilter.city = cityRegex;
        }
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      // Property Manager / Warden with assigned_property scope (SRS §2.1, §5.1, §7.4)
      const assignedPropIds = (userContext.activeRoleAssignment?.scopeIds || [])
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (assignedPropIds.length === 0) {
        return {
          properties: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }
      mongoFilter._id = { $in: assignedPropIds };
    } else {
      // Other roles have no listing authority through this endpoint
      return {
        properties: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    // 2. Query filters
    if (query.status) {
      mongoFilter.status = query.status;
    }

    if (query.verificationStatus) {
      mongoFilter.verificationStatus = query.verificationStatus;
    }

    if (query.createdFrom || query.createdTo) {
      const dateFilter: Record<string, Date> = {};
      if (query.createdFrom) {
        const fromDate = new Date(query.createdFrom);
        if (!isNaN(fromDate.getTime())) dateFilter.$gte = fromDate;
      }
      if (query.createdTo) {
        const toDate = new Date(query.createdTo);
        if (!isNaN(toDate.getTime())) dateFilter.$lte = toDate;
      }
      if (Object.keys(dateFilter).length > 0) {
        mongoFilter.createdAt = dateFilter;
      }
    }

    if (query.city) {
      const requestedCity = query.city.trim();
      if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        if (
          !isCityInAssignedScope(
            requestedCity,
            userContext.activeRoleAssignment?.scopeIds,
            userContext.activeRoleAssignment?.scopeType
          )
        ) {
          return {
            properties: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
      }
      const cityFilterRegex = buildCitiesRegex([requestedCity]);
      if (cityFilterRegex) {
        mongoFilter.city = cityFilterRegex;
      }
    }

    if (query.search) {
      const safeSearch = escapeRegex(query.search.trim());
      const searchRegex = new RegExp(safeSearch, 'i');
      mongoFilter.$or = [
        { name: { $regex: searchRegex } },
        { locality: { $regex: searchRegex } },
        { city: { $regex: searchRegex } },
        { address: { $regex: searchRegex } },
      ];
    }

    // 3. Paginated execution
    const [total, docs] = await Promise.all([
      PropertyModel.countDocuments(mongoFilter),
      PropertyModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const totalPages = Math.ceil(total / limit) || 0;

    return {
      properties: docs.map(sanitizeProperty),
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  /**
   * Retrieve details of a single property with ownership and ID guessing mitigation (SRS §5.3, §7.4).
   */
  public static async getPropertyById(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    // Authorization & Scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        // Return 404 to mitigate ID probing / guessing (SRS §5.3)
        throw new PropertyNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        if (!scopeIds.includes(property._id.toString())) {
          throw new PropertyNotFoundError();
        }
      } else {
        if (
          !isCityInAssignedScope(
            property.city,
            scopeIds,
            scopeType
          )
        ) {
          throw new PropertyNotFoundError();
        }
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new PropertyNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed under platform_all
    } else {
      throw new PropertyNotFoundError();
    }

    return sanitizeProperty(property);
  }

  /**
   * Update permitted fields of a property draft (SRS §4.4, §7.4).
   */
  public static async updateProperty(
    propertyId: string,
    dto: UpdatePropertyDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    // Ownership check: only property owner can update property details
    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    // If user is neither owner nor Super Admin, deny
    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new PropertyNotFoundError();
    }

    // Update editable fields
    if (dto.name !== undefined && dto.name.trim() !== property.name) {
      property.name = dto.name.trim();
      // Regenerate unique slug when name changes
      property.slug = await this.generateUniqueSlug(property.name, dto.city || property.city);
    }

    if (dto.address !== undefined) property.address = dto.address.trim();
    if (dto.locality !== undefined) property.locality = dto.locality.trim();
    if (dto.city !== undefined || dto.cityId !== undefined) {
      const candidateCity = dto.city ? dto.city.trim() : property.city;
      let resolvedCityDoc: ICity | null = null;

      if (dto.cityId && Types.ObjectId.isValid(dto.cityId)) {
        resolvedCityDoc = await CityModel.findById(dto.cityId);
      }
      if (!resolvedCityDoc && candidateCity) {
        resolvedCityDoc = await CityModel.findOne({
          $or: [
            { normalizedName: candidateCity.toLowerCase() },
            { name: new RegExp(`^${candidateCity}$`, 'i') },
          ],
        });
      }

      if (resolvedCityDoc) {
        if (resolvedCityDoc.status !== 'active') {
          throw new Error(`Cannot associate property with deactivated city '${resolvedCityDoc.name}'.`);
        }
        property.city = resolvedCityDoc.name;
        property.cityId = resolvedCityDoc._id as Types.ObjectId;
      } else if (dto.city !== undefined) {
        property.city = dto.city.trim();
        if (dto.cityId && Types.ObjectId.isValid(dto.cityId)) {
          property.cityId = new Types.ObjectId(dto.cityId);
        }
      }
    }
    if (dto.geo !== undefined) {
      property.geo = { type: 'Point', coordinates: dto.geo.coordinates };
    }
    if (dto.propertyType !== undefined) property.propertyType = dto.propertyType;
    if (dto.genderCategory !== undefined) property.genderCategory = dto.genderCategory;
    if (dto.description !== undefined) property.description = dto.description.trim();
    if (dto.rules !== undefined) property.rules = dto.rules;
    if (dto.amenities !== undefined) property.amenities = dto.amenities;

    await property.save();
    return sanitizeProperty(property);
  }

  /**
   * Generates short-lived server-signed upload authorization parameters for Cloudinary direct upload (SRS §7.7).
   * Restricts folder paths and access modes based on category:
   * - image -> properties/{propertyId}/images (public)
   * - document -> properties/{propertyId}/documents (authenticated/private)
   */
  public static async generateMediaUploadAuth(
    propertyId: string,
    category: PropertyMediaCategory,
    userContext: UserAuthorizationContext
  ): Promise<UploadSignatureResult> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    // Ownership check: only property owner can request upload signature for their property
    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new PropertyNotFoundError();
    }

    const subfolder = category === 'document' ? 'documents' : 'images';
    const folder = `properties/${propertyId}/${subfolder}`;
    const accessMode = category === 'document' ? 'authenticated' : 'public';

    return generateUploadSignature({
      folder,
      resourceType: 'image', // Cloudinary treats images and PDFs under 'image' resource type (or 'auto')
      accessMode,
    });
  }

  /**
   * Attach a new media reference to an owned property (SRS §7.4, §9).
   */
  public static async addMediaReference(
    propertyId: string,
    dto: AddPropertyMediaDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new PropertyNotFoundError();
    }

    // Asset Path Isolation: assetId must match the designated property folder structure
    // properties/{propertyId}/images/* or properties/{propertyId}/documents/*
    const subfolder = dto.category === 'document' ? 'documents' : 'images';
    const expectedPrefix = `properties/${propertyId}/${subfolder}/`;
    const trimmedAssetId = dto.assetId.trim();

    if (!trimmedAssetId.startsWith(expectedPrefix)) {
      throw new InvalidAssetReferenceError(
        `Asset reference '${trimmedAssetId}' does not belong to authorized path for this property and category (expected prefix: '${expectedPrefix}')`
      );
    }

    // If marked as cover image, reset any existing cover image
    if (dto.isCover) {
      for (const m of property.media) {
        m.isCover = false;
      }
    }

    property.media.push({
      assetId: trimmedAssetId,
      category: dto.category,
      caption: dto.caption?.trim(),
      isCover: dto.isCover ?? false,
      uploadedAt: new Date(),
    });

    await property.save();
    return sanitizeProperty(property);
  }

  /**
   * Remove a media reference from an owned property.
   */
  public static async removeMediaReference(
    propertyId: string,
    mediaId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(propertyId) || !Types.ObjectId.isValid(mediaId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new PropertyNotFoundError();
    }

    const removedMedia = property.media.find(
      (m) => m._id && m._id.toString() === mediaId
    );
    if (!removedMedia) {
      throw new MediaNotFoundError();
    }

    property.media = property.media.filter(
      (m) => !m._id || m._id.toString() !== mediaId
    );

    await property.save();

    await CloudinaryLifecycleService.enqueueAssetCleanup([
      {
        publicId: removedMedia.assetId,
        resourceType: 'image',
        deliveryType: removedMedia.category === 'document' ? 'authenticated' : 'public',
        entityType: 'property_media',
        entityId: property._id.toString(),
        reason: 'property_media_removed',
        requestedBy: userContext.internalUserId,
      },
    ]);

    return sanitizeProperty(property);
  }

  /**
   * Delete a property, archive its inventory, and enqueue exclusive Cloudinary asset cleanup.
   * Does NOT delete owner profile/KYC assets or shared assets.
   */
  public static async deleteProperty(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<{ id: string; cleanupQueuedCount: number; skippedSharedCount: number }> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new UnauthorizedPropertyAccessError(
        'Only the property owner or a Super Admin can delete a property.'
      );
    }

    const [activeBookings, activeTenants] = await Promise.all([
      BookingModel.countDocuments({
        propertyId: property._id,
        status: { $in: ['requested', 'accepted', 'confirmed'] },
      }),
      TenantModel.countDocuments({
        propertyId: property._id,
        status: { $in: ['pending', 'active'] },
        isDeleted: { $ne: true },
      }),
    ]);

    if (activeBookings > 0 || activeTenants > 0) {
      throw new PropertyHasActiveDependenciesError(
        `Cannot delete property with ${activeBookings} active booking(s) and ${activeTenants} active tenant(s).`
      );
    }

    const mediaToCleanup = (property.media || []).map((m) => ({
      publicId: m.assetId,
      resourceType: 'image' as const,
      deliveryType: (m.category === 'document' ? 'authenticated' : 'public') as
        | 'authenticated'
        | 'public',
      entityType: 'property',
      entityId: property._id.toString(),
      reason: 'property_deleted',
      requestedBy: userContext.internalUserId,
    }));

    property.isDeleted = true;
    property.status = 'archived';
    await property.save();

    await Promise.all([
      BuildingModel.updateMany({ propertyId: property._id }, { $set: { isDeleted: true } }),
      FloorModel.updateMany({ propertyId: property._id }, { $set: { isDeleted: true } }),
      RoomModel.updateMany({ propertyId: property._id }, { $set: { isDeleted: true } }),
      BedModel.updateMany({ propertyId: property._id }, { $set: { isDeleted: true } }),
    ]);

    const { queued, skippedShared } = await CloudinaryLifecycleService.enqueueAssetCleanup(
      mediaToCleanup
    );

    return {
      id: property._id.toString(),
      cleanupQueuedCount: queued.length,
      skippedSharedCount: skippedShared.length,
    };
  }

  /**
   * Submit an eligible property for verification (SRS §4.4, §4.7, §7.4).
   * Valid transition: draft (or unverified) -> submitted.
   * If already submitted, returns existing submitted property idempotently without creating duplicate workflow actions.
   */
  public static async submitPropertyForVerification(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedProperty> {
    if (!Types.ObjectId.isValid(propertyId)) {
      throw new PropertyNotFoundError();
    }

    const property = await PropertyModel.findOne({
      _id: new Types.ObjectId(propertyId),
      isDeleted: { $ne: true },
    });

    if (!property) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER &&
      property.ownerId.toString() !== userContext.internalUserId
    ) {
      throw new PropertyNotFoundError();
    }

    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN
    ) {
      throw new PropertyNotFoundError();
    }

    // Check workflow state: SRS §4.7 allows transition from draft / unverified, changes_requested, or rejected to submitted (resubmission)
    if (property.verificationStatus === 'submitted') {
      // Idempotent: already submitted
      return sanitizeProperty(property);
    }

    const permittedSubmitStatuses = ['unverified', 'changes_requested', 'rejected'];
    if (!permittedSubmitStatuses.includes(property.verificationStatus)) {
      throw new InvalidPropertyWorkflowStateError(
        `Property cannot be submitted for verification from current state: ${property.verificationStatus}`
      );
    }

    // Mandatory Owner KYC gate for initial submission and resubmission
    const ownerProfile = await OwnerProfileModel.findOne({ userId: property.ownerId });
    if (!ownerProfile) {
      throw new OwnerKycNotVerifiedError('missing');
    }
    if (ownerProfile.verificationStatus !== 'verified') {
      throw new OwnerKycNotVerifiedError(ownerProfile.verificationStatus);
    }

    const previousStatus = property.verificationStatus;
    property.verificationStatus = 'submitted';
    property.submittedAt = new Date();

    if (!property.verificationHistory) {
      property.verificationHistory = [];
    }

    property.verificationHistory.push({
      status: 'submitted',
      decision: 'submit',
      reason: previousStatus === 'unverified' ? 'Initial verification submission' : 'Resubmission after corrections',
      actorId: new Types.ObjectId(userContext.internalUserId),
      occurredAt: new Date(),
    });

    await property.save();
    return sanitizeProperty(property);
  }
}
