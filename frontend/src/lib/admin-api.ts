/**
 * AV-Hostel Super Admin API Service
 * Aligned with backend /api/v1/admin endpoints (SRS §4.2, §6.2, §7.3).
 */

import { apiFetch, ApiError } from './api-client';
import {
  AdminUserListItem,
  AdminUsersListResponse,
  AdminUserQueryOptions,
  PlatformManagerSummary,
  PlatformManagersListResponse,
  PlatformManagerQueryOptions,
  CreatePlatformManagerPayload,
  UpdatePlatformManagerPayload,
  SuperAdminDashboardData,
} from '../types/admin';
import { API_BASE_URL } from './api-client';

export const adminApi = {
  /**
   * GET /api/v1/admin/dashboard
   * Retrieve global platform KPIs and pending queue indicators.
   */
  async getDashboard(
    token: string,
    activeRole = 'super_admin'
  ): Promise<SuperAdminDashboardData> {
    return apiFetch<SuperAdminDashboardData>('/api/v1/admin/dashboard', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/admin/users
   * Lists all platform users with filtering by status, role, search query, and pagination.
   */
  async listUsers(
    token: string,
    options: AdminUserQueryOptions = {},
    activeRole = 'super_admin'
  ): Promise<AdminUsersListResponse> {
    const params = new URLSearchParams();
    if (options.page) params.set('page', options.page.toString());
    if (options.limit) params.set('limit', options.limit.toString());
    if (options.search) params.set('search', options.search.trim());
    if (options.status) params.set('status', options.status);
    if (options.role) params.set('role', options.role);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const endpoint = `/api/v1/admin/users${qs}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (activeRole) headers['X-Active-Role'] = activeRole;

    const url = `${API_BASE_URL}${endpoint}`;
    let res: Response;
    try {
      res = await fetch(url, { method: 'GET', headers });
    } catch (netErr) {
      throw new ApiError(
        netErr instanceof Error ? netErr.message : 'Network error connecting to admin service.',
        'NETWORK_ERROR',
        0
      );
    }

    let json: {
      success?: boolean;
      data?: AdminUserListItem[];
      meta?: { pagination?: AdminUsersListResponse['pagination'] };
      error?: { code?: string; message?: string };
    };

    try {
      json = await res.json();
    } catch {
      throw new ApiError('Failed to parse response from admin users endpoint', 'INVALID_RESPONSE', res.status);
    }

    if (!res.ok || !json.success) {
      throw new ApiError(
        json.error?.message || 'Failed to list users',
        json.error?.code || 'USERS_FETCH_ERROR',
        res.status
      );
    }

    return {
      users: (json.data || []) as AdminUserListItem[],
      pagination: json.meta?.pagination || {
        page: options.page || 1,
        limit: options.limit || 20,
        total: (json.data || []).length,
        totalPages: 1,
      },
    };
  },

  /**
   * PATCH /api/v1/admin/users/:id/status
   * Suspend or reactivate user account status.
   */
  async updateUserStatus(
    token: string,
    userId: string,
    status: 'active' | 'suspended',
    activeRole = 'super_admin'
  ): Promise<AdminUserListItem> {
    return apiFetch<AdminUserListItem>(`/api/v1/admin/users/${userId}/status`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify({ status }),
    });
  },

  /**
   * GET /api/v1/admin/users/:id
   * Retrieve complete user record with populated roles.
   */
  async getUserById(
    token: string,
    userId: string,
    activeRole = 'super_admin'
  ): Promise<AdminUserListItem> {
    return apiFetch<AdminUserListItem>(`/api/v1/admin/users/${userId}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/admin/users
   * Provision user administratively.
   */
  async createUser(
    token: string,
    payload: {
      email: string;
      displayName: string;
      phone?: string;
      roleKey?: string;
      scopeType?: string;
      scopeIds?: string[];
    },
    activeRole = 'super_admin'
  ): Promise<AdminUserListItem> {
    return apiFetch<AdminUserListItem>('/api/v1/admin/users', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * PATCH /api/v1/admin/users/:id
   * Update user details administratively.
   */
  async updateUser(
    token: string,
    userId: string,
    payload: {
      displayName?: string;
      phone?: string;
      avatarAssetId?: string;
      status?: 'active' | 'suspended' | 'pending';
      roleKey?: string;
      scopeType?: string;
      scopeIds?: string[];
    },
    activeRole = 'super_admin'
  ): Promise<AdminUserListItem> {
    return apiFetch<AdminUserListItem>(`/api/v1/admin/users/${userId}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * DELETE /api/v1/admin/users/:id
   * Safe account deactivation / deletion.
   */
  async deleteUser(
    token: string,
    userId: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string; mode: 'deactivated' | 'deleted'; linkedRecordsCount: number }> {
    return apiFetch<{ message: string; mode: 'deactivated' | 'deleted'; linkedRecordsCount: number }>(
      `/api/v1/admin/users/${userId}`,
      {
        method: 'DELETE',
        token,
        activeRole,
      }
    );
  },

  /**
   * GET /api/v1/admin/users/:id/sessions
   * List sessions for user.
   */
  async listUserSessions(
    token: string,
    userId: string,
    activeRole = 'super_admin'
  ): Promise<any[]> {
    return apiFetch<any[]>(`/api/v1/admin/users/${userId}/sessions`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/admin/users/:id/sessions/revoke-all
   * Revoke all sessions for user.
   */
  async revokeAllUserSessions(
    token: string,
    userId: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string; revokedCount: number }> {
    return apiFetch<{ message: string; revokedCount: number }>(
      `/api/v1/admin/users/${userId}/sessions/revoke-all`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },

  /**
   * POST /api/v1/admin/users/:id/recovery
   * Initiate account recovery.
   */
  async initiateRecovery(
    token: string,
    userId: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string; email: string }> {
    return apiFetch<{ message: string; email: string }>(
      `/api/v1/admin/users/${userId}/recovery`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },

  /**
   * POST /api/v1/admin/users/sync-clerk
   * Synchronize registered Clerk identities into user directory.
   */
  async syncClerkUsers(
    token: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string; totalClerkUsers: number; createdCount: number; updatedCount: number }> {
    return apiFetch<{ message: string; totalClerkUsers: number; createdCount: number; updatedCount: number }>(
      '/api/v1/admin/users/sync-clerk',
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },

  /**
   * DELETE /api/v1/admin/users/:id/roles/:roleKey
   * Revoke an individual role assignment from a user.
   */
  async removeUserRole(
    token: string,
    userId: string,
    roleKey: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string; user: AdminUserListItem }> {
    return apiFetch<{ message: string; user: AdminUserListItem }>(
      `/api/v1/admin/users/${userId}/roles/${roleKey}`,
      {
        method: 'DELETE',
        token,
        activeRole,
      }
    );
  },

  /**
   * POST /api/v1/admin/users/:id/roles
   * Assign an individual role to a user.
   */
  async assignUserRole(
    token: string,
    userId: string,
    payload: { roleKey: string; scopeType?: string; scopeIds?: string[] },
    activeRole = 'super_admin'
  ): Promise<{ message: string; user: AdminUserListItem }> {
    return apiFetch<{ message: string; user: AdminUserListItem }>(
      `/api/v1/admin/users/${userId}/roles`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * GET /api/v1/admin/platform-managers
   * List platform managers with assigned cities and permissions.
   */
  async listPlatformManagers(
    token: string,
    options: PlatformManagerQueryOptions = {},
    activeRole = 'super_admin'
  ): Promise<PlatformManagersListResponse> {
    const params = new URLSearchParams();
    if (options.page) params.set('page', options.page.toString());
    if (options.limit) params.set('limit', options.limit.toString());
    if (options.city) params.set('city', options.city.trim());
    if (options.status) params.set('status', options.status);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const endpoint = `/api/v1/admin/platform-managers${qs}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (activeRole) headers['X-Active-Role'] = activeRole;

    const url = `${API_BASE_URL}${endpoint}`;
    let res: Response;
    try {
      res = await fetch(url, { method: 'GET', headers });
    } catch (netErr) {
      throw new ApiError(
        netErr instanceof Error ? netErr.message : 'Network error connecting to admin service.',
        'NETWORK_ERROR',
        0
      );
    }

    let json: {
      success?: boolean;
      data?: PlatformManagerSummary[];
      meta?: { pagination?: PlatformManagersListResponse['pagination'] };
      error?: { code?: string; message?: string };
    };

    try {
      json = await res.json();
    } catch {
      throw new ApiError('Failed to parse response from platform managers endpoint', 'INVALID_RESPONSE', res.status);
    }

    if (!res.ok || !json.success) {
      throw new ApiError(
        json.error?.message || 'Failed to list platform managers',
        json.error?.code || 'MANAGERS_FETCH_ERROR',
        res.status
      );
    }

    return {
      managers: (json.data || []) as PlatformManagerSummary[],
      pagination: json.meta?.pagination || {
        page: options.page || 1,
        limit: options.limit || 20,
        total: (json.data || []).length,
        totalPages: 1,
      },
    };
  },

  /**
   * POST /api/v1/admin/platform-managers
   * Create or reconcile a Platform Manager, assigning city scope and explicit grants.
   */
  async createPlatformManager(
    token: string,
    payload: CreatePlatformManagerPayload,
    activeRole = 'super_admin'
  ): Promise<PlatformManagerSummary> {
    return apiFetch<PlatformManagerSummary>('/api/v1/admin/platform-managers', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * PATCH /api/v1/admin/platform-managers/:id
   * Update Platform Manager assigned cities, permissions, or status.
   */
  async updatePlatformManager(
    token: string,
    managerId: string,
    payload: UpdatePlatformManagerPayload,
    activeRole = 'super_admin'
  ): Promise<PlatformManagerSummary> {
    return apiFetch<PlatformManagerSummary>(`/api/v1/admin/platform-managers/${managerId}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/health
   * Public health check endpoint for database and process status.
   */
  async getHealth(): Promise<{
    appName: string;
    environment: string;
    status: string;
    uptimeSeconds: number;
    timestamp: string;
    services: {
      process: { status: string };
      database: { status: string; readyState: number };
    };
  }> {
    return apiFetch<{
      appName: string;
      environment: string;
      status: string;
      uptimeSeconds: number;
      timestamp: string;
      services: {
        process: { status: string };
        database: { status: string; readyState: number };
      };
    }>('/api/v1/health');
  },
};
