import React from 'react';
import Link from 'next/link';
import { SuperAdminAnalytics } from '../../../types/analytics';
import { SuperAdminDashboardData } from '../../../types/admin';
import { DashboardSectionHeader } from './DashboardSectionHeader';
import { DashboardEmptyState } from './DashboardEmptyState';

export type AnalyticsPeriod = '7d' | '30d' | '90d' | 'all_time';

interface SuperAdminAnalyticsSectionProps {
  analyticsData: SuperAdminAnalytics | null;
  dashboardData: SuperAdminDashboardData | null;
  analyticsPeriod: AnalyticsPeriod;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  loadingAnalytics: boolean;
}

export function SuperAdminAnalyticsSection({
  analyticsData,
  dashboardData,
  analyticsPeriod,
  onPeriodChange,
  loadingAnalytics,
}: SuperAdminAnalyticsSectionProps) {
  const kpis = dashboardData?.kpis;
  const queues = dashboardData?.pendingQueues;

  // Property Verification Distribution
  const totalProps = analyticsData?.properties?.total ?? kpis?.properties?.total ?? 0;
  const verifiedProps = analyticsData?.properties?.verified ?? kpis?.properties?.verified ?? 0;
  const pendingProps =
    analyticsData?.properties?.pendingVerification ?? queues?.propertyVerifications?.count ?? 0;
  const rejectedProps = analyticsData?.properties?.rejected ?? 0;
  const unverifiedProps = analyticsData?.properties?.unverified ?? 0;
  const otherProps = rejectedProps + unverifiedProps;

  const verifiedPct = totalProps > 0 ? Math.round((verifiedProps / totalProps) * 100) : 0;
  const pendingPct = totalProps > 0 ? Math.round((pendingProps / totalProps) * 100) : 0;
  const otherPct = totalProps > 0 ? Math.round((otherProps / totalProps) * 100) : 0;

  // Bed Occupancy
  const totalBeds = analyticsData?.inventory?.totalBeds ?? kpis?.beds?.total ?? 0;
  const occupiedBeds = analyticsData?.inventory?.occupiedBeds ?? kpis?.beds?.occupied ?? 0;
  const availableBeds = analyticsData?.inventory?.availableBeds ?? kpis?.beds?.available ?? 0;
  const occupancyPct = analyticsData?.inventory?.occupancyRatePercentage ?? (totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0);

  // Conversion & Demand
  const conversionPct = analyticsData?.bookings?.conversionRatePercentage ?? 0;
  const totalBookings = analyticsData?.bookings?.totalBookings ?? kpis?.bookings?.total ?? 0;
  const enquiriesTotal = analyticsData?.bookings?.enquiriesTotal ?? 0;
  const visitsScheduled = analyticsData?.bookings?.visitsScheduled ?? 0;
  const visitsCompleted = analyticsData?.bookings?.visitsCompleted ?? 0;

  // City-wise distribution
  const cityPerformance = analyticsData?.cityPerformance || [];

  return (
    <div className="space-y-4">
      <DashboardSectionHeader
        title="Platform Analytics"
        badge={analyticsPeriod === 'all_time' ? 'All Time' : `${analyticsPeriod.toUpperCase()}`}
        description="Authoritative platform distributions across property compliance, bed capacity, and city market penetration."
        action={
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5 shadow-2xs">
            {(['7d', '30d', '90d', 'all_time'] as AnalyticsPeriod[]).map((p) => (
              <button
                key={p}
                onClick={() => onPeriodChange(p)}
                disabled={loadingAnalytics}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  analyticsPeriod === p
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC]'
                }`}
              >
                {p === '7d' ? '7 Days' : p === '30d' ? '30 Days' : p === '90d' ? '90 Days' : 'All Time'}
              </button>
            ))}
          </div>
        }
      />

      {loadingAnalytics && (
        <div className="h-44 bg-white rounded-xl border border-slate-200 animate-pulse flex items-center justify-center text-xs text-slate-400">
          Loading platform analytics...
        </div>
      )}

      {!loadingAnalytics && !analyticsData && (
        <DashboardEmptyState
          title="Platform Analytics Unavailable"
          description="Analytics telemetry could not be loaded for the selected timeframe. Primary KPI metrics remain available above."
          action={
            <button
              onClick={() => onPeriodChange(analyticsPeriod)}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
            >
              Retry Analytics
            </button>
          }
        />
      )}

      {!loadingAnalytics && analyticsData && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. Property Verification Distribution */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                    Property Verification Distribution
                  </h3>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Total: {totalProps}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#64748B]">Verified Properties</span>
                      <span className="font-semibold text-[#16A34A]">{verifiedProps} ({verifiedPct}%)</span>
                    </div>
                    <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                      <div className="bg-[#16A34A] h-2 rounded-full transition-all" style={{ width: `${verifiedPct}%` }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#64748B]">Pending Verification</span>
                      <span className="font-semibold text-[#D97706]">{pendingProps} ({pendingPct}%)</span>
                    </div>
                    <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                      <div className="bg-[#D97706] h-2 rounded-full transition-all" style={{ width: `${pendingPct}%` }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#64748B]">Unverified / Rejected</span>
                      <span className="font-semibold text-[#DC2626]">{otherProps} ({otherPct}%)</span>
                    </div>
                    <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                      <div className="bg-[#DC2626] h-2 rounded-full transition-all" style={{ width: `${otherPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Verification Queue</span>
                <Link href="/workspace/verifications" className="text-[#2563EB] font-semibold hover:underline">
                  Inspect Queue →
                </Link>
              </div>
            </div>

            {/* 2. Bed Occupancy & Inventory */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                    Bed Occupancy Breakdown
                  </h3>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Total: {totalBeds} Beds
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-xs text-[#64748B]">Platform Occupancy Rate</span>
                    <span className="text-base font-bold text-[#102A43]">{occupancyPct}%</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block">Occupied</span>
                      <span className="text-sm font-bold text-[#102A43] mt-0.5 block">{occupiedBeds}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block">Available</span>
                      <span className="text-sm font-bold text-[#16A34A] mt-0.5 block">{availableBeds}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Inventory Directory</span>
                <Link href="/workspace/properties" className="text-[#2563EB] font-semibold hover:underline">
                  Manage Beds →
                </Link>
              </div>
            </div>

            {/* 3. Booking and Conversion Performance */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                    Booking & Conversion Performance
                  </h3>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {analyticsPeriod}
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-[#64748B]">Lead Conversion Rate</span>
                    <span className="text-base font-bold text-[#16A34A]">{conversionPct}%</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-center">
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block truncate">Bookings</span>
                      <span className="text-sm font-bold text-[#102A43] mt-0.5 block">{totalBookings}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-center">
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block truncate">Enquiries</span>
                      <span className="text-sm font-bold text-[#2563EB] mt-0.5 block">{enquiriesTotal}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-center">
                      <span className="text-[10px] uppercase font-bold text-[#64748B] block truncate">Visits</span>
                      <span className="text-sm font-bold text-[#102A43] mt-0.5 block">{visitsScheduled}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Bookings Ledger</span>
                <Link href="/workspace/bookings" className="text-[#2563EB] font-semibold hover:underline">
                  View Bookings →
                </Link>
              </div>
            </div>
          </div>

          {/* 4. City-wise Property Distribution Table */}
          {cityPerformance.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_3px_rgb(0,0,0,0.02)] overflow-hidden">
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                    City-Wise Property & Bed Distribution
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Municipal penetration, property count, and occupancy across operating cities.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {cityPerformance.length} Municipalities
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                      <th className="py-2.5 px-4">City</th>
                      <th className="py-2.5 px-4">Properties</th>
                      <th className="py-2.5 px-4">Total Beds</th>
                      <th className="py-2.5 px-4">Occupied</th>
                      <th className="py-2.5 px-4">Occupancy</th>
                      <th className="py-2.5 px-4">Active Residents</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {cityPerformance.map((city) => (
                      <tr key={city.city} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-4 font-bold text-[#102A43]">{city.city}</td>
                        <td className="py-2.5 px-4 text-[#172B4D]">{city.propertyCount}</td>
                        <td className="py-2.5 px-4 text-[#172B4D]">{city.totalBeds}</td>
                        <td className="py-2.5 px-4 text-[#172B4D]">{city.occupiedBeds}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              city.occupancyRatePercentage >= 80
                                ? 'bg-[#F0FDF4] text-[#16A34A]'
                                : 'bg-[#F8FAFC] text-[#64748B]'
                            }`}
                          >
                            {city.occupancyRatePercentage}%
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#2563EB]">{city.activeTenants}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
