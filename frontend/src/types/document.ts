/**
 * AV-Hostel Document Types
 * Aligned with backend/src/modules/tenants/types/document.types.ts and SRS v1.1 §7.7, §9, §10, Table 24.
 */

export type TenantDocumentType =
  | 'id_proof'
  | 'college_id'
  | 'admission_letter'
  | 'police_verification'
  | 'agreement'
  | 'other';

export type DocumentVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface SanitizedTenantDocument {
  id: string;
  tenantId: string;
  propertyId: string;
  documentType: TenantDocumentType;
  cloudinaryPublicId: string;
  originalFilename?: string;
  format?: string;
  sizeBytes?: number;
  accessMode: 'authenticated';
  verificationStatus: DocumentVerificationStatus;
  rejectionReason?: string;
  uploadedBy: string;
  verifiedBy?: string;
  verifiedAt?: string | Date;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AttachTenantDocumentPayload {
  documentType: TenantDocumentType;
  cloudinaryPublicId: string;
  originalFilename?: string;
  format?: string;
  sizeBytes?: number;
  mimeType?: 'application/pdf' | 'image/jpeg';
}

export interface VerifyTenantDocumentPayload {
  status: 'verified' | 'rejected';
  rejectionReason?: string;
}

export interface UploadSignatureRequestPayload {
  folder: string;
  category?: 'document' | 'image' | 'kyc' | 'agreement';
  publicId?: string;
}

export interface UploadSignatureResponse {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  uploadUrl?: string;
  resourceType?: 'image' | 'raw' | 'video' | 'auto';
  accessMode?: 'public' | 'authenticated';
  allowedFormats?: string;
  publicId?: string;
}

export interface DocumentAccessResponse {
  accessUrl: string;
  expiresInSeconds: number;
  publicId: string;
}
