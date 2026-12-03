import { RoleKey, ScopeType } from '../../../authorization/types';
import { SanitizedUser } from '../../users/types';

export interface UserRoleAssignmentSummary {
  id: string;
  roleKey: RoleKey;
  roleName: string;
  scopeType: ScopeType;
  scopeIds: string[];
  isActive: boolean;
}

export interface AdminUserListItem extends SanitizedUser {
  roleAssignments: UserRoleAssignmentSummary[];
  relatedSummary?: {
    ownedPropertiesCount: number;
    assignedPropertiesCount: number;
    invitationsCount: number;
  };
}

export interface PlatformManagerPermissionGrant {
  id: string;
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
  status: string;
  createdAt: Date;
  updatedAt: Date;
  assignment: {
    id: string;
    roleKey: RoleKey;
    scopeType: ScopeType;
    scopeIds: string[];
    isActive: boolean;
  };
  permissions: PlatformManagerPermissionGrant[];
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type DataAvailabilityStatus = 'available' | 'unavailable';

export interface UsersKpiSummary {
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
}

export interface OwnersKpiSummary {
  total: number;
  active: number;
  status: 'available';
}

export interface PlatformManagersKpiSummary {
  total: number;
  active: number;
  status: 'available';
}

export interface PropertiesKpiSummary {
  total: number;
  verified: number;
  status: 'available';
  message?: string;
}

export interface BedsKpiSummary {
  total: number;
  occupied: number;
  available: number;
  status: 'available';
  message?: string;
}

export interface BookingsKpiSummary {
  total: number;
  status: 'available';
  message?: string;
}

export interface PendingQueueItem<T = number> {
  count: T;
  status: DataAvailabilityStatus;
  message?: string;
}

export interface SuperAdminDashboardKpis {
  users: UsersKpiSummary;
  owners: OwnersKpiSummary;
  platformManagers: PlatformManagersKpiSummary;
  wardens?: {
    total: number;
    active: number;
    status: 'available';
  };
  properties: PropertiesKpiSummary;
  beds: BedsKpiSummary;
  bookings: BookingsKpiSummary;
}

export interface SuperAdminDashboardPendingQueues {
  pendingUsers: PendingQueueItem<number>;
  propertyVerifications: PendingQueueItem<number>;
  ownerOnboarding: PendingQueueItem<number>;
  bookingRequests: PendingQueueItem<number>;
  pendingInvitations?: PendingQueueItem<number>;
}

export interface DashboardActivityItem {
  id: string;
  actorId: string;
  activeRole: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string;
  occurredAt: Date;
}

export interface SuperAdminDashboardData {
  kpis: SuperAdminDashboardKpis;
  pendingQueues: SuperAdminDashboardPendingQueues;
  approvedOwnerKyc?: number;
  recentAdministrativeActivities?: DashboardActivityItem[];
  securityGovernanceEvents?: DashboardActivityItem[];
  generatedAt: string;
}
