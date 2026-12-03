/**
 * AV-Hostel Backend API Client
 * Handles authenticated communication with the Express backend service.
 * Enforces standard API response envelope parsing and custom header requirements (X-Active-Role).
 */

import {
  ApiResponse,
  UserProfileResponse,
  WorkspacesListResponse,
  SetActiveWorkspaceResponse,
  UpdateProfilePayload,
  SanitizedUser,
  RoleKey,
} from '../types/auth';

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(message: string, code = 'API_ERROR', status = 500, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface ApiFetchOptions extends RequestInit {
  token?: string | null;
  activeRole?: RoleKey | string | null;
}

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5001'
).replace(/\/+$/, '');

export function buildApiUrl(endpoint: string): string {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  const cleanBase = API_BASE_URL.replace(/\/+$/, '');
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${cleanBase}${cleanPath}`;
}

/**
 * Underlying fetch transport with envelope unwrapping and error translation.
 */
export async function apiFetch<T>(
  endpoint: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { token, activeRole, headers = {}, ...restOptions } = options;

  const url = buildApiUrl(endpoint);

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  if (activeRole) {
    requestHeaders['X-Active-Role'] = activeRole;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...restOptions,
      headers: requestHeaders,
    });
  } catch (netErr) {
    throw new ApiError(
      netErr instanceof Error ? netErr.message : 'Network error connecting to backend service.',
      'NETWORK_ERROR',
      0
    );
  }

  let json: ApiResponse<T>;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      `Failed to parse response from ${endpoint} (HTTP ${response.status}).`,
      'INVALID_RESPONSE',
      response.status
    );
  }

  if (!response.ok || !json.success) {
    const errorCode = json.error?.code || 'HTTP_' + response.status;
    const errorMessage = json.error?.message || response.statusText || 'Request failed.';
    throw new ApiError(errorMessage, errorCode, response.status, json.error?.details);
  }

  return json.data as T;
}

export interface ApiEnvelope<T = unknown> {
  data: T;
  meta?: {
    requestId?: string;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
    [key: string]: unknown;
  };
}

export async function apiFetchEnvelope<T>(
  endpoint: string,
  options: ApiFetchOptions = {}
): Promise<ApiEnvelope<T>> {
  const { token, activeRole, headers = {}, ...restOptions } = options;

  const url = buildApiUrl(endpoint);

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  if (activeRole) {
    requestHeaders['X-Active-Role'] = activeRole;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...restOptions,
      headers: requestHeaders,
    });
  } catch (netErr) {
    throw new ApiError(
      netErr instanceof Error ? netErr.message : 'Network error connecting to backend service.',
      'NETWORK_ERROR',
      0
    );
  }

  let json: ApiResponse<T>;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      `Failed to parse response from ${endpoint} (HTTP ${response.status}).`,
      'INVALID_RESPONSE',
      response.status
    );
  }

  if (!response.ok || !json.success) {
    const errorCode = json.error?.code || 'HTTP_' + response.status;
    const errorMessage = json.error?.message || response.statusText || 'Request failed.';
    throw new ApiError(errorMessage, errorCode, response.status, json.error?.details);
  }

  return {
    data: json.data as T,
    meta: json.meta,
  };
}

/**
 * Typed user and workspace API methods.
 */
export const userApi = {
  /**
   * GET /api/v1/me
   */
  async getProfile(token: string, activeRole?: string | null): Promise<UserProfileResponse> {
    return apiFetch<UserProfileResponse>('/api/v1/me', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * PATCH /api/v1/me
   */
  async updateProfile(
    token: string,
    payload: UpdateProfilePayload,
    activeRole?: string | null
  ): Promise<{ message: string; user: SanitizedUser }> {
    return apiFetch<{ message: string; user: SanitizedUser }>('/api/v1/me', {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/me/workspaces
   */
  async getWorkspaces(token: string, activeRole?: string | null): Promise<WorkspacesListResponse> {
    return apiFetch<WorkspacesListResponse>('/api/v1/me/workspaces', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/me/active-workspace
   */
  async setActiveWorkspace(
    token: string,
    roleKey: RoleKey
  ): Promise<SetActiveWorkspaceResponse> {
    return apiFetch<SetActiveWorkspaceResponse>('/api/v1/me/active-workspace', {
      method: 'POST',
      token,
      body: JSON.stringify({ roleKey }),
    });
  },

  /**
   * POST /api/v1/me/reconcile-invitation
   */
  async reconcileInvitation(
    token: string
  ): Promise<{ accepted: boolean; profile: UserProfileResponse }> {
    return apiFetch<{ accepted: boolean; profile: UserProfileResponse }>(
      '/api/v1/me/reconcile-invitation',
      {
        method: 'POST',
        token,
      }
    );
  },
};
