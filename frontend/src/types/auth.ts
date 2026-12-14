/**
 * AV-Hostel Frontend Authentication & Workspace Types
 * Derived strictly from backend schemas and SRS v1.1 (§2, §5, §6.1, §7.2)
 */

export const ROLE_KEYS = {
  SUPER_ADMIN: 'super_admin',
  PLATFORM_MANAGER: 'platform_manager',
  HOSTEL_OWNER: 'hostel_owner',
  STUDENT_TENANT: 'student_tenant',
  PROPERTY_MANAGER_WARDEN: 'property_manager_warden',
} as const;

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS];

export const SUPPORTED_SCOPES = [
  'platform_all',
  'assigned_city',
  'owned_property',
  'assigned_property',
  'own_record',
] as const;

export type ScopeType = (typeof SUPPORTED_SCOPES)[number];

export interface SanitizedUser {
  id: string;
  clerkUserId: string;
  email: string;
  phone?: string | null;
  displayName: string;
  avatarAssetId?: string;
  status: 'active' | 'suspended' | 'pending';
  lastSeenAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserRoleAssignmentSummary {
  assignmentId: string;
  roleKey: RoleKey;
  roleName: string;
  scopeType: ScopeType;
  scopeIds: string[];
  isActive: boolean;
}

export interface WorkspaceSummary extends UserRoleAssignmentSummary {
  description: string;
  isCurrentActive: boolean;
  workspaceContext: {
    scopeType: ScopeType;
    scopeEntitiesCount: number;
    allowedScopes: readonly ScopeType[];
  };
}

export interface OwnerInvitationState {
  status: 'pending' | 'accepted' | 'revoked' | 'expired' | 'failed';
  city?: string;
  businessName?: string;
  expiresAt?: string;
  acceptedAt?: string;
  revokedAt?: string;
  lastError?: string;
}

export interface UserProfileResponse {
  user: SanitizedUser;
  activeWorkspace: UserRoleAssignmentSummary | null;
  availableRoles: UserRoleAssignmentSummary[];
  needsActiveRoleSelection: boolean;
  ownerInvitationState?: OwnerInvitationState | null;
}

export interface WorkspacesListResponse {
  activeRole: RoleKey | null;
  totalWorkspaces: number;
  workspaces: WorkspaceSummary[];
}

export interface SetActiveWorkspaceResponse {
  message: string;
  activeWorkspace: UserRoleAssignmentSummary;
  headerRequirement: {
    header: string;
    value: string;
    instruction: string;
  };
}

export interface UpdateProfilePayload {
  displayName?: string;
  phone?: string | null;
  avatarAssetId?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    timestamp: string;
    requestId: string;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}
