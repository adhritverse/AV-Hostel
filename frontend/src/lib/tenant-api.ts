/**
 * AV-Hostel Tenant API Client Service
 * Aligned with backend /api/v1/tenants endpoints (SRS §4.5, Table 23, Table 24).
 */

import { apiFetch, API_BASE_URL, ApiError } from './api-client';
import {
  SanitizedTenant,
  CreateTenantPayload,
  CreateTenantResponse,
  UpdateTenantPayload,
  TenantQueryOptions,
  TenantListResponse,
  TenantPaginationInfo,
  MyStayResponse,
} from '../types/tenant';
import {
  SanitizedTenantDocument,
  AttachTenantDocumentPayload,
  VerifyTenantDocumentPayload,
  DocumentAccessResponse,
  UploadSignatureResponse,
} from '../types/document';
import { ROLE_KEYS } from '../types/auth';

export const tenantApi = {
  /**
   * POST /api/v1/tenants
   * Create a tenant record (Owner / assigned staff grant, SRS Table 23).
   */
  async createTenant(
    token: string,
    payload: CreateTenantPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<CreateTenantResponse> {
    return apiFetch<CreateTenantResponse>('/api/v1/tenants', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/tenants/my-stay
   * Retrieve resident stay, room/bed, invoices, and notices for the authenticated student.
   */
  async getMyStay(
    token: string,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<MyStayResponse> {
    return apiFetch<MyStayResponse>('/api/v1/tenants/my-stay', {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/tenants
   * List tenants visible within caller's authorized scope (Student, Owner, Warden).
   */
  async listTenants(
    token: string,
    query?: TenantQueryOptions,
    activeRole?: string
  ): Promise<TenantListResponse> {
    const params = new URLSearchParams();
    if (query?.propertyId) params.set('propertyId', query.propertyId);
    if (query?.status) params.set('status', query.status);
    if (query?.search) params.set('search', query.search);
    if (query?.withoutActiveAllocation !== undefined) params.set('withoutActiveAllocation', String(query.withoutActiveAllocation));
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));

    const qs = params.toString();
    const endpoint = `/api/v1/tenants${qs ? `?${qs}` : ''}`;
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (activeRole) headers['X-Active-Role'] = activeRole;

    let res: Response;
    try {
      res = await fetch(url, { method: 'GET', headers });
    } catch (netErr) {
      throw new ApiError(
        netErr instanceof Error ? netErr.message : 'Network error connecting to tenant service.',
        'NETWORK_ERROR',
        0
      );
    }

    let json: { success?: boolean; data?: SanitizedTenant[]; meta?: { pagination?: TenantPaginationInfo }; error?: { code?: string; message?: string } };
    try {
      json = await res.json();
    } catch {
      throw new ApiError('Failed to parse response from tenants endpoint', 'INVALID_RESPONSE', res.status);
    }

    if (!res.ok || !json.success) {
      throw new ApiError(
        json.error?.message || 'Failed to fetch tenants',
        json.error?.code || 'FETCH_ERROR',
        res.status
      );
    }

    const tenants = (json.data || []) as SanitizedTenant[];
    const pagination = (json.meta?.pagination || {
      page: query?.page || 1,
      limit: query?.limit || 20,
      total: tenants.length,
      totalPages: Math.ceil(tenants.length / (query?.limit || 20)) || 1,
    }) as TenantPaginationInfo;

    return { tenants, pagination };
  },

  /**
   * GET /api/v1/tenants/:id
   * Retrieve single tenant detail with anti-probing 404 (SRS Table 23).
   */
  async getTenant(
    token: string,
    id: string,
    activeRole?: string
  ): Promise<SanitizedTenant> {
    return apiFetch<SanitizedTenant>(`/api/v1/tenants/${id}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * PATCH /api/v1/tenants/:id
   * Update tenant record (Staff or Student own profile subset, SRS Table 23).
   */
  async updateTenant(
    token: string,
    id: string,
    payload: UpdateTenantPayload,
    activeRole?: string
  ): Promise<{ message: string; tenant: SanitizedTenant }> {
    return apiFetch<{ message: string; tenant: SanitizedTenant }>(`/api/v1/tenants/${id}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * POST /api/v1/tenants/:id/documents/upload-auth
   * Generate signed Cloudinary upload parameters for tenant documents (SRS Table 24).
   */
  async getTenantUploadAuth(
    token: string,
    tenantId: string,
    activeRole?: string
  ): Promise<UploadSignatureResponse> {
    const res = await apiFetch<{ uploadAuth?: UploadSignatureResponse } | UploadSignatureResponse>(
      `/api/v1/tenants/${tenantId}/documents/upload-auth`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
    return (res as { uploadAuth?: UploadSignatureResponse })?.uploadAuth || (res as UploadSignatureResponse);
  },

  /**
   * POST /api/v1/tenants/:id/documents
   * Attach an uploaded document reference to tenant record (SRS §7.7, §10).
   */
  async attachTenantDocument(
    token: string,
    tenantId: string,
    payload: AttachTenantDocumentPayload,
    activeRole?: string
  ): Promise<{ message: string; document: SanitizedTenantDocument }> {
    return apiFetch<{ message: string; document: SanitizedTenantDocument }>(
      `/api/v1/tenants/${tenantId}/documents`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * GET /api/v1/tenants/:id/documents
   * List all documents attached to a tenant (SRS Table 24).
   */
  async listTenantDocuments(
    token: string,
    tenantId: string,
    activeRole?: string
  ): Promise<SanitizedTenantDocument[]> {
    return apiFetch<SanitizedTenantDocument[]>(`/api/v1/tenants/${tenantId}/documents`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/tenants/:id/documents/:docId/access
   * Issue short-lived signed access URL for private tenant document (SRS Table 24).
   */
  async getTenantDocumentAccess(
    token: string,
    tenantId: string,
    docId: string,
    activeRole?: string
  ): Promise<DocumentAccessResponse> {
    return apiFetch<DocumentAccessResponse>(`/api/v1/tenants/${tenantId}/documents/${docId}/access`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * PATCH /api/v1/tenants/:id/documents/:docId/verify
   * Approve or reject a submitted tenant document (Owner / Warden / Super Admin).
   */
  async verifyTenantDocument(
    token: string,
    tenantId: string,
    docId: string,
    payload: VerifyTenantDocumentPayload,
    activeRole?: string
  ): Promise<{ message: string; document: SanitizedTenantDocument }> {
    return apiFetch<{ message: string; document: SanitizedTenantDocument }>(
      `/api/v1/tenants/${tenantId}/documents/${docId}/verify`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * DELETE /api/v1/tenants/:id/documents/:docId
   * Soft-delete a tenant document reference (SRS Table 24).
   */
  async deleteTenantDocument(
    token: string,
    tenantId: string,
    docId: string,
    activeRole?: string
  ): Promise<{ message: string; id: string }> {
    return apiFetch<{ message: string; id: string }>(`/api/v1/tenants/${tenantId}/documents/${docId}`, {
      method: 'DELETE',
      token,
      activeRole,
    });
  },
};
