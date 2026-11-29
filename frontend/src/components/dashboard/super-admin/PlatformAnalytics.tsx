'use client';

import React from 'react';
import { SuperAdminAnalytics } from '../../../types/analytics';
import { SuperAdminDashboardData } from '../../../types/admin';
import { UserGrowthChart } from './UserGrowthChart';
import { PropertyStatusChart } from './PropertyStatusChart';

export type AnalyticsPeriod = '7d' | '30d' | '90d' | 'all_time';

interface PlatformAnalyticsProps {
  analyticsData: SuperAdminAnalytics | null;
  dashboardData: SuperAdminDashboardData | null;
  analyticsPeriod: AnalyticsPeriod;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  loading: boolean;
}

export function PlatformAnalytics({
  analyticsData,
  dashboardData,
  analyticsPeriod,
  onPeriodChange,
  loading,
}: PlatformAnalyticsProps) {
  // User Growth points
  const userGrowth = analyticsData?.userGrowth || [];

  // Property Status numbers
  const verified =
    analyticsData?.properties?.verified ?? dashboardData?.kpis?.properties?.verified ?? 0;
  const pending =
    analyticsData?.properties?.pendingVerification ??
    dashboardData?.pendingQueues?.propertyVerifications?.count ??
    0;
  const rejected =
    (analyticsData?.properties?.rejected ?? 0) + (analyticsData?.properties?.unverified ?? 0);
  const total =
    analyticsData?.properties?.total ?? dashboardData?.kpis?.properties?.total ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
          Platform Analytics
        </h2>
        <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5 shadow-2xs self-start sm:self-auto">
          {(['7d', '30d', '90d', 'all_time'] as AnalyticsPeriod[]).map((p) => (
            <button
              key={p}
              onClick={() => onPeriodChange(p)}
              disabled={loading}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                analyticsPeriod === p
                  ? 'bg-[#2563EB] text-white shadow-2xs'
                  : 'text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC]'
              }`}
            >
              {p === '7d' ? '7D' : p === '30d' ? '30D' : p === '90d' ? '90D' : 'All'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Graph 1: User Growth Line Chart */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between min-h-[280px]">
          <div className="border-b border-[#E2E8F0] pb-2.5 mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                User Growth
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Monthly new-user registrations (Last 6 months)
              </p>
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200">
              Monthly
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-center">
            <UserGrowthChart data={userGrowth} loading={loading} />
          </div>
        </div>

        {/* Graph 2: Property Status Donut Chart */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between min-h-[280px]">
          <div className="border-b border-[#E2E8F0] pb-2.5 mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                Property Status
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Verification status breakdown across listed properties
              </p>
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B] border border-slate-200">
              Distribution
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-center">
            <PropertyStatusChart
              verified={verified}
              pending={pending}
              rejected={rejected}
              total={total}
              loading={loading}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
