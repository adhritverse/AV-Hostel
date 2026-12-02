import {
  PropertyType,
  GenderCategory,
  PropertyStatus,
  PropertyVerificationStatus,
  IGeoPoint,
} from '../../../database/models/properties/Property';
import { SanitizedPropertyMedia } from './index';
import { OwnerVerificationStatus } from '../../../database/models/owners/OwnerProfile';

export type ListingReadinessStatus =
  | 'ready'
  | 'not_ready'
  | 'awaiting_verification'
  | 'changes_requested'
  | 'rejected'
  | 'already_published'
  | 'suspended';

export interface ListingProfileChecklist {
  isComplete: boolean;
  missingFields: string[];
}

export interface ListingMediaChecklist {
  hasImages: boolean;
  imageCount: number;
  hasCoverImage: boolean;
}

export interface ListingInventoryChecklist {
  hasBuildings: boolean;
  buildingCount: number;
  hasFloors: boolean;
  floorCount: number;
  hasRooms: boolean;
  roomCount: number;
  hasBeds: boolean;
  bedCount: number;
  hasPricing: boolean;
}

export interface ListingVerificationChecklist {
  isVerified: boolean;
  currentStatus: PropertyVerificationStatus;
}

export interface ListingReadinessChecklist {
  profile: ListingProfileChecklist;
  media: ListingMediaChecklist;
  inventory: ListingInventoryChecklist;
  verification: ListingVerificationChecklist;
  ownerKyc: ListingOwnerKycChecklist;
}

export interface ListingOwnerKycChecklist {
  ownerProfileExists: boolean;
  kycVerificationStatus: OwnerVerificationStatus | 'missing';
  isKycVerified: boolean;
  missingRequirementMessage: string | null;
}

export interface ListingReadinessResponse {
  propertyId: string;
  propertyName: string;
  status: PropertyStatus;
  verificationStatus: PropertyVerificationStatus;
  readinessStatus: ListingReadinessStatus;
  isEligibleForPublishing: boolean;
  checklist: ListingReadinessChecklist;
  missingRequirements: string[];
}

export interface ListingRoomPreview {
  roomId: string;
  buildingId: string;
  floorId: string;
  roomNumber: string;
  sharingType: string;
  capacity: number;
  amenities: string[];
  bedCount: number;
  availableBedCount: number;
  minRentAmountMinor: number;
  maxRentAmountMinor: number;
}

export interface ListingInventorySummary {
  totalBuildings: number;
  totalFloors: number;
  totalRooms: number;
  totalBeds: number;
  pricingSummary: {
    minRentAmountMinor: number;
    maxRentAmountMinor: number;
    currency: string;
  };
  roomConfigurations: ListingRoomPreview[];
}

export interface ListingPreviewProperty {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  address: string;
  locality: string;
  city: string;
  geo?: IGeoPoint;
  propertyType: PropertyType;
  genderCategory: GenderCategory;
  description?: string;
  rules: string[];
  amenities: string[];
  media: SanitizedPropertyMedia[];
  status: PropertyStatus;
  verificationStatus: PropertyVerificationStatus;
  publishedAt?: Date;
}

export interface ListingPreviewResponse {
  property: ListingPreviewProperty;
  inventorySummary: ListingInventorySummary;
}
