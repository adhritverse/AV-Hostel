import { apiFetch } from './api-client';
import { ROLE_KEYS } from '../types/auth';
import {
  AssignHostelOwnerPayload,
  AssignWardenPayload,
  DelegationCandidate,
  DelegatedOwnerSummary,
  DelegatedWardenSummary,
  DelegationInvitationSummary,
  EmailLookupResult,
  InviteHostelOwnerPayload,
  InviteWardenPayload,
  ListCityOwnersResponse,
  ListInvitationsResponse,
  ListOwnerWardensResponse,
  UpdateWardenPropertiesPayload,
} from '../types/delegation';

export const delegationApi = {
  // ── Platform Manager -> Hostel Owner Delegation ──────────────────────────────────────────
  async searchOwnerCandidates(
    token: string,
    search?: string,
    limit = 20,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<DelegationCandidate[]> {
    const params = new URLSearchParams();
    if (search?.trim()) params.set('search', search.trim());
    params.set('limit', String(limit));
    return apiFetch<DelegationCandidate[]>(
      `/api/v1/delegation/owners/candidates?${params.toString()}`,
      { method: 'GET', token, activeRole }
    );
  },

  async listCityOwners(
    token: string,
    options: { search?: string; city?: string; page?: number; limit?: number } = {},
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<ListCityOwnersResponse> {
    const params = new URLSearchParams();
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.city?.trim()) params.set('city', options.city.trim());
    if (options.page) params.set('page', String(options.page));
    if (options.limit) params.set('limit', String(options.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ListCityOwnersResponse>(`/api/v1/delegation/owners${qs}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  async assignHostelOwner(
    token: string,
    payload: AssignHostelOwnerPayload,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<{ message: string; owner: DelegatedOwnerSummary }> {
    return apiFetch<{ message: string; owner: DelegatedOwnerSummary }>(
      '/api/v1/delegation/owners',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  async lookupOwnerByEmail(
    token: string,
    email: string,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<EmailLookupResult> {
    const params = new URLSearchParams({ email: email.trim() });
    return apiFetch<EmailLookupResult>(
      `/api/v1/delegation/owners/lookup?${params.toString()}`,
      { method: 'GET', token, activeRole }
    );
  },

  async revokeHostelOwner(
    token: string,
    userId: string,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<{ message: string; userId: string; revertedRoleKey: string }> {
    return apiFetch<{ message: string; userId: string; revertedRoleKey: string }>(
      `/api/v1/delegation/owners/${encodeURIComponent(userId)}`,
      { method: 'DELETE', token, activeRole }
    );
  },

  async listOwnerInvitations(
    token: string,
    options: { status?: string; city?: string; search?: string; page?: number; limit?: number } = {},
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<ListInvitationsResponse> {
    const params = new URLSearchParams();
    if (options.status) params.set('status', options.status);
    if (options.city) params.set('city', options.city);
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.page) params.set('page', String(options.page));
    if (options.limit) params.set('limit', String(options.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ListInvitationsResponse>(`/api/v1/delegation/owners/invitations${qs}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  async inviteHostelOwner(
    token: string,
    payload: InviteHostelOwnerPayload,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<{ message: string; invitation: DelegationInvitationSummary }> {
    return apiFetch<{ message: string; invitation: DelegationInvitationSummary }>(
      '/api/v1/delegation/owners/invitations',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  async resendOwnerInvitation(
    token: string,
    invitationId: string,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<{ message: string; invitation: DelegationInvitationSummary }> {
    return apiFetch<{ message: string; invitation: DelegationInvitationSummary }>(
      `/api/v1/delegation/owners/invitations/${encodeURIComponent(invitationId)}/resend`,
      { method: 'POST', token, activeRole }
    );
  },

  async revokeOwnerInvitation(
    token: string,
    invitationId: string,
    activeRole: string = ROLE_KEYS.PLATFORM_MANAGER
  ): Promise<{ message: string; invitation: DelegationInvitationSummary }> {
    return apiFetch<{ message: string; invitation: DelegationInvitationSummary }>(
      `/api/v1/delegation/owners/invitations/${encodeURIComponent(invitationId)}`,
      { method: 'DELETE', token, activeRole }
    );
  },

  // ── Hostel Owner -> Hostel Warden Delegation ─────────────────────────────────────────────
  async searchWardenCandidates(
    token: string,
    search?: string,
    limit = 20,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<DelegationCandidate[]> {
    const params = new URLSearchParams();
    if (search?.trim()) params.set('search', search.trim());
    params.set('limit', String(limit));
    return apiFetch<DelegationCandidate[]>(
      `/api/v1/delegation/wardens/candidates?${params.toString()}`,
      { method: 'GET', token, activeRole }
    );
  },

  async listOwnerWardens(
    token: string,
    options: { search?: string; propertyId?: string; page?: number; limit?: number } = {},
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<ListOwnerWardensResponse> {
    const params = new URLSearchParams();
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.propertyId?.trim()) params.set('propertyId', options.propertyId.trim());
    if (options.page) params.set('page', String(options.page));
    if (options.limit) params.set('limit', String(options.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ListOwnerWardensResponse>(`/api/v1/delegation/wardens${qs}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  async assignWarden(
    token: string,
    payload: AssignWardenPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; warden: DelegatedWardenSummary }> {
    return apiFetch<{ message: string; warden: DelegatedWardenSummary }>(
      '/api/v1/delegation/wardens',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  async updateWardenProperties(
    token: string,
    userId: string,
    payload: UpdateWardenPropertiesPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; warden: DelegatedWardenSummary }> {
    return apiFetch<{ message: string; warden: DelegatedWardenSummary }>(
      `/api/v1/delegation/wardens/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  async removeWarden(
    token: string,
    userId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; userId: string; revertedRoleKey: string }> {
    return apiFetch<{ message: string; userId: string; revertedRoleKey: string }>(
      `/api/v1/delegation/wardens/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        token,
        activeRole,
      }
    );
  },

  async lookupWardenByEmail(
    token: string,
    email: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<EmailLookupResult> {
    const params = new URLSearchParams({ email: email.trim() });
    return apiFetch<EmailLookupResult>(
      `/api/v1/delegation/wardens/lookup?${params.toString()}`,
      { method: 'GET', token, activeRole }
    );
  },

  async listWardenInvitations(
    token: string,
    options: { status?: string; search?: string; page?: number; limit?: number } = {},
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<ListInvitationsResponse> {
    const params = new URLSearchParams();
    if (options.status) params.set('status', options.status);
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.page) params.set('page', String(options.page));
    if (options.limit) params.set('limit', String(options.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ListInvitationsResponse>(`/api/v1/delegation/wardens/invitations${qs}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  async inviteWarden(
    token: string,
    payload: InviteWardenPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; invitation: DelegationInvitationSummary }> {
    return apiFetch<{ message: string; invitation: DelegationInvitationSummary }>(
      '/api/v1/delegation/wardens/invitations',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  async revokeWardenInvitation(
    token: string,
    invitationId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; invitation: DelegationInvitationSummary }> {
    return apiFetch<{ message: string; invitation: DelegationInvitationSummary }>(
      `/api/v1/delegation/wardens/invitations/${encodeURIComponent(invitationId)}`,
      { method: 'DELETE', token, activeRole }
    );
  },
};
