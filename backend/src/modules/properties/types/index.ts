import {
  PropertyType,
  GenderCategory,
  PropertyStatus,
  PropertyVerificationStatus,
  PropertyMediaCategory,
  IPropertyMedia,
  IGeoPoint,
} from '../../../database/models/properties/Property';

export interface SanitizedPropertyDecision {
  decision: 'approve' | 'reject' | 'request_changes';
  reason?: string;
  decidedBy: string;
  decidedAt: Date;
}

export interface SanitizedPropertyMedia {
  id?: string;
  assetId: string;
  category: PropertyMediaCategory;
  caption?: string;
  isCover?: boolean;
  uploadedAt: Date;
}

export interface SanitizedPropertyVerificationHistoryItem {
  status: PropertyVerificationStatus;
  decision?: 'approve' | 'reject' | 'request_changes' | 'submit';
  reason?: string;
  actorId: string;
  occurredAt: Date;
}

export interface SanitizedProperty {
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
  submittedAt?: Date;
  publishedAt?: Date;
  verificationDecision?: SanitizedPropertyDecision;
  verificationHistory?: SanitizedPropertyVerificationHistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

export * from './listing.types';

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
