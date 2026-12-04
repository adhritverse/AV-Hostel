/**
 * AV-Hostel Visitor Gate-Pass & Log Types
 * Aligned with backend/src/modules/operations/types/visitor.types.ts and SRS §6.6, §7.6.
 */

export type VisitorStatus = 'expected' | 'checked_in' | 'checked_out' | 'rejected' | 'cancelled';

export interface SanitizedVisitor {
  id: string;
  propertyId: string;
  tenantId: string;
  visitorName: string;
  purpose: string;
  contactNumber?: string;
  inAt: string | Date;
  outAt?: string | Date;
  approvedBy?: string;
  status: VisitorStatus;
  notes?: string;
  property?: {
    id: string;
    name: string;
    city?: string;
  };
  tenant?: {
    id: string;
    fullName: string;
    phone?: string;
  };
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateVisitorPayload {
  propertyId: string;
  tenantId?: string;
  visitorName: string;
  purpose: string;
  contactNumber?: string;
  inAt?: string;
}

export interface UpdateVisitorPayload {
  outAt?: string;
  status?: VisitorStatus;
  purpose?: string;
  notes?: string;
}

export interface VisitorQueryOptions {
  propertyId?: string;
  tenantId?: string;
  status?: VisitorStatus;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface VisitorListResponse {
  visitors: SanitizedVisitor[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
