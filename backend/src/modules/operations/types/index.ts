import { SanitizedProperty, SanitizedPropertyMedia, PaginationInfo } from '../../properties/types';
import { SanitizedOwnerProfile } from '../../owners/types';
import { OwnerVerificationStatus } from '../../../database/models/owners/OwnerProfile';

export interface VerificationQueueItem {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality: string;
  propertyType: string;
  genderCategory: string;
  verificationStatus: string;
  submittedAt?: Date;
  owner: {
    id: string;
    userId: string;
    businessName: string;
    hasOwnerProfile: boolean;
    kycVerificationStatus: OwnerVerificationStatus | 'missing';
    isKycVerified: boolean;
    contact?: {
      phone?: string | null;
      email?: string | null;
      city?: string | null;
    };
  };
}

export interface ReviewPropertyMedia extends SanitizedPropertyMedia {
  signedDeliveryUrl?: string; // Expirable private download URL for documents (SRS §7.7)
}

export interface OwnerKycReviewSummary {
  hasOwnerProfile: boolean;
  kycVerificationStatus: OwnerVerificationStatus | 'missing';
  isKycVerified: boolean;
  businessName: string | null;
  contact: {
    phone?: string | null;
    email?: string | null;
    city?: string | null;
  } | null;
  profileCompleteness: {
    hasBusinessName: boolean;
    hasContactPhone: boolean;
    hasContactEmail: boolean;
    hasContactCity: boolean;
    isProfileComplete: boolean;
  };
  documentAvailability: {
    documentCount: number;
    hasDocuments: boolean;
    documentTypes: string[];
  };
  timestamps: {
    createdAt?: Date;
    updatedAt?: Date;
  };
}

export interface VerificationReviewDetail {
  property: SanitizedProperty & {
    media: ReviewPropertyMedia[];
  };
  ownerProfile: SanitizedOwnerProfile | null;
  ownerKycSummary: OwnerKycReviewSummary;
}

export interface VerificationQueueResult {
  queue: VerificationQueueItem[];
  pagination: PaginationInfo;
}
