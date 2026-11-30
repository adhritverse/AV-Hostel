import {
  TenantStatus,
  TenantInvitationStatus,
  ITenantProfileSnapshot,
  ITenantEmergencyContact,
} from '../../../database/models/tenants/Tenant';
import { SanitizedAllocation } from './allocation.types';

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
  profileSnapshot: ITenantProfileSnapshot;
  emergencyContact?: ITenantEmergencyContact;
  moveInDate?: Date;
  expectedMoveOutDate?: Date;
  actualMoveOutDate?: Date;
  status: TenantStatus;
  invitationStatus: TenantInvitationStatus;
  invitationToken?: string;
  invitationSentAt?: Date;
  invitationAcceptedAt?: Date;
  createdBy?: string;
  accountLinked: boolean;
  property?: SanitizedTenantProperty;
  activeAllocation?: SanitizedAllocation;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantPaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TenantListResult {
  tenants: SanitizedTenant[];
  pagination: TenantPaginationInfo;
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
  dueDate: Date;
}

export interface MyStayAgreementSummary {
  id: string;
  agreementNumber: string;
  status: string;
  startDate: Date;
  endDate: Date;
  documentAssetId?: string;
  signedAt?: Date;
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
      noticeDate: Date;
      requestedMoveOutDate: Date;
    } | null;
  };
}
