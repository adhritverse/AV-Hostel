'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '@/components/shell/AppShell';
import { useWorkspace } from '@/hooks/useWorkspace';
import { analyticsApi } from '@/lib/analytics-api';
import { ROLE_KEYS } from '@/types/auth';
import {
  SuperAdminAnalytics,
  PlatformManagerAnalytics,
  OwnerAnalytics,
  WardenAnalytics,
  StudentAnalytics,
  ExportReportType,
} from '@/types/analytics';

import { SuperAdminAnalyticsView } from '@/components/analytics/SuperAdminAnalyticsView';
import { PlatformManagerAnalyticsView } from '@/components/analytics/PlatformManagerAnalyticsView';
import { OwnerAnalyticsView } from '@/components/analytics/OwnerAnalyticsView';
import { WardenAnalyticsView } from '@/components/analytics/WardenAnalyticsView';
import { StudentAnalyticsView } from '@/components/analytics/StudentAnalyticsView';

export default function WorkspaceAnalyticsPage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [period, setPeriod] = useState<'today' | '7d' | '30d' | '90d' | 'all_time'>('30d');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingReport, setDownloadingReport] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await analyticsApi.getOverview(
        token,
        { period },
        activeRoleKey || undefined
      );
      setData(res);
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Failed to aggregate business intelligence.');
    } finally {
      setLoading(false);
    }
  }, [getToken, activeRoleKey, period]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleDownload = async (reportType: ExportReportType) => {
    try {
      setDownloadingReport(reportType);
      const token = (await getToken()) || '';
      await analyticsApi.downloadReport(token, reportType, { period }, activeRoleKey || undefined);
    } catch (err: any) {
      alert(`Report download error: ${err.message || 'Unknown error'}`);
    } finally {
      setDownloadingReport(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
        {/* Header Band */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[11px] font-mono tracking-wider uppercase px-2 py-0.5 rounded bg-slate-900 text-white font-semibold">
                BI & Analytics
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Scope: {activeRoleKey ? activeRoleKey.replace(/_/g, ' ').toUpperCase() : 'RESOLVING'}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Analytics & Reporting Foundation
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Authoritative telemetry, occupancy status, collection reconciliations, and verified operational intelligence.
            </p>
          </div>

          {/* Time Filter Controls & Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200/70">
              {(['today', '7d', '30d', '90d', 'all_time'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                    period === p
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p === 'all_time' ? 'All Time' : p.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Role-Specific Report Download Button */}
            {activeRoleKey === ROLE_KEYS.SUPER_ADMIN && (
              <button
                onClick={() => handleDownload('subscriptions_commissions')}
                disabled={!!downloadingReport}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {downloadingReport ? 'Exporting...' : 'Export Platform CSV'}
              </button>
            )}

            {(activeRoleKey === ROLE_KEYS.HOSTEL_OWNER || activeRoleKey === ROLE_KEYS.SUPER_ADMIN) && (
              <button
                onClick={() => handleDownload('rent_collection')}
                disabled={!!downloadingReport}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {downloadingReport ? 'Exporting...' : 'Export Collections CSV'}
              </button>
            )}

            <button
              onClick={() => handleDownload('occupancy_inventory')}
              disabled={!!downloadingReport}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              {downloadingReport ? 'Exporting...' : 'Export Occupancy CSV'}
            </button>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-700 hover:underline font-bold">
              Dismiss
            </button>
          </div>
        )}

        {/* Loading State Skeleton */}
        {loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-slate-100 rounded-xl border border-slate-200/80" />
              ))}
            </div>
            <div className="h-64 bg-slate-100 rounded-xl border border-slate-200/80 animate-pulse" />
          </div>
        )}

        {/* Active Role Analytics View */}
        {!loading && data && (
          <>
            {activeRoleKey === ROLE_KEYS.SUPER_ADMIN && (
              <SuperAdminAnalyticsView data={data as SuperAdminAnalytics} />
            )}

            {activeRoleKey === ROLE_KEYS.PLATFORM_MANAGER && (
              <PlatformManagerAnalyticsView data={data as PlatformManagerAnalytics} />
            )}

            {activeRoleKey === ROLE_KEYS.HOSTEL_OWNER && (
              <OwnerAnalyticsView data={data as OwnerAnalytics} />
            )}

            {activeRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN && (
              <WardenAnalyticsView data={data as WardenAnalytics} />
            )}

            {activeRoleKey === ROLE_KEYS.STUDENT_TENANT && (
              <StudentAnalyticsView data={data as StudentAnalytics} />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
