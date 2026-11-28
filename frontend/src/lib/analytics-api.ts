import { apiFetch, API_BASE_URL } from './api-client';
import {
  AnyAnalyticsResponse,
  SuperAdminAnalytics,
  PlatformManagerAnalytics,
  OwnerAnalytics,
  WardenAnalytics,
  StudentAnalytics,
  MetricDefinition,
  ExportReportType,
} from '../types/analytics';

export interface AnalyticsQueryOptions {
  period?: 'today' | '7d' | '30d' | '90d' | 'custom' | 'all_time';
  startDate?: string;
  endDate?: string;
  propertyId?: string;
  city?: string;
}

export const analyticsApi = {
  /**
   * GET /api/v1/analytics/catalog
   */
  async getCatalog(token: string, activeRole?: string): Promise<{ catalog: MetricDefinition[]; totalMetrics: number }> {
    return apiFetch<{ catalog: MetricDefinition[]; totalMetrics: number }>('/api/v1/analytics/catalog', {
      token,
      activeRole,
    });
  },

  /**
   * GET /api/v1/analytics/overview
   */
  async getOverview<T = AnyAnalyticsResponse>(
    token: string,
    options: AnalyticsQueryOptions = {},
    activeRole?: string
  ): Promise<T> {
    const params = new URLSearchParams();
    if (options.period) params.set('period', options.period);
    if (options.startDate) params.set('startDate', options.startDate);
    if (options.endDate) params.set('endDate', options.endDate);
    if (options.propertyId) params.set('propertyId', options.propertyId);
    if (options.city) params.set('city', options.city);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<T>(`/api/v1/analytics/overview${queryString}`, {
      token,
      activeRole,
    });
  },

  /**
   * Helper to download CSV report
   */
  async downloadReport(
    token: string,
    reportType: ExportReportType,
    options: AnalyticsQueryOptions = {},
    activeRole?: string
  ): Promise<void> {
    const params = new URLSearchParams();
    params.set('reportType', reportType);
    params.set('format', 'csv');
    if (options.period) params.set('period', options.period);
    if (options.startDate) params.set('startDate', options.startDate);
    if (options.endDate) params.set('endDate', options.endDate);
    if (options.propertyId) params.set('propertyId', options.propertyId);
    if (options.city) params.set('city', options.city);

    const url = `${API_BASE_URL}/api/v1/analytics/export?${params.toString()}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (activeRole) {
      headers['X-Active-Role'] = activeRole;
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error?.message || `Report download failed (HTTP ${res.status})`);
    }

    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', `${reportType}_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
  },
};
