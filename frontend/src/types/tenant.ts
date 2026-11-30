/**
 * AV-Hostel Tenant Types
 * Aligned with backend/src/modules/tenants/types/tenant.types.ts and SRS v1.1 §4.5, §9, Table 23, Table 26.
 */

import { SanitizedAllocation } from './allocation';

export type TenantStatus = 'active' | 'inactive' | 'pending' | 'moved_out';
export type TenantInvitationStatus = 'none' | 'pending' | 'accepted' | 'expired';

export interface TenantProfileSnapshot {
  fullName: string;
  email: string;
  phone?: string;
  idProofType?: string;
  idProofNumber?: string;
}

export interface TenantEmergencyContact {
  name?: string;
  relationship?: string;
  phone?: string;
}

export interface SanitizedTenantProperty {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface SanitizedTenant {
  id: string;
  userId?: string;
  propertyId: string;
  bookingId?: string;
  profileSnapshot: TenantProfileSnapshot;
  emergencyContact?: TenantEmergencyContact;
  moveInDate?: string | Date;
  expectedMoveOutDate?: string | Date;
  actualMoveOutDate?: string | Date;
  status: TenantStatus;
  invitationStatus: TenantInvitationStatus;
  invitationToken?: string;
  invitationSentAt?: string | Date;
  invitationAcceptedAt?: string | Date;
  createdBy?: string;
  accountLinked: boolean;
  property?: SanitizedTenantProperty;
  activeAllocation?: SanitizedAllocation;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface TenantPaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TenantListResponse {
  tenants: SanitizedTenant[];
  pagination: TenantPaginationInfo;
}

export interface CreateTenantPayload {
  propertyId: string;
  userId?: string;
  bookingId?: string;
  profileSnapshot: {
    fullName: string;
    email: string;
    phone?: string;
    idProofType?: string;
    idProofNumber?: string;
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  moveInDate?: string;
  expectedMoveOutDate?: string;
  actualMoveOutDate?: string;
  status?: TenantStatus;
}

export interface UpdateTenantPayload {
  profileSnapshot?: {
    fullName?: string;
    email?: string;
    phone?: string;
    idProofType?: string;
    idProofNumber?: string;
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  moveInDate?: string;
  expectedMoveOutDate?: string;
  actualMoveOutDate?: string;
  status?: TenantStatus;
}

export interface TenantQueryOptions {
  propertyId?: string;
  status?: TenantStatus;
  search?: string;
  withoutActiveAllocation?: boolean;
  page?: number;
  limit?: number;
}

export interface CreateTenantResponse {
  message: string;
  tenant: SanitizedTenant;
  accountLinked: boolean;
  invitationStatus: TenantInvitationStatus;
}

export interface MyStayBedInfo {
  id: string;
  bedNumber: string;
  bedCode?: string;
  roomNumber?: string;
  floorNumber?: number;
  roomType?: string;
  monthlyRentMinor?: number;
}

export interface MyStayInvoiceSummary {
  id: string;
  invoiceNumber: string;
  title: string;
  amountMinor: number;
  amountPaidMinor: number;
  status: string;
  dueDate: string | Date;
}

export interface MyStayAgreementSummary {
  id: string;
  agreementNumber: string;
  status: string;
  startDate: string | Date;
  endDate: string | Date;
  documentAssetId?: string;
  signedAt?: string | Date;
}

export interface MyStayResponse {
  hasStay: boolean;
  isInvitationPending?: boolean;
  tenant: SanitizedTenant | null;
  property: SanitizedTenantProperty | null;
  bedInfo: MyStayBedInfo | null;
  activeAllocation: SanitizedAllocation | null;
  allocationHistory: SanitizedAllocation[];
  activeAgreement: MyStayAgreementSummary | null;
  financialSummary: {
    currency: string;
    totalBilledMinor: number;
    totalPaidMinor: number;
    totalOutstandingMinor: number;
    depositHeldMinor: number;
  };
  recentInvoices: MyStayInvoiceSummary[];
  operationalSummary: {
    openComplaintsCount: number;
    activeNoticesCount: number;
    activeMoveOutRequest: {
      id: string;
      status: string;
      noticeDate: string | Date;
      requestedMoveOutDate: string | Date;
    } | null;
  };
}
