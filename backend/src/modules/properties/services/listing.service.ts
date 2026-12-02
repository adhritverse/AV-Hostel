import { Types } from 'mongoose';
import {
  PropertyModel,
  IProperty,
} from '../../../database/models/properties/Property';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { BuildingModel } from '../../../database/models/inventory/Building';
import { FloorModel } from '../../../database/models/inventory/Floor';
import { RoomModel } from '../../../database/models/inventory/Room';
import { BedModel } from '../../../database/models/inventory/Bed';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  SanitizedProperty,
  ListingReadinessStatus,
  ListingReadinessResponse,
  ListingPreviewResponse,
  ListingRoomPreview,
  ListingInventorySummary,
} from '../types';
import {
  PropertyNotFoundError,
  UnauthorizedPropertyAccessError,
  InvalidPropertyWorkflowStateError,
  OwnerKycNotVerifiedError,
  sanitizeProperty,
} from './property.service';
import { withRequiredTransaction } from '../../../database/transaction';

export class PropertyNotReadyError extends Error {
  constructor(message = 'Property is not ready for publishing.') {
    super(message);
    this.name = 'PropertyNotReadyError';
  }
}

export class InvalidListingStateError extends Error {
  constructor(message = 'Invalid listing state transition.') {
    super(message);
    this.name = 'InvalidListingStateError';
  }
}

export class ListingService {
  /**
   * Evaluates authoritative listing readiness for an owned property (SRS §4.4, §6.4, §7.4).
   * Inspects property profile, media, inventory hierarchy, bed pricing, and verification state.
   */
  public static async evaluateReadiness(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<ListingReadinessResponse> {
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

    // Role & Ownership isolation (SRS §5.3)
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PropertyNotFoundError(); // 404 to mitigate ID probing
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed under platform_all
    } else {
      throw new PropertyNotFoundError();
    }

    // 1. Profile completeness check
    const missingFields: string[] = [];
    if (!property.name || !property.name.trim()) missingFields.push('name');
    if (!property.address || !property.address.trim()) missingFields.push('address');
    if (!property.locality || !property.locality.trim()) missingFields.push('locality');
    if (!property.city || !property.city.trim()) missingFields.push('city');
    if (!property.propertyType) missingFields.push('propertyType');
    if (!property.genderCategory) missingFields.push('genderCategory');

    const isProfileComplete = missingFields.length === 0;

    // 2. Media presence check (Images only; documents are private verification artifacts)
    const images = (property.media || []).filter((m) => m.category === 'image');
    const hasImages = images.length > 0;
    const imageCount = images.length;
    const hasCoverImage = images.some((m) => m.isCover === true);

    // 3. Inventory structure check (Authoritative queries to inventory models)
    const [buildings, floors, rooms, beds] = await Promise.all([
      BuildingModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      FloorModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      RoomModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      BedModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
    ]);

    const hasBuildings = buildings.length > 0;
    const hasFloors = floors.length > 0;
    const hasRooms = rooms.length > 0;
    const hasBeds = beds.length > 0;
    const hasPricing =
      hasBeds &&
      beds.some((b) => b.rentAmountMinor > 0) &&
      beds.every((b) => typeof b.rentAmountMinor === 'number' && b.rentAmountMinor >= 0);

    // 4. Verification state check
    const isVerified = property.verificationStatus === 'verified';

    // 4b. Owner KYC verification check
    const ownerProfile = await OwnerProfileModel.findOne({ userId: property.ownerId });
    const ownerProfileExists = Boolean(ownerProfile);
    const kycVerificationStatus = ownerProfile ? ownerProfile.verificationStatus : 'missing';
    const isOwnerKycVerified = ownerProfile?.verificationStatus === 'verified';
    let ownerKycMissingMessage: string | null = null;
    if (!ownerProfileExists) {
      ownerKycMissingMessage =
        'Owner profile is missing. Complete and verify Owner KYC before publishing.';
    } else if (!isOwnerKycVerified) {
      ownerKycMissingMessage = `Owner KYC verification is required before publishing (current status: ${kycVerificationStatus}).`;
    }

    // 5. Build missing requirements list
    const missingRequirements: string[] = [];
    if (!isProfileComplete) {
      missingRequirements.push(
        `Property profile is incomplete (missing: ${missingFields.join(', ')}).`
      );
    }
    if (!hasImages) {
      missingRequirements.push('At least one property image is required for public listing.');
    }
    if (!hasBuildings) {
      missingRequirements.push('At least one building is required in the inventory hierarchy.');
    }
    if (!hasFloors) {
      missingRequirements.push('At least one floor is required in the inventory hierarchy.');
    }
    if (!hasRooms) {
      missingRequirements.push('At least one room is required in the inventory hierarchy.');
    }
    if (!hasBeds) {
      missingRequirements.push('At least one bed is required in the inventory hierarchy.');
    }
    if (hasBeds && !hasPricing) {
      missingRequirements.push('All beds must have valid rent pricing defined.');
    }
    if (ownerKycMissingMessage) {
      missingRequirements.push(ownerKycMissingMessage);
    }

    if (property.verificationStatus !== 'verified') {
      if (property.verificationStatus === 'unverified') {
        missingRequirements.push('Property verification is required before publishing.');
      } else if (
        property.verificationStatus === 'submitted' ||
        property.verificationStatus === 'under_review'
      ) {
        missingRequirements.push('Property verification is currently under review.');
      } else if (property.verificationStatus === 'changes_requested') {
        missingRequirements.push(
          'Changes have been requested by the reviewer before verification can be approved.'
        );
      } else if (property.verificationStatus === 'rejected') {
        missingRequirements.push('Property verification was rejected.');
      }
    }

    // 6. Compute readiness status
    let readinessStatus: ListingReadinessStatus;
    if (property.status === 'active') {
      readinessStatus = 'already_published';
    } else if (property.status === 'inactive' || property.status === 'archived') {
      readinessStatus = 'suspended';
      missingRequirements.push('Property is currently suspended or archived.');
    } else if (
      property.verificationStatus === 'submitted' ||
      property.verificationStatus === 'under_review'
    ) {
      readinessStatus = 'awaiting_verification';
    } else if (property.verificationStatus === 'changes_requested') {
      readinessStatus = 'changes_requested';
    } else if (property.verificationStatus === 'rejected') {
      readinessStatus = 'rejected';
    } else if (
      !isProfileComplete ||
      !hasImages ||
      !hasBuildings ||
      !hasFloors ||
      !hasRooms ||
      !hasBeds ||
      !hasPricing ||
      property.verificationStatus !== 'verified' ||
      !isOwnerKycVerified
    ) {
      readinessStatus = 'not_ready';
    } else {
      readinessStatus = 'ready';
    }

    const isEligibleForPublishing =
      readinessStatus === 'ready' &&
      property.verificationStatus === 'verified' &&
      isOwnerKycVerified &&
      property.status === 'draft';

    return {
      propertyId: property._id.toString(),
      propertyName: property.name,
      status: property.status,
      verificationStatus: property.verificationStatus,
      readinessStatus,
      isEligibleForPublishing,
      checklist: {
        profile: {
          isComplete: isProfileComplete,
          missingFields,
        },
        media: {
          hasImages,
          imageCount,
          hasCoverImage,
        },
        inventory: {
          hasBuildings,
          buildingCount: buildings.length,
          hasFloors,
          floorCount: floors.length,
          hasRooms,
          roomCount: rooms.length,
          hasBeds,
          bedCount: beds.length,
          hasPricing,
        },
        verification: {
          isVerified,
          currentStatus: property.verificationStatus,
        },
        ownerKyc: {
          ownerProfileExists,
          kycVerificationStatus,
          isKycVerified: isOwnerKycVerified,
          missingRequirementMessage: ownerKycMissingMessage,
        },
      },
      missingRequirements,
    };
  }

  /**
   * Retrieves a sanitized listing preview for the authenticated Owner (SRS §4.4, §6.4, §7.4).
   * Excludes private verification documents, Cloudinary private paths, internal authorization details, and sensitive owner KYC.
   */
  public static async getListingPreview(
    propertyId: string,
    userContext: UserAuthorizationContext
  ): Promise<ListingPreviewResponse> {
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

    // Role & Ownership isolation
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PropertyNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed under platform_all
    } else {
      throw new PropertyNotFoundError();
    }

    // Query inventory
    const [buildings, floors, rooms, beds] = await Promise.all([
      BuildingModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      FloorModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      RoomModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
      BedModel.find({ propertyId: property._id, isDeleted: { $ne: true } }),
    ]);

    // Privacy & Security: Media in preview strictly includes images only (documents are excluded)
    const publicImages = (property.media || [])
      .filter((m) => m.category === 'image')
      .map((m) => ({
        id: m._id ? m._id.toString() : undefined,
        assetId: m.assetId,
        category: m.category,
        caption: m.caption,
        isCover: m.isCover,
        uploadedAt: m.uploadedAt,
      }));

    // Group beds by room
    const roomConfigs: ListingRoomPreview[] = rooms.map((room) => {
      const roomBeds = beds.filter((b) => b.roomId.toString() === room._id.toString());
      const rentAmounts = roomBeds.map((b) => b.rentAmountMinor);
      const availableBeds = roomBeds.filter((b) => b.status === 'available');

      return {
        roomId: room._id.toString(),
        buildingId: room.buildingId.toString(),
        floorId: room.floorId.toString(),
        roomNumber: room.roomNumber,
        sharingType: room.sharingType,
        capacity: room.capacity,
        amenities: room.amenities || [],
        bedCount: roomBeds.length,
        availableBedCount: availableBeds.length,
        minRentAmountMinor: rentAmounts.length > 0 ? Math.min(...rentAmounts) : 0,
        maxRentAmountMinor: rentAmounts.length > 0 ? Math.max(...rentAmounts) : 0,
      };
    });

    const allRentAmounts = beds.map((b) => b.rentAmountMinor);
    const pricingSummary = {
      minRentAmountMinor: allRentAmounts.length > 0 ? Math.min(...allRentAmounts) : 0,
      maxRentAmountMinor: allRentAmounts.length > 0 ? Math.max(...allRentAmounts) : 0,
      currency: 'INR',
    };

    const inventorySummary: ListingInventorySummary = {
      totalBuildings: buildings.length,
      totalFloors: floors.length,
      totalRooms: rooms.length,
      totalBeds: beds.length,
      pricingSummary,
      roomConfigurations: roomConfigs,
    };

    return {
      property: {
        id: property._id.toString(),
        ownerId: property.ownerId.toString(),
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
        media: publicImages,
        status: property.status,
        verificationStatus: property.verificationStatus,
        publishedAt: property.publishedAt,
      },
      inventorySummary,
    };
  }

  /**
   * Publishes an eligible, verified property (SRS §4.4, §4.7, §7.4).
   * Transitions property lifecycle status from 'draft' -> 'active' atomically.
   * Does NOT alter verification status.
   */
  public static async publishListing(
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

    // Role & Ownership isolation
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PropertyNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed under platform_all
    } else {
      throw new PropertyNotFoundError();
    }

    // Owner KYC guard: owner KYC MUST be verified even for already-active idempotent calls
    const ownerProfile = await OwnerProfileModel.findOne({ userId: property.ownerId });
    if (!ownerProfile) {
      throw new OwnerKycNotVerifiedError('missing');
    }
    if (ownerProfile.verificationStatus !== 'verified') {
      throw new OwnerKycNotVerifiedError(ownerProfile.verificationStatus);
    }

    // Idempotent publish check: if already active/published (and KYC is verified), return safely
    if (property.status === 'active') {
      return sanitizeProperty(property);
    }

    // Reject publication for suspended/archived properties
    if (property.status === 'inactive' || property.status === 'archived') {
      throw new InvalidListingStateError(
        'Property is suspended or archived and cannot be published.'
      );
    }

    // Verification guard: property MUST be verified before publication
    if (property.verificationStatus !== 'verified') {
      throw new InvalidPropertyWorkflowStateError(
        `Property cannot be published because verification status is '${property.verificationStatus}'. Only verified properties can be published.`
      );
    }

    // Authoritative listing readiness check
    const readiness = await this.evaluateReadiness(propertyId, userContext);
    if (!readiness.isEligibleForPublishing) {
      throw new PropertyNotReadyError(
        `Cannot publish property: ${readiness.missingRequirements.join('; ')}`
      );
    }

    // Atomic status transition: draft -> active, with conditional CAS write on OwnerProfile to serialize against concurrent KYC revocation
    const publishedProperty = await withRequiredTransaction(async (session) => {
      const lockedOwnerProfile = await OwnerProfileModel.findOneAndUpdate(
        {
          userId: property.ownerId,
          verificationStatus: 'verified',
        },
        {
          $inc: { __v: 1 },
        },
        {
          new: true,
          session,
        }
      );
      if (!lockedOwnerProfile) {
        const latestProfile = await OwnerProfileModel.findOne({ userId: property.ownerId }).session(session);
        throw new OwnerKycNotVerifiedError(
          latestProfile ? latestProfile.verificationStatus : 'missing'
        );
      }

      return PropertyModel.findOneAndUpdate(
        {
          _id: property._id,
          verificationStatus: 'verified',
          status: 'draft',
          isDeleted: { $ne: true },
        },
        {
          $set: {
            status: 'active',
            publishedAt: new Date(),
          },
        },
        { new: true, session }
      );
    });

    if (!publishedProperty) {
      // Concurrency check: check if concurrent call published it or revoked verification/KYC
      const recheck = await PropertyModel.findById(property._id);
      if (recheck && recheck.status === 'active') {
        const currentOwnerProfile = await OwnerProfileModel.findOne({ userId: recheck.ownerId });
        if (!currentOwnerProfile) {
          throw new OwnerKycNotVerifiedError('missing');
        }
        if (currentOwnerProfile.verificationStatus !== 'verified') {
          throw new OwnerKycNotVerifiedError(currentOwnerProfile.verificationStatus);
        }
        return sanitizeProperty(recheck);
      }
      throw new InvalidPropertyWorkflowStateError(
        'Property publishing failed due to a concurrent status change or modified verification state.'
      );
    }

    return sanitizeProperty(publishedProperty);
  }
}
