/**
 * AV-Hostel Super Admin Types
 * Aligned with backend/src/modules/admin/types/index.ts and SRS §4.2, §6.2, §7.3.
 */

import { RoleKey, ScopeType } from './auth';

export interface AdminUserRoleAssignment {
  id: string;
  roleKey: RoleKey;
  roleName: string;
  scopeType: ScopeType;
  scopeIds: string[];
  isActive: boolean;
}

export interface AdminUserListItem {
  id: string;
  clerkUserId: string;
  email: string;
  normalizedEmail?: string;
  phone?: string;
  displayName: string;
  avatarAssetId?: string;
  status: 'active' | 'suspended' | 'pending';
  twoFactorEnabled?: boolean;
  lastSeenAt?: string;
  createdAt: string;
  updatedAt: string;
  roleAssignments: AdminUserRoleAssignment[];
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminUsersListResponse {
  users: AdminUserListItem[];
  pagination: PaginationInfo;
}

export interface AdminUserQueryOptions {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'active' | 'suspended' | 'pending';
  role?: RoleKey;
}

export interface PlatformManagerPermissionGrant {
  id?: string;
  permissionKey: string;
  effect: 'allow' | 'deny';
  cityId?: string;
}

export interface PlatformManagerSummary {
  id: string;
  clerkUserId: string;
  email: string;
  phone?: string;
  displayName: string;
  status: 'active' | 'suspended' | 'pending';
  createdAt: string;
  updatedAt: string;
  assignment: {
    id: string;
    roleKey: RoleKey;
    scopeType: ScopeType;
    scopeIds: string[];
    isActive: boolean;
  };
  permissions: PlatformManagerPermissionGrant[];
}

export interface PlatformManagersListResponse {
  managers: PlatformManagerSummary[];
  pagination: PaginationInfo;
}

export interface PlatformManagerQueryOptions {
  page?: number;
  limit?: number;
  status?: 'active' | 'suspended' | 'pending';
  city?: string;
}

export interface CreatePlatformManagerPayload {
  email: string;
  displayName: string;
  phone?: string;
  clerkUserId?: string;
  scopeType?: 'assigned_city' | 'assigned_property';
  assignedCities?: string[];
  assignedProperties?: string[];
  permissions?: Array<{
    permissionKey: string;
    effect?: 'allow' | 'deny';
    cityId?: string;
  }>;
}

export interface UpdatePlatformManagerPayload {
  displayName?: string;
  phone?: string;
  scopeType?: 'assigned_city' | 'assigned_property';
  assignedCities?: string[];
  assignedProperties?: string[];
  status?: 'active' | 'suspended';
  isActive?: boolean;
  permissions?: Array<{
    permissionKey: string;
    effect?: 'allow' | 'deny';
    cityId?: string;
  }>;
  replacePermissions?: boolean;
}

export interface SuperAdminDashboardKpis {
  users: {
    total: number;
    active: number;
    suspended: number;
    pending: number;
    roleBreakdown?: {
      superAdmin: number;
      platformManager: number;
      hostelOwner: number;
      warden: number;
      studentTenant: number;
    };
    status: 'available';
  };
  owners: {
    total: number;
    active: number;
    status: 'available';
  };
  platformManagers: {
    total: number;
    active: number;
    status: 'available';
  };
  properties: {
    total: number | null;
    verified: number | null;
    status: 'available' | 'unavailable';
    message?: string;
  };
  beds: {
    total: number | null;
    occupied: number | null;
    available: number | null;
    status: 'available' | 'unavailable';
    message?: string;
  };
  bookings: {
    total: number | null;
    status: 'available' | 'unavailable';
    message?: string;
  };
  wardens?: {
    total: number;
    active: number;
    status: 'available';
  };
}

export interface DashboardActivityItem {
  id: string;
  actorId: string;
  activeRole: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string;
  occurredAt: string;
}

export interface SuperAdminDashboardData {
  kpis: SuperAdminDashboardKpis;
  pendingQueues: {
    pendingUsers: { count: number; status: 'available' };
    propertyVerifications: { count: number | null; status: 'available' | 'unavailable'; message?: string };
    ownerOnboarding: { count: number | null; status: 'available' | 'unavailable'; message?: string };
    bookingRequests: { count: number | null; status: 'available' | 'unavailable'; message?: string };
    pendingInvitations?: { count: number; status: 'available' };
  };
  approvedOwnerKyc?: number;
  recentAdministrativeActivities?: DashboardActivityItem[];
  securityGovernanceEvents?: DashboardActivityItem[];
  generatedAt: string;
}
