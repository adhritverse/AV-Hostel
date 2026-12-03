import { RoleKey } from './auth';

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
  assignedAt?: string;
  ownerProfile?: {
    id: string;
    businessName: string;
    city?: string;
    verificationStatus: string;
  };
  properties: ScopedPropertyOption[];
  wardenCount?: number;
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
  expiresAt: string;
  acceptedAt?: string;
  revokedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailLookupResult {
  found: boolean;
  eligible: boolean;
  ineligibleReason?: string;
  candidate?: DelegationCandidate;
  pendingInvitation?: DelegationInvitationSummary | null;
}

export interface ListInvitationsResponse {
  invitations: DelegationInvitationSummary[];
  pagination: DelegationPagination;
}

export interface InviteHostelOwnerPayload {
  email: string;
  city?: string;
  propertyId?: string;
  businessName?: string;
  reason?: string;
}

export interface InviteWardenPayload {
  email: string;
  propertyIds: string[];
  reason?: string;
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
  assignedAt?: string;
}

export interface DelegationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ListCityOwnersResponse {
  owners: DelegatedOwnerSummary[];
  authorizedCities: string[];
  cityProperties: ScopedPropertyOption[];
  pagination: DelegationPagination;
}

export interface ListOwnerWardensResponse {
  wardens: DelegatedWardenSummary[];
  ownedProperties: ScopedPropertyOption[];
  pagination: DelegationPagination;
}

export interface AssignHostelOwnerPayload {
  userId?: string;
  email?: string;
  city?: string;
  propertyId?: string;
  businessName?: string;
  reason?: string;
}

export interface AssignWardenPayload {
  userId?: string;
  email?: string;
  propertyIds: string[];
  reason?: string;
}

export interface UpdateWardenPropertiesPayload {
  propertyIds: string[];
  reason?: string;
}
