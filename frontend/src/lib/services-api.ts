import { apiFetch } from './api-client';
import {
  SanitizedHousekeepingTask,
  PropertyFoodConfig,
  SanitizedLaundryRequest,
} from '../types/property-services';

export const servicesApi = {
  // Housekeeping
  async createHousekeepingTask(
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedHousekeepingTask> {
    const res = await apiFetch<{ task: SanitizedHousekeepingTask }>(
      '/api/v1/services/housekeeping',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.task;
  },

  async listHousekeepingTasks(
    params: { propertyId?: string; status?: string; priority?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ tasks: SanitizedHousekeepingTask[]; pagination?: any }> {
    const query = new URLSearchParams();
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.status) query.set('status', params.status);
    if (params.priority) query.set('priority', params.priority);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetch<SanitizedHousekeepingTask[]>(
      `/api/v1/services/housekeeping${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        headers: { ...(activeRole ? { 'X-Active-Role': activeRole } : {}) },
      },
      token
    );
    return { tasks: res.data || [], pagination: res.meta?.pagination };
  },

  async updateHousekeepingTask(
    id: string,
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedHousekeepingTask> {
    const res = await apiFetch<{ task: SanitizedHousekeepingTask }>(
      `/api/v1/services/housekeeping/${id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.task;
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
        headers: { ...(activeRole ? { 'X-Active-Role': activeRole } : {}) },
      },
      token
    );
    return res.data.config;
  },

  async updateFoodConfig(
    propertyId: string,
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<PropertyFoodConfig> {
    const res = await apiFetch<{ config: PropertyFoodConfig }>(
      `/api/v1/services/food-config/${propertyId}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.config;
  },

  // Laundry
  async createLaundryRequest(
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedLaundryRequest> {
    const res = await apiFetch<{ request: SanitizedLaundryRequest }>(
      '/api/v1/services/laundry',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.request;
  },

  async listLaundryRequests(
    params: { propertyId?: string; tenantId?: string; status?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ requests: SanitizedLaundryRequest[]; pagination?: any }> {
    const query = new URLSearchParams();
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.tenantId) query.set('tenantId', params.tenantId);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetch<SanitizedLaundryRequest[]>(
      `/api/v1/services/laundry${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        headers: { ...(activeRole ? { 'X-Active-Role': activeRole } : {}) },
      },
      token
    );
    return { requests: res.data || [], pagination: res.meta?.pagination };
  },

  async updateLaundryStatus(
    id: string,
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<SanitizedLaundryRequest> {
    const res = await apiFetch<{ request: SanitizedLaundryRequest }>(
      `/api/v1/services/laundry/${id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(activeRole ? { 'X-Active-Role': activeRole } : {}),
        },
        body: JSON.stringify(payload),
      },
      token
    );
    return res.data.request;
  },
};
