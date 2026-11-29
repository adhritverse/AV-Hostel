/**
 * AV-Hostel Visit API Service
 * Aligned with backend /api/v1/visits endpoints (SRS §4.5, Table 22).
 */

import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedVisit,
  CreateVisitPayload,
  UpdateVisitPayload,
  VisitQueryOptions,
  VisitListResponse,
  VisitPaginationInfo,
} from '../types/visit';
import { ROLE_KEYS } from '../types/auth';

export const visitApi = {
  /**
   * POST /api/v1/visits
   * Request a property visit (strictly Student/Tenant role).
   */
  async createVisit(
    token: string,
    payload: CreateVisitPayload,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ message: string; visit: SanitizedVisit }> {
    return apiFetch<{ message: string; visit: SanitizedVisit }>('/api/v1/visits', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/visits
   * List visits visible within caller's scope (Student, Owner, Warden).
   */
  async listVisits(
    token: string,
    query?: VisitQueryOptions,
    activeRole?: string
  ): Promise<VisitListResponse> {
    const params = new URLSearchParams();
    if (query?.propertyId) params.set('propertyId', query.propertyId);
    if (query?.status) params.set('status', query.status);
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));

    const qs = params.toString();
    const env = await apiFetchEnvelope<SanitizedVisit[]>(`/api/v1/visits${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      activeRole,
    });

    const dataRecord = env.data as unknown as Record<string, unknown> | undefined;
    const visits = Array.isArray(env.data)
      ? env.data
      : Array.isArray(dataRecord?.visits)
      ? (dataRecord?.visits as SanitizedVisit[])
      : [];

    const pagination = (env.meta?.pagination || (dataRecord?.pagination as VisitPaginationInfo) || {
      page: query?.page || 1,
      limit: query?.limit || 20,
      total: visits.length,
      totalPages: Math.ceil(visits.length / (query?.limit || 20)) || 1,
    }) as VisitPaginationInfo;

    return { visits, pagination };
  },

  /**
   * GET /api/v1/visits/:id
   * Retrieve visit details with anti-probing 404 enforcement.
   */
  async getVisit(
    token: string,
    id: string,
    activeRole?: string
  ): Promise<SanitizedVisit> {
    return apiFetch<SanitizedVisit>(`/api/v1/visits/${id}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * PATCH /api/v1/visits/:id
   * Update visit status:
   * - Student: cancel own visit (status: 'cancelled')
   * - Owner/Staff: schedule (status: 'scheduled', scheduledAt), complete, or cancel
   */
  async updateVisit(
    token: string,
    id: string,
    payload: UpdateVisitPayload,
    activeRole?: string
  ): Promise<{ message: string; visit: SanitizedVisit }> {
    return apiFetch<{ message: string; visit: SanitizedVisit }>(`/api/v1/visits/${id}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * Alias for updateVisit
   */
  async updateVisitStatus(
    token: string,
    id: string,
    payload: UpdateVisitPayload,
    activeRole?: string
  ): Promise<{ message: string; visit: SanitizedVisit }> {
    return visitApi.updateVisit(token, id, payload, activeRole);
  },
};
