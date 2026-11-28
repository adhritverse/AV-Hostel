import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SubscriptionPlan,
  Subscription,
  Commission,
} from '../types/monetization';

export const monetizationApi = {
  // Plans
  async listPlans(token?: string | null, activeRole?: string | null): Promise<SubscriptionPlan[]> {
    const res = await apiFetch<{ plans: SubscriptionPlan[] }>(
      '/api/v1/monetization/plans',
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return res.plans;
  },

  async createPlan(payload: any, token?: string | null, activeRole?: string | null): Promise<SubscriptionPlan> {
    const res = await apiFetch<{ plan: SubscriptionPlan }>(
      '/api/v1/monetization/plans',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.plan;
  },

  // Subscriptions
  async listSubscriptions(
    params: { ownerId?: string; status?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ subscriptions: Subscription[]; pagination?: any }> {
    const query = new URLSearchParams();
    if (params.ownerId) query.set('ownerId', params.ownerId);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetchEnvelope<Subscription[]>(
      `/api/v1/monetization/subscriptions${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return { subscriptions: res.data || [], pagination: res.meta?.pagination };
  },

  async assignSubscription(payload: any, token?: string | null, activeRole?: string | null): Promise<Subscription> {
    const res = await apiFetch<{ subscription: Subscription }>(
      '/api/v1/monetization/subscriptions',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.subscription;
  },

  async changeSubscriptionPlan(
    id: string,
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<Subscription> {
    const res = await apiFetch<{ subscription: Subscription }>(
      `/api/v1/monetization/subscriptions/${id}/plan`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.subscription;
  },

  // Commissions
  async listCommissions(
    params: { ownerId?: string; propertyId?: string; status?: string; page?: number; limit?: number } = {},
    token?: string | null,
    activeRole?: string | null
  ): Promise<{ commissions: Commission[]; pagination?: any }> {
    const query = new URLSearchParams();
    if (params.ownerId) query.set('ownerId', params.ownerId);
    if (params.propertyId) query.set('propertyId', params.propertyId);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    const qs = query.toString();
    const res = await apiFetchEnvelope<Commission[]>(
      `/api/v1/monetization/commissions${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        token,
        activeRole,
      }
    );
    return { commissions: res.data || [], pagination: res.meta?.pagination };
  },

  async calculateCommission(payload: any, token?: string | null, activeRole?: string | null): Promise<Commission> {
    const res = await apiFetch<{ commission: Commission }>(
      '/api/v1/monetization/commissions/calculate',
      {
        method: 'POST',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.commission;
  },

  async updateCommissionStatus(
    id: string,
    payload: any,
    token?: string | null,
    activeRole?: string | null
  ): Promise<Commission> {
    const res = await apiFetch<{ commission: Commission }>(
      `/api/v1/monetization/commissions/${id}/status`,
      {
        method: 'PATCH',
        token,
        activeRole,
        body: JSON.stringify(payload),
      }
    );
    return res.commission;
  },
};
