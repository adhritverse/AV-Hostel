/**
 * AV-Hostel Enquiry API Service
 * Aligned with backend /api/v1/enquiries endpoints (SRS §4.5, Table 22).
 */

import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedEnquiry,
  CreateEnquiryPayload,
  UpdateEnquiryPayload,
  EnquiryQueryOptions,
  EnquiryListResponse,
  EnquiryPaginationInfo,
} from '../types/enquiry';
import { ROLE_KEYS } from '../types/auth';

export const enquiryApi = {
  /**
   * POST /api/v1/enquiries
   * Create an enquiry for an active property (strictly Student/Tenant role).
   */
  async createEnquiry(
    token: string,
    payload: CreateEnquiryPayload,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ message: string; enquiry: SanitizedEnquiry }> {
    return apiFetch<{ message: string; enquiry: SanitizedEnquiry }>('/api/v1/enquiries', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/enquiries
   * List enquiries visible to the caller's authorized scope (Student or Property Owner).
   */
  async listEnquiries(
    token: string,
    query?: EnquiryQueryOptions,
    activeRole?: string
  ): Promise<EnquiryListResponse> {
    const params = new URLSearchParams();
    if (query?.propertyId) params.set('propertyId', query.propertyId);
    if (query?.status) params.set('status', query.status);
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));

    const qs = params.toString();
    const env = await apiFetchEnvelope<SanitizedEnquiry[]>(`/api/v1/enquiries${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      activeRole,
    });

    const dataRecord = env.data as unknown as Record<string, unknown> | undefined;
    const enquiries = Array.isArray(env.data)
      ? env.data
      : Array.isArray(dataRecord?.enquiries)
      ? (dataRecord?.enquiries as SanitizedEnquiry[])
      : [];

    const pagination = (env.meta?.pagination || (dataRecord?.pagination as EnquiryPaginationInfo) || {
      page: query?.page || 1,
      limit: query?.limit || 20,
      total: enquiries.length,
      totalPages: Math.ceil(enquiries.length / (query?.limit || 20)) || 1,
    }) as EnquiryPaginationInfo;

    return { enquiries, pagination };
  },

  /**
   * GET /api/v1/enquiries/:id
   * Retrieve enquiry details with ownership & anti-probing checks.
   */
  async getEnquiry(
    token: string,
    id: string,
    activeRole?: string
  ): Promise<SanitizedEnquiry> {
    return apiFetch<SanitizedEnquiry>(`/api/v1/enquiries/${id}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * PATCH /api/v1/enquiries/:id
   * Update enquiry status or response notes (Owner/Staff workflow).
   */
  async updateEnquiry(
    token: string,
    id: string,
    payload: UpdateEnquiryPayload,
    activeRole?: string
  ): Promise<{ message: string; enquiry: SanitizedEnquiry }> {
    return apiFetch<{ message: string; enquiry: SanitizedEnquiry }>(`/api/v1/enquiries/${id}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * Alias for updateEnquiry
   */
  async updateEnquiryStatus(
    token: string,
    id: string,
    payload: UpdateEnquiryPayload,
    activeRole?: string
  ): Promise<{ message: string; enquiry: SanitizedEnquiry }> {
    return enquiryApi.updateEnquiry(token, id, payload, activeRole);
  },
};
