import { apiFetch, ApiError, API_BASE_URL } from './api-client';
import {
  City,
  CitiesListResponse,
  CityQueryOptions,
  CreateCityPayload,
  UpdateCityPayload,
} from '../types/city';

// In-memory cache for active cities dropdown to avoid redundant roundtrips
let cachedActiveCities: City[] | null = null;
let activeCitiesFetchPromise: Promise<City[]> | null = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute cache

export const cityApi = {
  /**
   * GET /api/v1/cities
   * Public or authenticated retrieval of active cities for dropdowns.
   * forceRefresh bypasses the client-side TTL cache.
   */
  async getActiveCities(
    options: CityQueryOptions = {},
    forceRefresh = false
  ): Promise<City[]> {
    const isDefaultQuery =
      !options.search &&
      !options.state &&
      !options.country &&
      (!options.status || options.status === 'active');

    const now = Date.now();
    if (
      !forceRefresh &&
      isDefaultQuery &&
      cachedActiveCities &&
      now - lastCacheTime < CACHE_TTL_MS
    ) {
      return cachedActiveCities;
    }

    if (!forceRefresh && isDefaultQuery && activeCitiesFetchPromise) {
      return activeCitiesFetchPromise;
    }

    const params = new URLSearchParams();
    if (options.search) params.set('search', options.search.trim());
    if (options.state) params.set('state', options.state.trim());
    if (options.country) params.set('country', options.country.trim());
    params.set('status', 'active');
    params.set('limit', (options.limit || 200).toString());

    const qs = params.toString() ? `?${params.toString()}` : '';
    const promise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/cities${qs}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        });

        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new ApiError(
            json.error?.message || 'Failed to fetch cities',
            json.error?.code || 'CITIES_FETCH_ERROR',
            res.status
          );
        }

        const cities = (json.data || []).map((c: Record<string, unknown>) => ({
          id: (c._id || c.id) as string,
          name: c.name as string,
          state: c.state as string,
          stateCode: c.stateCode as string,
          country: c.country as string,
          countryCode: c.countryCode,
          status: c.status,
        }));

        if (isDefaultQuery) {
          cachedActiveCities = cities;
          lastCacheTime = Date.now();
        }

        return cities;
      } finally {
        activeCitiesFetchPromise = null;
      }
    })();

    if (isDefaultQuery) {
      activeCitiesFetchPromise = promise;
    }

    return promise;
  },

  /**
   * Invalidate active cities cache (called whenever a city is created, updated, or deactivated).
   */
  clearCache() {
    cachedActiveCities = null;
    activeCitiesFetchPromise = null;
    lastCacheTime = 0;
  },

  /**
   * Super Admin: GET /api/v1/admin/cities
   */
  async listAdminCities(
    token: string,
    options: CityQueryOptions = {},
    activeRole = 'super_admin'
  ): Promise<CitiesListResponse> {
    const params = new URLSearchParams();
    if (options.page) params.set('page', options.page.toString());
    if (options.limit) params.set('limit', options.limit.toString());
    if (options.search) params.set('search', options.search.trim());
    if (options.state) params.set('state', options.state.trim());
    if (options.status) params.set('status', options.status);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const endpoint = `/api/v1/admin/cities${qs}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (activeRole) headers['X-Active-Role'] = activeRole;

    const res = await fetch(`${API_BASE_URL}${endpoint}`, { method: 'GET', headers });
    const json = await res.json();

    if (!res.ok || !json.success) {
      throw new ApiError(
        json.error?.message || 'Failed to list admin cities',
        json.error?.code || 'ADMIN_CITIES_FETCH_ERROR',
        res.status
      );
    }

    return {
      cities: (json.data || []).map((c: Record<string, unknown>) => ({
        id: (c._id || c.id) as string,
        name: c.name as string,
        normalizedName: c.normalizedName as string,
        state: c.state as string,
        stateCode: c.stateCode as string,
        country: c.country,
        countryCode: c.countryCode,
        status: c.status,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        createdBy: c.createdBy,
        updatedBy: c.updatedBy,
        propertyCount: c.propertyCount || 0,
        platformManagerCount: c.platformManagerCount || 0,
      })),
      pagination: json.meta?.pagination || {
        page: options.page || 1,
        limit: options.limit || 50,
        total: (json.data || []).length,
        totalPages: 1,
      },
    };
  },

  /**
   * Super Admin: POST /api/v1/admin/cities
   */
  async createCity(
    token: string,
    payload: CreateCityPayload,
    activeRole = 'super_admin'
  ): Promise<City> {
    cityApi.clearCache();
    return apiFetch<City>('/api/v1/admin/cities', {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * Super Admin: PATCH /api/v1/admin/cities/:id
   */
  async updateCity(
    token: string,
    cityId: string,
    payload: UpdateCityPayload,
    activeRole = 'super_admin'
  ): Promise<City> {
    cityApi.clearCache();
    return apiFetch<City>(`/api/v1/admin/cities/${cityId}`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * Super Admin: PATCH /api/v1/admin/cities/:id/status
   */
  async updateCityStatus(
    token: string,
    cityId: string,
    status: 'active' | 'inactive',
    activeRole = 'super_admin'
  ): Promise<City> {
    cityApi.clearCache();
    return apiFetch<City>(`/api/v1/admin/cities/${cityId}/status`, {
      method: 'PATCH',
      token,
      activeRole,
      body: JSON.stringify({ status }),
    });
  },

  /**
   * Super Admin: DELETE /api/v1/admin/cities/:id
   */
  async deleteCity(
    token: string,
    cityId: string,
    activeRole = 'super_admin'
  ): Promise<{ message: string }> {
    cityApi.clearCache();
    return apiFetch<{ message: string }>(`/api/v1/admin/cities/${cityId}`, {
      method: 'DELETE',
      token,
      activeRole,
    });
  },
};
