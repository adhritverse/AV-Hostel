import { RoleKey } from '../../../authorization/types';

export interface DelegationCandidate {
  id: string;
  displayName: string;
  email: string;
  phone?: string;
  status: 'active' | 'suspended' | 'pending';
  currentRoleKey: RoleKey;
  currentRoleName: string;
  assignedPropertyIds: string[];
}

export interface ScopedPropertyOption {
  id: string;
  name: string;
  city: string;
  status: string;
  verificationStatus: string;
  ownerId: string;
}

export interface DelegatedOwnerSummary {
  userId: string;
  displayName: string;
  email: string;
  phone?: string;
  status: 'active' | 'suspended' | 'pending';
  roleKey: RoleKey;
  scopeType: string;
  scopeIds: string[];
  assignedBy?: string;
  assignedAt?: Date;
  ownerProfile?: {
    id: string;
    businessName: string;
    city?: string;
    verificationStatus: string;
  };
  properties: ScopedPropertyOption[];
  wardenCount: number;
}

export interface DelegationInvitationSummary {
  id: string;
  email: string;
  clerkInvitationId: string;
  intendedRoleKey: 'hostel_owner' | 'property_manager_warden';
  city?: string;
  propertyIds: string[];
  propertyNames?: string[];
  businessName?: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired' | 'failed';
  expiresAt: Date;
  acceptedAt?: Date;
  revokedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmailLookupResult {
  found: boolean;
  eligible: boolean;
  ineligibleReason?: string;
  candidate?: DelegationCandidate;
  pendingInvitation?: DelegationInvitationSummary | null;
}

export interface DelegatedWardenSummary {
  userId: string;
  displayName: string;
  email: string;
  phone?: string;
  status: 'active' | 'suspended' | 'pending';
  roleKey: RoleKey;
  scopeType: string;
  assignedPropertyIds: string[];
  assignedProperties: ScopedPropertyOption[];
  assignedBy?: string;
  assignedAt?: Date;
}

export interface DelegationAuditMetadata {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export interface PaginationSummary {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
