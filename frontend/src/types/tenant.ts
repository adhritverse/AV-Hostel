/**
 * AV-Hostel Tenant Types
 * Aligned with backend/src/modules/tenants/types/tenant.types.ts and SRS v1.1 §4.5, §9, Table 23, Table 26.
 */

import { SanitizedAllocation } from './allocation';

export type TenantStatus = 'active' | 'inactive' | 'pending' | 'moved_out';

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
