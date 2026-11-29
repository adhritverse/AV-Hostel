/**
 * AV-Hostel Allocation Types
 * Aligned with backend/src/modules/tenants/types/allocation.types.ts and SRS v1.1 §4.7, §9, Table 23, Table 26.
 */

export type AllocationStatus = 'active' | 'transferred' | 'completed' | 'cancelled';

export interface SanitizedAllocationBed {
  id: string;
  bedCode: string;
  roomId: string;
  roomNumber?: string;
  rentAmountMinor: number;
  depositAmountMinor: number;
}

export interface SanitizedAllocationProperty {
  id: string;
  name: string;
  city: string;
  locality?: string;
}

export interface SanitizedAllocationTenant {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  status: string;
}

export interface SanitizedAllocation {
  id: string;
  tenantId: string;
  propertyId: string;
  bedId: string;
  startDate: string | Date;
  endDate?: string | Date;
  status: AllocationStatus;
  checkInAt?: string | Date;
  checkOutAt?: string | Date;
  previousAllocationId?: string;
  notes?: string;
  bed?: SanitizedAllocationBed;
  property?: SanitizedAllocationProperty;
  tenant?: SanitizedAllocationTenant;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AllocationPaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AllocationListResponse {
  allocations: SanitizedAllocation[];
  pagination: AllocationPaginationInfo;
}

export interface CreateAllocationPayload {
  tenantId: string;
  bedId: string;
  startDate: string; // ISO 8601
  endDate?: string; // ISO 8601
  checkInAt?: string; // ISO 8601
  notes?: string;
}

export interface TransferAllocationPayload {
  newBedId: string;
  transferDate?: string; // ISO 8601
  notes?: string;
}

export interface EndAllocationPayload {
  checkOutAt?: string; // ISO 8601
  notes?: string;
}

export interface AllocationQueryOptions {
  tenantId?: string;
  propertyId?: string;
  bedId?: string;
  status?: AllocationStatus;
  page?: number;
  limit?: number;
}
