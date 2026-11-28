/**
 * AV-Hostel Property & Inventory Hierarchy Types
 * Aligned with backend/src/modules/properties/types/ and SRS v1.1 §4.4, §7.4, §9.
 */

export type PropertyType = 'hostel' | 'pg' | 'apartment' | 'co_living';
export type GenderCategory = 'boys' | 'girls' | 'coed';
export type PropertyStatus = 'draft' | 'active' | 'inactive' | 'archived';
export type PropertyVerificationStatus =
  | 'unverified'
  | 'submitted'
  | 'under_review'
  | 'changes_requested'
  | 'verified'
  | 'rejected';

export type PropertyMediaCategory = 'image' | 'document';

export interface PropertyDecision {
  decision: 'approve' | 'reject' | 'request_changes';
  reason?: string;
  decidedBy: string;
  decidedAt: string | Date;
}

export interface PropertyMedia {
  id?: string;
  assetId: string;
  category: PropertyMediaCategory;
  caption?: string;
  isCover?: boolean;
  uploadedAt: string | Date;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface PropertyVerificationHistoryItem {
  status: PropertyVerificationStatus;
  decision?: 'approve' | 'reject' | 'request_changes' | 'submit';
  reason?: string;
  actorId: string;
  occurredAt: string | Date;
}

export interface Property {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  address: string;
  locality: string;
  city: string;
  geo?: GeoPoint;
  propertyType: PropertyType;
  genderCategory: GenderCategory;
  description?: string;
  rules: string[];
  amenities: string[];
  media: PropertyMedia[];
  status: PropertyStatus;
  verificationStatus: PropertyVerificationStatus;
  submittedAt?: string | Date;
  publishedAt?: string | Date;
  verificationDecision?: PropertyDecision;
  verificationHistory?: PropertyVerificationHistoryItem[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CreatePropertyPayload {
  name: string;
  address: string;
  locality: string;
  city: string;
  propertyType?: PropertyType;
  genderCategory?: GenderCategory;
  description?: string;
  rules?: string[];
  amenities?: string[];
  geo?: GeoPoint;
}

export interface UpdatePropertyPayload {
  name?: string;
  address?: string;
  locality?: string;
  city?: string;
  propertyType?: PropertyType;
  genderCategory?: GenderCategory;
  description?: string;
  rules?: string[];
  amenities?: string[];
  geo?: GeoPoint;
}

export interface AddPropertyMediaPayload {
  assetId: string;
  category: PropertyMediaCategory;
  caption?: string;
  isCover?: boolean;
}

export interface PropertyUploadAuthResult {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId?: string;
}

// ==========================================
// INVENTORY HIERARCHY TYPES (SRS §9)
// ==========================================

export type BedStatus =
  | 'available'
  | 'held'
  | 'reserved'
  | 'booked'
  | 'occupied'
  | 'notice_period'
  | 'maintenance'
  | 'blocked';

export interface Building {
  id: string;
  propertyId: string;
  name: string;
  code?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateBuildingPayload {
  name: string;
  code?: string;
}

export interface UpdateBuildingPayload {
  name?: string;
  code?: string;
}

export interface Floor {
  id: string;
  propertyId: string;
  buildingId: string;
  name: string;
  level: number;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateFloorPayload {
  buildingId: string;
  name: string;
  level: number;
}

export interface UpdateFloorPayload {
  name?: string;
  level?: number;
}

export interface Room {
  id: string;
  propertyId: string;
  buildingId: string;
  floorId: string;
  roomNumber: string;
  sharingType?: string;
  capacity: number;
  amenities?: string[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateRoomPayload {
  buildingId: string;
  floorId: string;
  roomNumber: string;
  capacity: number;
  sharingType?: string;
  amenities?: string[];
}

export interface UpdateRoomPayload {
  roomNumber?: string;
  capacity?: number;
  sharingType?: string;
  amenities?: string[];
}

export interface Bed {
  id: string;
  propertyId: string;
  roomId: string;
  bedCode: string;
  status: BedStatus;
  rentAmountMinor: number;
  depositAmountMinor: number;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateBedPayload {
  roomId: string;
  bedCode: string;
  status?: BedStatus;
  rentAmountMinor: number;
  depositAmountMinor: number;
}

export interface UpdateBedPayload {
  bedCode?: string;
  status?: BedStatus;
  rentAmountMinor?: number;
  depositAmountMinor?: number;
}

// Listing Readiness & Preview (SRS §4.4, §6.4, §7.4)
export type ListingReadinessStatus =
  | 'ready'
  | 'not_ready'
  | 'awaiting_verification'
  | 'changes_requested'
  | 'rejected'
  | 'already_published'
  | 'suspended';

export interface ListingReadiness {
  propertyId: string;
  propertyName: string;
  status: PropertyStatus;
  verificationStatus: PropertyVerificationStatus;
  readinessStatus: ListingReadinessStatus;
  isEligibleForPublishing: boolean;
  checklist: {
    profile: { isComplete: boolean; missingFields: string[] };
    media: { hasImages: boolean; imageCount: number; hasCoverImage: boolean };
    inventory: {
      hasBuildings: boolean;
      buildingCount: number;
      hasFloors: boolean;
      floorCount: number;
      hasRooms: boolean;
      roomCount: number;
      hasBeds: boolean;
      bedCount: number;
      hasPricing: boolean;
    };
    verification: { isVerified: boolean; currentStatus: PropertyVerificationStatus };
  };
  missingRequirements?: string[];
  canPublish?: boolean;
}

export interface ListingPreview {
  property: Property;
  media: PropertyMedia[];
  inventorySummary: {
    buildingCount: number;
    floorCount: number;
    roomCount: number;
    bedCount: number;
    minRentMinor: number;
    maxRentMinor: number;
  };
}
