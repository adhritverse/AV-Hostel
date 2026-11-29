/**
 * AV-Hostel Marketplace API Service
 * Aligned with backend /api/v1/marketplace and /api/v1/saved-properties endpoints (SRS §6.5, §7.5).
 */

import { apiFetch, apiFetchEnvelope, buildApiUrl, ApiError } from './api-client';
import {
  MarketplaceListResponse,
  MarketplacePropertyDetail,
  MarketplacePropertyCard,
  MarketplacePagination,
  MarketplaceQueryOptions,
  SavedPropertiesListResponse,
  SavedPropertyItem,
  MarketplacePaginationInfo,
} from '../types/marketplace';
import { ROLE_KEYS } from '../types/auth';

export const marketplaceApi = {
  /**
   * GET /api/v1/marketplace/properties
   * Public discovery endpoint for verified, active properties.
   */
  async searchProperties(query?: MarketplaceQueryOptions): Promise<MarketplaceListResponse> {
    const params = new URLSearchParams();
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));
    if (query?.search) params.set('search', query.search);
    if (query?.city) params.set('city', query.city);
    if (query?.locality) params.set('locality', query.locality);
    if (query?.genderCategory) params.set('genderCategory', query.genderCategory);
    if (query?.propertyType) params.set('propertyType', query.propertyType);
    if (query?.minPrice !== undefined) params.set('minPrice', String(query.minPrice));
    if (query?.maxPrice !== undefined) params.set('maxPrice', String(query.maxPrice));
    if (query?.availableOnly !== undefined) params.set('availableOnly', String(query.availableOnly));
    if (query?.sortBy) params.set('sortBy', query.sortBy);
    if (query?.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query?.amenities) {
      const amenitiesStr = Array.isArray(query.amenities)
        ? query.amenities.join(',')
        : query.amenities;
      params.set('amenities', amenitiesStr);
    }

    const qs = params.toString();
    const endpoint = `/api/v1/marketplace/properties${qs ? `?${qs}` : ''}`;
    const url = buildApiUrl(endpoint);

    let res: Response;
    try {
      res = await fetch(url, { method: 'GET' });
    } catch (netErr) {
      throw new ApiError(
        netErr instanceof Error ? netErr.message : 'Network error connecting to marketplace service.',
        'NETWORK_ERROR',
        0
      );
    }

    let json: { success?: boolean; data?: MarketplacePropertyCard[]; meta?: { pagination?: MarketplacePagination }; error?: { code?: string; message?: string } };
    try {
      json = await res.json();
    } catch {
      throw new ApiError('Failed to parse response from marketplace endpoint', 'INVALID_RESPONSE', res.status);
    }

    if (!res.ok || !json.success) {
      throw new ApiError(
        json.error?.message || 'Failed to fetch marketplace properties',
        json.error?.code || 'SEARCH_ERROR',
        res.status
      );
    }

    const properties = (json.data || []) as MarketplacePropertyCard[];
    const pagination = (json.meta?.pagination || {
      total: properties.length,
      page: query?.page || 1,
      limit: query?.limit || 12,
      totalPages: Math.ceil(properties.length / (query?.limit || 12)) || 1,
    }) as MarketplacePagination;

    return {
      properties,
      pagination,
    };
  },

  /**
   * Alias for searchProperties
   */
  async listProperties(query?: MarketplaceQueryOptions): Promise<MarketplaceListResponse> {
    return marketplaceApi.searchProperties(query);
  },

  /**
   * GET /api/v1/marketplace/properties/:slug
   * Public property details endpoint by unique slug.
   */
  async getPropertyBySlug(slug: string): Promise<MarketplacePropertyDetail> {
    return apiFetch<MarketplacePropertyDetail>(`/api/v1/marketplace/properties/${encodeURIComponent(slug)}`, {
      method: 'GET',
    });
  },

  /**
   * POST /api/v1/saved-properties/:propertyId
   * Save / bookmark property for authenticated Student/Tenant.
   */
  async saveProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ id: string; propertyId: string; savedAt: string; isNew: boolean }> {
    return apiFetch<{ id: string; propertyId: string; savedAt: string; isNew: boolean }>(
      `/api/v1/saved-properties/${propertyId}`,
      {
        method: 'POST',
        token,
        activeRole,
      }
    );
  },

  /**
   * DELETE /api/v1/saved-properties/:propertyId
   * Remove bookmarked property for authenticated Student/Tenant.
   */
  async removeSavedProperty(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ message: string; success: boolean }> {
    return apiFetch<{ message: string; success: boolean }>(
      `/api/v1/saved-properties/${propertyId}`,
      {
        method: 'DELETE',
        token,
        activeRole,
      }
    );
  },

  /**
   * GET /api/v1/saved-properties/:propertyId
   * Check if a property is saved by current student.
   */
  async checkIsSaved(
    token: string,
    propertyId: string,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ isSaved: boolean; savedId?: string }> {
    return apiFetch<{ isSaved: boolean; savedId?: string }>(
      `/api/v1/saved-properties/${propertyId}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
  },

  /**
   * GET /api/v1/saved-properties
   * Retrieve paginated saved properties for authenticated student.
   */
  async listSavedProperties(
    token: string,
    page: number = 1,
    limit: number = 20,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<SavedPropertiesListResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const env = await apiFetchEnvelope<SavedPropertyItem[]>(`/api/v1/saved-properties?${params.toString()}`, {
      method: 'GET',
      token,
      activeRole,
    });

    const dataRecord = env.data as unknown as Record<string, unknown> | undefined;
    const savedProperties = Array.isArray(env.data)
      ? env.data
      : Array.isArray(dataRecord?.savedProperties)
      ? (dataRecord?.savedProperties as SavedPropertyItem[])
      : [];

    const pagination = (env.meta?.pagination || (dataRecord?.pagination as MarketplacePaginationInfo) || {
      page,
      limit,
      total: savedProperties.length,
      totalPages: Math.ceil(savedProperties.length / limit) || 1,
    }) as MarketplacePaginationInfo;

    return { savedProperties, pagination };
  },
};

export const savedPropertiesApi = {
  saveProperty: marketplaceApi.saveProperty,
  removeSavedProperty: marketplaceApi.removeSavedProperty,
  checkSaved: marketplaceApi.checkIsSaved,
  checkIsSaved: marketplaceApi.checkIsSaved,
  listSavedProperties: marketplaceApi.listSavedProperties,
};
