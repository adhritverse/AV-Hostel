import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedHousekeepingTask,
  PropertyFoodConfig,
  SanitizedLaundryRequest,
} from '../types/property-services';

export const servicesApi = {
  // Housekeeping
  async createHousekeepingTask(
    payload: Record<string, unknown>,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedHousekeepingTask> {
    const res = await apiFetch<{ task: SanitizedHousekeepingTask }>(
      '/api/v1/services/housekeeping',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.task;
  },

  async listHousekeepingTasks(
    params: { propertyId?: string; status?: string; priority?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ tasks: SanitizedHousekeepingTask[]; pagination?: unknown }> {
    const query = new URLSearchParams();
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.status) query.set('status', params.status);
    if (params.priority) query.set('priority', params.priority);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetchEnvelope<SanitizedHousekeepingTask[]>(
      `/api/v1/services/housekeeping${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return { tasks: res.data || [], pagination: res.meta?.pagination };
  },

  async updateHousekeepingTask(
    id: string,
    payload: Record<string, unknown>,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedHousekeepingTask> {
    const res = await apiFetch<{ task: SanitizedHousekeepingTask }>(
      `/api/v1/services/housekeeping/${id}`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.task;
  },

  // Food Config
  async getFoodConfig(
    propertyId: string,
    token?: string | null,
    activeRole?: string | null
  ): Promise<PropertyFoodConfig> {
    const res = await apiFetch<{ config: PropertyFoodConfig }>(
      `/api/v1/services/food-config/${propertyId}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return res.config;
  },

  async updateFoodConfig(
    propertyId: string,
    payload: Record<string, unknown>,
    token?: string | null,
    activeRole?: string | null
  ): Promise<PropertyFoodConfig> {
    const res = await apiFetch<{ config: PropertyFoodConfig }>(
      `/api/v1/services/food-config/${propertyId}`,
      {
        method: 'PUT',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.config;
  },

  // Laundry
  async createLaundryRequest(
    payload: Record<string, unknown>,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedLaundryRequest> {
    const res = await apiFetch<{ request: SanitizedLaundryRequest }>(
      '/api/v1/services/laundry',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.request;
  },

  async listLaundryRequests(
    params: { propertyId?: string; tenantId?: string; status?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ requests: SanitizedLaundryRequest[]; pagination?: unknown }> {
    const query = new URLSearchParams();
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.tenantId) query.set('tenantId', params.tenantId);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetchEnvelope<SanitizedLaundryRequest[]>(
      `/api/v1/services/laundry${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return { requests: res.data || [], pagination: res.meta?.pagination };
  },

  async updateLaundryStatus(
    id: string,
    payload: Record<string, unknown>,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedLaundryRequest> {
    const res = await apiFetch<{ request: SanitizedLaundryRequest }>(
      `/api/v1/services/laundry/${id}`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.request;
  },
};
