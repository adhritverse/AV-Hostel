/**
 * AV-Hostel Owner Profile & KYC API Service
 * Aligned with backend /api/v1/owner endpoints (SRS §4.4, §7.4).
 */

import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedOwnerProfile,
  OnboardingStateSummary,
  CreateOwnerProfilePayload,
  UpdateOwnerProfilePayload,
} from '../types/owner';
import { ROLE_KEYS } from '../types/auth';

export const ownerApi = {
  /**
   * GET /api/v1/owner/profile
   * Retrieve current Owner's profile and onboarding state.
   */
  async getProfile(
    token: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<SanitizedOwnerProfile> {
    return apiFetch<SanitizedOwnerProfile>('/api/v1/owner/profile', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/owner/profile
   * Initialize Owner profile for authenticated user.
   */
  async initializeProfile(
    token: string,
    payload: CreateOwnerProfilePayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; profile: SanitizedOwnerProfile }> {
    return apiFetch<{ message: string; profile: SanitizedOwnerProfile }>('/api/v1/owner/profile', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * PATCH /api/v1/owner/profile
   * Update permitted fields of the authenticated Owner's profile.
   */
  async updateProfile(
    token: string,
    payload: UpdateOwnerProfilePayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; profile: SanitizedOwnerProfile }> {
    return apiFetch<{ message: string; profile: SanitizedOwnerProfile }>('/api/v1/owner/profile', {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/owner/onboarding/status
   * Retrieve Owner onboarding completeness and verification status.
   */
  async getOnboardingStatus(
    token: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<OnboardingStateSummary> {
    return apiFetch<OnboardingStateSummary>('/api/v1/owner/onboarding/status', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/owner/kyc/upload-signature
   * Request signed Cloudinary upload parameters with server-derived ownership metadata.
   */
  async getKycUploadSignature(
    token: string,
    payload: { mimeType?: string },
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ uploadAuth: Record<string, unknown> }> {
    return apiFetch<{ uploadAuth: Record<string, unknown> }>('/api/v1/owner/kyc/upload-signature', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/owner/onboarding/queue
   * List owners in onboarding and KYC review queue (SRS §4.2, §4.3).
   */
  async listOnboardingQueue(
    token: string,
    options: { status?: string; search?: string; page?: number; limit?: number } = {},
    activeRole?: string
  ): Promise<{ items: any[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const params = new URLSearchParams();
    if (options.status) params.append('status', options.status);
    if (options.search) params.append('search', options.search);
    if (options.page) params.append('page', options.page.toString());
    if (options.limit) params.append('limit', options.limit.toString());

    const qs = params.toString() ? `?${params.toString()}` : '';
    const envelope = await apiFetchEnvelope<any[]>(
      `/api/v1/owner/onboarding/queue${qs}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return {
      items: Array.isArray(envelope.data) ? envelope.data : (envelope.data as any)?.items || [],
      pagination: envelope.meta?.pagination || { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
  },

  /**
   * POST /api/v1/owner/onboarding/:ownerProfileId/review
   * Issue authoritative decision on owner KYC.
   */
  async reviewOwnerKyc(
    token: string,
    ownerProfileId: string,
    payload: { status: 'verified' | 'rejected' | 'pending'; reason?: string },
    activeRole?: string
  ): Promise<{ message: string; profile: SanitizedOwnerProfile }> {
    return apiFetch<{ message: string; profile: SanitizedOwnerProfile }>(
      `/api/v1/owner/onboarding/${ownerProfileId}/review`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },
};
