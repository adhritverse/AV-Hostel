import { AllocationStatus } from '../../../database/models/tenants/Allocation';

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
  startDate: Date;
  endDate?: Date;
  status: AllocationStatus;
  checkInAt?: Date;
  checkOutAt?: Date;
  previousAllocationId?: string;
  notes?: string;
  bed?: SanitizedAllocationBed;
  property?: SanitizedAllocationProperty;
  tenant?: SanitizedAllocationTenant;
  createdAt: Date;
  updatedAt: Date;
}

export interface AllocationPaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AllocationListResult {
  allocations: SanitizedAllocation[];
  pagination: AllocationPaginationInfo;
}
