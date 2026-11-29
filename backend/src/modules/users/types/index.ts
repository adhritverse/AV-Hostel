import { ScopeType, RoleKey } from '../../../authorization/types';

export interface SanitizedUser {
  id: string;
  clerkUserId: string;
  email: string;
  normalizedEmail?: string;
  phone?: string;
  displayName: string;
  avatarAssetId?: string;
  status: string;
  twoFactorEnabled?: boolean;
  lastSeenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceSummary {
  assignmentId: string;
  roleKey: RoleKey;
  roleName: string;
  description: string;
  scopeType: ScopeType;
  scopeIds: string[];
  isActive: boolean;
  isCurrentActive: boolean;
  workspaceContext: {
    scopeType: ScopeType;
    scopeEntitiesCount: number;
    allowedScopes: readonly ScopeType[];
  };
}
