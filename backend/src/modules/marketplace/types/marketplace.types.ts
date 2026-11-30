import {
  PropertyType,
  GenderCategory,
  PropertyStatus,
  IGeoPoint,
} from '../../../database/models/properties/Property';

export interface PublicPropertyImage {
  id?: string;
  assetId: string;
  caption?: string;
  isCover?: boolean;
}

export interface MarketplacePricingSummary {
  minRentAmountMinor: number;
  maxRentAmountMinor: number;
  currency: string;
}

export interface MarketplaceAvailabilitySummary {
  totalBeds: number;
  availableBeds: number;
  hasAvailability: boolean;
}

export interface MarketplacePropertyCard {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality: string;
  address: string;
  geo?: IGeoPoint;
  propertyType: PropertyType;
  genderCategory: GenderCategory;
  description?: string;
  amenities: string[];
  images: PublicPropertyImage[];
  pricing: MarketplacePricingSummary;
  availability: MarketplaceAvailabilitySummary;
  status: PropertyStatus;
  publishedAt?: Date;
}

export interface MarketplacePaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MarketplaceListResponse {
  properties: MarketplacePropertyCard[];
  pagination: MarketplacePaginationInfo;
}

export interface MarketplaceBedPreview {
  id: string;
  bedCode: string;
  status: string;
  rentAmountMinor: number;
  depositAmountMinor: number;
}

export interface MarketplaceRoomDetail {
  roomId: string;
  roomNumber: string;
  sharingType: string;
  capacity: number;
  amenities: string[];
  totalBeds: number;
  availableBeds: number;
  rentAmountMinor: number;
  depositAmountMinor: number;
  beds?: MarketplaceBedPreview[];
}

export interface MarketplacePropertyDetail {
  id: string;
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
  images: PublicPropertyImage[];
  pricing: MarketplacePricingSummary;
  availability: MarketplaceAvailabilitySummary;
  inventorySummary: {
    totalBuildings: number;
    totalFloors: number;
    totalRooms: number;
    totalBeds: number;
    roomConfigurations: MarketplaceRoomDetail[];
  };
  publishedAt?: Date;
}
