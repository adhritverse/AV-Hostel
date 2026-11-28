import { TenantStatus, ITenantProfileSnapshot, ITenantEmergencyContact } from '../../../database/models/tenants/Tenant';
import { SanitizedAllocation } from './allocation.types';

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
  profileSnapshot: ITenantProfileSnapshot;
  emergencyContact?: ITenantEmergencyContact;
  moveInDate?: Date;
  expectedMoveOutDate?: Date;
  actualMoveOutDate?: Date;
  status: TenantStatus;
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
