/**
 * AV-Hostel Property Management API Service
 * Aligned with backend /api/v1/properties endpoints (SRS §4.4, §7.4).
 */

import { apiFetch } from './api-client';
import {
  Property,
  CreatePropertyPayload,
  UpdatePropertyPayload,
  AddPropertyMediaPayload,
  PropertyUploadAuthResult,
  ListingReadiness,
  ListingPreview,
} from '../types/property';
import { ROLE_KEYS } from '../types/auth';

export interface PropertyQueryOptions {
  page?: number;
  limit?: number;
  search?: string;
  city?: string;
  status?: string;
}

export const propertyApi = {
  /**
   * GET /api/v1/properties
   * List properties visible within caller's authorized scope.
   * Query parameters strictly align with backend propertyQuerySchema (SRS §5.3, §7.4).
   */
  async listProperties(
    token: string,
    query?: PropertyQueryOptions,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<Property[]> {
    const params = new URLSearchParams();
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));
    if (query?.search) params.set('search', query.search);
    if (query?.city) params.set('city', query.city);
    if (query?.status) params.set('status', query.status);

    const queryString = params.toString();
    const endpoint = `/api/v1/properties${queryString ? `?${queryString}` : ''}`;

    return apiFetch<Property[]>(endpoint, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/properties/:propertyId
   * Retrieve property details with ownership and scope enforcement.
   */
  async getProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<Property> {
    return apiFetch<Property>(`/api/v1/properties/${propertyId}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/properties
   * Create a new property draft under the authenticated Owner.
   */
  async createProperty(
    token: string,
    payload: CreatePropertyPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>('/api/v1/properties', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * PATCH /api/v1/properties/:propertyId
   * Update permitted fields of an owned property.
   */
  async updateProperty(
    token: string,
    propertyId: string,
    payload: UpdatePropertyPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>(`/api/v1/properties/${propertyId}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * POST /api/v1/properties/:propertyId/submit
   * Submit an eligible property draft for platform verification.
   */
  async submitProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>(
      `/api/v1/properties/${propertyId}/submit`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },

  /**
   * POST /api/v1/properties/:propertyId/media/upload-auth
   * Generate short-lived signed upload parameters for Cloudinary direct upload.
   */
  async getMediaUploadAuth(
    token: string,
    propertyId: string,
    category: 'image' | 'document' = 'image',
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; uploadAuth: PropertyUploadAuthResult }> {
    return apiFetch<{ message: string; uploadAuth: PropertyUploadAuthResult }>(
      `/api/v1/properties/${propertyId}/media/upload-auth`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify({ category }),
      }
    );
  },

  /**
   * POST /api/v1/properties/:propertyId/media
   * Attach media reference to owned property.
   */
  async addMedia(
    token: string,
    propertyId: string,
    payload: AddPropertyMediaPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>(
      `/api/v1/properties/${propertyId}/media`,
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * DELETE /api/v1/properties/:propertyId
   * Permanently archive/delete a property (Owner or Super Admin) and enqueue media cleanup.
   */
  async deleteProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; id: string; cleanupQueuedCount: number; skippedSharedCount: number }> {
    return apiFetch<{
      message: string;
      id: string;
      cleanupQueuedCount: number;
      skippedSharedCount: number;
    }>(`/api/v1/properties/${propertyId}`, {
      method: 'DELETE',
      token,
      activeRole,
    });
  },

  /**
   * DELETE /api/v1/properties/:propertyId/media/:mediaId
   * Remove media reference from owned property.
   */
  async removeMedia(
    token: string,
    propertyId: string,
    mediaId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>(
      `/api/v1/properties/${propertyId}/media/${mediaId}`,
      {
        method: 'DELETE',
        token,
        activeRole,
      }
    );
  },

  /**
   * GET /api/v1/properties/:propertyId/readiness
   * Evaluates listing readiness checklist and publishing eligibility.
   */
  async getReadiness(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<ListingReadiness> {
    return apiFetch<ListingReadiness>(`/api/v1/properties/${propertyId}/readiness`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/properties/:propertyId/preview
   * Returns sanitized listing preview for authorized owner.
   */
  async getPreview(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<ListingPreview> {
    return apiFetch<ListingPreview>(`/api/v1/properties/${propertyId}/preview`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/properties/:propertyId/publish
   * Atomically transitions draft -> active for verified properties.
   */
  async publishProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; property: Property }> {
    return apiFetch<{ message: string; property: Property }>(
      `/api/v1/properties/${propertyId}/publish`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },
};
