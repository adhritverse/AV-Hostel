'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { adminApi } from '../../lib/admin-api';
import { analyticsApi } from '../../lib/analytics-api';
import { SuperAdminDashboardData } from '../../types/admin';
import { SuperAdminAnalytics } from '../../types/analytics';

import {
  KeyMetrics,
  PlatformAnalytics,
  PendingApprovals,
  QuickActions,
  AnalyticsPeriod,
} from './super-admin';

export function SuperAdminDashboardSection() {
  const { getToken } = useAuth();

  // Core metrics telemetry state
  const [data, setData] = useState<SuperAdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Platform Analytics state
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('30d');
  const [analyticsData, setAnalyticsData] = useState<SuperAdminAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Stale async response guard
  const activePeriodRef = useRef<AnalyticsPeriod>(analyticsPeriod);
  useEffect(() => {
    activePeriodRef.current = analyticsPeriod;
  }, [analyticsPeriod]);

  // 1. Fetch Authoritative Super Admin Telemetry
  const fetchDashboard = useCallback(
    async () => {
      try {
        setLoading(true);
        setError(null);

        const token = (await getToken()) || '';
        const res = await adminApi.getDashboard(token, 'super_admin');
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Super Admin dashboard telemetry.');
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  // 2. Fetch Super Admin Analytics
  const fetchAnalytics = useCallback(
    async (period: AnalyticsPeriod) => {
      try {
        setLoadingAnalytics(true);
        const token = (await getToken()) || '';
        const res = await analyticsApi.getOverview<SuperAdminAnalytics>(
          token,
          { period: period === 'all_time' ? 'all_time' : period },
          'super_admin'
        );
        if (activePeriodRef.current === period) {
          setAnalyticsData(res);
        }
      } catch {
        if (activePeriodRef.current === period) {
          setAnalyticsData(null);
        }
      } finally {
        if (activePeriodRef.current === period) {
          setLoadingAnalytics(false);
        }
      }
    },
    [getToken]
  );

  // Manual refresh trigger
  const handleRefresh = useCallback(() => {
    fetchDashboard();
    fetchAnalytics(analyticsPeriod);
  }, [fetchDashboard, fetchAnalytics, analyticsPeriod]);

  // Handle analytics filter period change
  const handlePeriodChange = useCallback(
    (newPeriod: AnalyticsPeriod) => {
      setAnalyticsPeriod(newPeriod);
      fetchAnalytics(newPeriod);
    },
    [fetchAnalytics]
  );

  // Initial load
  useEffect(() => {
    fetchDashboard();
    fetchAnalytics(analyticsPeriod);
  }, [fetchDashboard, fetchAnalytics, analyticsPeriod]);

  // Loading Skeleton State
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3 animate-pulse">
              <div className="h-4 w-24 bg-slate-200 rounded" />
              <div className="h-7 w-16 bg-slate-300 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-64 bg-white rounded-xl border border-[#E2E8F0] animate-pulse" />
          <div className="h-64 bg-white rounded-xl border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="bg-white rounded-xl border border-[#FCA5A5] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0 border border-[#FEE2E2]">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#991B1B]">Dashboard Telemetry Error</h3>
              <p className="text-xs text-[#DC2626] mt-0.5">{error}</p>
            </div>
          </div>
          <button
            onClick={() => handleRefresh()}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors self-start sm:self-auto"
          >
            Retry Telemetry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* SECTION 1: Key Metrics (4 Compact KPI Cards) */}
      <KeyMetrics data={data} />

      {/* SECTION 2: Platform Analytics (2 Graphs Side by Side) */}
      <PlatformAnalytics
        analyticsData={analyticsData}
        dashboardData={data}
        analyticsPeriod={analyticsPeriod}
        onPeriodChange={handlePeriodChange}
        loading={loadingAnalytics}
      />

      {/* Grid wrapper for Section 3 & Section 4 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* SECTION 3: Pending Approvals (2 Clickable Rows) */}
        <PendingApprovals data={data} />

        {/* SECTION 4: Quick Actions (2 Frequent Shortcuts) */}
        <QuickActions />
      </div>

      {/* SECTION 5: Governance Telemetry & Recent Administrative Activity */}
      {data && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#102A43]">
                Recent Administrative & Governance Activity
              </h3>
              <p className="text-xs text-[#64748B]">
                Live audit feed across role changes, KYC reviews, suspensions, and delegations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700">
                Active Wardens: {data.kpis.wardens?.active ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700">
                Approved Owner KYC: {data.approvedOwnerKyc ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700">
                Pending Invitations: {data.pendingQueues.pendingInvitations?.count ?? 0}
              </span>
              <Link
                href="/workspace/audit"
                className="px-2.5 py-1 rounded-md border border-[#E2E8F0] text-[#2563EB] hover:bg-slate-50"
              >
                View All Audit Logs →
              </Link>
            </div>
          </div>

          {!data.recentAdministrativeActivities?.length ? (
            <p className="text-xs text-[#64748B] py-3">
              No recent administrative or security events recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {data.recentAdministrativeActivities.slice(0, 6).map((evt) => (
                <div
                  key={evt.id}
                  className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-[#102A43] shrink-0">
                      {evt.action}
                    </span>
                    <span className="text-[#64748B] truncate">
                      {evt.entityType} • {evt.reason || evt.entityId}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B] shrink-0">
                    {evt.activeRole} • {new Date(evt.occurredAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
