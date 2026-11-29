'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { adminApi } from '../../lib/admin-api';
import { analyticsApi } from '../../lib/analytics-api';
import { auditApi } from '../../lib/audit-api';
import { supportApi } from '../../lib/support-api';
import { SuperAdminDashboardData } from '../../types/admin';
import { SuperAdminAnalytics } from '../../types/analytics';
import { SanitizedAuditLog } from '../../types/audit';
import { formatMinorUnitsToInr } from '../../lib/format';

type AnalyticsPeriod = '7d' | '30d' | '90d' | 'all_time';

export function SuperAdminDashboardSection() {
  const { getToken } = useAuth();

  // Core telemetry state
  const [data, setData] = useState<SuperAdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Platform Analytics state
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('30d');
  const [analyticsData, setAnalyticsData] = useState<SuperAdminAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Recent Activity & Escalated complaints state
  const [recentLogs, setRecentLogs] = useState<SanitizedAuditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [escalatedTicketsCount, setEscalatedTicketsCount] = useState<number | null>(null);

  // Fetch Authoritative Admin Telemetry
  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const token = (await getToken()) || '';
      const res = await adminApi.getDashboard(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Super Admin dashboard telemetry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken]);

  // Fetch Super Admin Analytics with selected period
  const fetchAnalytics = useCallback(async (period: AnalyticsPeriod) => {
    try {
      setLoadingAnalytics(true);
      const token = (await getToken()) || '';
      const res = await analyticsApi.getOverview<SuperAdminAnalytics>(
        token,
        { period: period === 'all_time' ? 'all_time' : period },
        'super_admin'
      );
      setAnalyticsData(res);
    } catch {
      // Non-blocking for primary dashboard
    } finally {
      setLoadingAnalytics(false);
    }
  }, [getToken]);

  // Fetch recent audit activity & escalated support count
  const fetchActivityAndSupport = useCallback(async () => {
    try {
      setLoadingLogs(true);
      const token = (await getToken()) || '';
      
      const [auditRes, supportRes] = await Promise.allSettled([
        auditApi.searchAuditLogs(token, { page: 1, limit: 7 }, 'super_admin'),
        supportApi.listTickets(token, { priority: 'urgent', status: 'open', limit: 1 }, 'super_admin'),
      ]);

      if (auditRes.status === 'fulfilled' && auditRes.value?.logs) {
        setRecentLogs(auditRes.value.logs);
      }
      if (supportRes.status === 'fulfilled' && supportRes.value?.pagination) {
        setEscalatedTicketsCount(supportRes.value.pagination.total);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingLogs(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchDashboard();
    fetchAnalytics(analyticsPeriod);
    fetchActivityAndSupport();
  }, [fetchDashboard, fetchAnalytics, analyticsPeriod, fetchActivityAndSupport]);

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="space-y-2">
            <div className="h-6 w-72 bg-slate-200/70 rounded-md animate-pulse" />
            <div className="h-4 w-96 bg-slate-100 rounded-md animate-pulse" />
          </div>
          <div className="h-9 w-32 bg-slate-200/70 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3 animate-pulse">
              <div className="h-4 w-24 bg-slate-200 rounded" />
              <div className="h-7 w-16 bg-slate-300 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Error boundary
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
            onClick={() => fetchDashboard(false)}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors self-start sm:self-auto"
          >
            Retry Telemetry
          </button>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;
  const queues = data?.pendingQueues;
  const lastUpdated = data?.generatedAt ? new Date(data.generatedAt) : new Date();

  // Compute platform revenue if monetization data exists
  const platformRevenueMinor = analyticsData?.monetization?.totalCommissionAmountMinor ?? 0;
  const platformRevenueFormatted = formatMinorUnitsToInr(platformRevenueMinor);

  // Administrative Queue items with real counts & priority indicators
  const administrativeQueues = [
    {
      id: 'property-listings',
      name: 'Property Listings Queue',
      count: queues?.propertyVerifications?.count ?? 0,
      priority: (queues?.propertyVerifications?.count ?? 0) > 0 ? 'High' : 'Normal',
      description: 'Hostel verification applications and physical layout compliance.',
      href: '/workspace/verifications',
      actionLabel: 'Review Queue',
      isUrgent: (queues?.propertyVerifications?.count ?? 0) > 0,
    },
    {
      id: 'owner-kyc',
      name: 'Owner KYC Approvals',
      count: queues?.ownerOnboarding?.count ?? 0,
      priority: (queues?.ownerOnboarding?.count ?? 0) > 0 ? 'High' : 'Normal',
      description: 'Commercial business trade licenses and identity dossiers.',
      href: '/workspace/owner-kyc',
      actionLabel: 'Inspect KYC',
      isUrgent: (queues?.ownerOnboarding?.count ?? 0) > 0,
    },
    {
      id: 'account-governance',
      name: 'Account Governance',
      count: kpis?.users?.pending ?? 0,
      priority: (kpis?.users?.pending ?? 0) > 0 ? 'Medium' : 'Normal',
      description: 'Pending user verifications, active accounts, and lockouts.',
      href: '/workspace/users',
      actionLabel: 'Audit Directory',
      isUrgent: (kpis?.users?.pending ?? 0) > 0,
    },
    {
      id: 'booking-issues',
      name: 'Booking Requests & Issues',
      count: queues?.bookingRequests?.count ?? 0,
      priority: (queues?.bookingRequests?.count ?? 0) > 0 ? 'Medium' : 'Normal',
      description: 'Unsettled booking requests and pending confirmations.',
      href: '/workspace/bookings',
      actionLabel: 'Triage Bookings',
      isUrgent: (queues?.bookingRequests?.count ?? 0) > 0,
    },
    {
      id: 'payment-issues',
      name: 'Payment & Commission Ledger',
      count: analyticsData?.monetization?.pendingCommissionAmountMinor ? 1 : 0,
      priority: analyticsData?.monetization?.pendingCommissionAmountMinor ? 'Medium' : 'Normal',
      description: 'Pending host commissions and marketplace payout batches.',
      href: '/workspace/finance/monetization',
      actionLabel: 'Inspect Ledger',
      isUrgent: Boolean(analyticsData?.monetization?.pendingCommissionAmountMinor),
    },
    {
      id: 'escalated-complaints',
      name: 'Escalated Complaints',
      count: escalatedTicketsCount ?? 0,
      priority: (escalatedTicketsCount ?? 0) > 0 ? 'Urgent' : 'Normal',
      description: 'Disputes and support tickets escalated to Super Admin.',
      href: '/workspace/support',
      actionLabel: 'Resolve Tickets',
      isUrgent: (escalatedTicketsCount ?? 0) > 0,
    },
  ];

  return (
    <div className="space-y-7">
      {/* 4. MAIN COMMAND CENTER HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              Super Admin Global Command Center
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0]">
              Platform-Wide Scope
            </span>
            <span className="text-xs text-[#64748B]">
              Last updated: {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            Authoritative platform-wide telemetry, pending approval queues, and operational metrics.
          </p>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => {
              fetchDashboard(true);
              fetchAnalytics(analyticsPeriod);
              fetchActivityAndSupport();
            }}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-[#E2E8F0] text-[#102A43] hover:bg-[#F8FAFC] hover:border-slate-300 transition-colors shadow-2xs disabled:opacity-60"
            title="Refresh authoritative database metrics"
          >
            <svg
              className={`w-3.5 h-3.5 text-[#2563EB] ${refreshing ? 'animate-spin' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{refreshing ? 'Refreshing...' : 'Refresh Telemetry'}</span>
          </button>
          <Link
            href="/workspace/platform-managers"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
          >
            <span>Platform Managers</span>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>

      {/* 5. REDESIGN KPI CARDS (7 Standard KPIs) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Primary Platform Telemetry
          </h2>
          <span className="text-[11px] font-mono text-[#64748B]">Authoritative Aggregation</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Total Users */}
          <Link
            href="/workspace/users"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Total Users</span>
                <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#2563EB] transition-colors">
                  {kpis?.users?.total?.toLocaleString() ?? 0}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px]">
              <span className="text-[#16A34A] font-semibold">{kpis?.users?.active ?? 0} Active</span>
              <span className="text-[#64748B]">•</span>
              <span className="text-[#DC2626] font-semibold">{kpis?.users?.suspended ?? 0} Suspended</span>
              <span className="text-[#64748B]">•</span>
              <span className="text-[#D97706] font-semibold">{kpis?.users?.pending ?? 0} Review</span>
            </div>
          </Link>

          {/* Card 2: Operators & Staff */}
          <Link
            href="/workspace/platform-managers"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Operators & Staff</span>
                <div className="w-7 h-7 rounded-lg bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#2563EB] transition-colors">
                  {((kpis?.owners?.total ?? 0) + (kpis?.platformManagers?.total ?? 0)).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span>{kpis?.owners?.total ?? 0} Owners ({kpis?.owners?.active ?? 0} active)</span>
              <span>•</span>
              <span className="font-medium text-[#2563EB]">{kpis?.platformManagers?.total ?? 0} PMs</span>
            </div>
          </Link>

          {/* Card 3: Properties */}
          <Link
            href="/workspace/properties"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Properties</span>
                <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#2563EB] transition-colors">
                  {kpis?.properties?.total ?? 0}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px]">
              <span className="text-[#16A34A] font-semibold">{kpis?.properties?.verified ?? 0} Verified</span>
              <span className="text-[#64748B]">•</span>
              <span className="text-[#D97706] font-semibold">{queues?.propertyVerifications?.count ?? 0} Pending</span>
            </div>
          </Link>

          {/* Card 4: Inventory & Stays */}
          <Link
            href="/workspace/properties"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Inventory & Stays</span>
                <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] text-[#102A43] flex items-center justify-center border border-[#E2E8F0]">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#2563EB] transition-colors">
                  {kpis?.beds?.total ?? 0}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span className="font-medium text-[#102A43]">{kpis?.beds?.occupied ?? 0} Occupied</span>
              <span>•</span>
              <span className="text-[#16A34A] font-semibold">{kpis?.beds?.available ?? 0} Available</span>
            </div>
          </Link>

          {/* Card 5: Active Bookings */}
          <Link
            href="/workspace/bookings"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Active Bookings</span>
                <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#2563EB] transition-colors">
                  {kpis?.bookings?.total ?? 0}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span>Demand Telemetry</span>
              <span className="text-[#D97706] font-semibold">{queues?.bookingRequests?.count ?? 0} Requests</span>
            </div>
          </Link>

          {/* Card 6: Pending Approvals Queue */}
          <Link
            href="/workspace/verifications"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#D97706]/50 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Pending Approvals</span>
                <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5">
                <span className="text-2xl font-extrabold text-[#D97706] tracking-tight">
                  {(queues?.propertyVerifications?.count ?? 0) + (queues?.ownerOnboarding?.count ?? 0) + (kpis?.users?.pending ?? 0)}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span>{queues?.propertyVerifications?.count ?? 0} Prop</span>
              <span>•</span>
              <span>{queues?.ownerOnboarding?.count ?? 0} KYC</span>
              <span>•</span>
              <span>{kpis?.users?.pending ?? 0} Users</span>
            </div>
          </Link>

          {/* Card 7: Platform Revenue */}
          <Link
            href="/workspace/finance/monetization"
            className="group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#16A34A]/50 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between sm:col-span-2 lg:col-span-2"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Platform Revenue</span>
                <div className="w-7 h-7 rounded-lg bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#102A43] tracking-tight group-hover:text-[#16A34A] transition-colors">
                  {platformRevenueFormatted}
                </span>
                <span className="text-xs text-[#64748B]">Commission Volume</span>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
              <span>Settled: {formatMinorUnitsToInr(analyticsData?.monetization?.paidCommissionAmountMinor ?? 0)}</span>
              <span>•</span>
              <span className="text-[#D97706] font-semibold">Pending: {formatMinorUnitsToInr(analyticsData?.monetization?.pendingCommissionAmountMinor ?? 0)}</span>
              <span>•</span>
              <span className="text-[#2563EB] font-semibold">{analyticsData?.monetization?.activeSubscriptionsCount ?? 0} Active Hosts</span>
            </div>
          </Link>
        </div>
      </div>

      {/* 6. ADMINISTRATIVE PRIORITY QUEUES */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Administrative Priority Queues
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Urgent administrative bottlenecks requiring Super Administrator or Platform Manager action.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#64748B]">6 Active Triage Streams</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {administrativeQueues.map((q) => (
            <div
              key={q.id}
              className={`bg-white rounded-xl border p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between transition-all ${
                q.isUrgent ? 'border-[#FDE68A] hover:border-[#D97706]' : 'border-[#E2E8F0] hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#102A43] truncate">{q.name}</h3>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-semibold shrink-0 uppercase tracking-wider ${
                      q.priority === 'Urgent'
                        ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FEE2E2]'
                        : q.priority === 'High'
                        ? 'bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]'
                        : q.priority === 'Medium'
                        ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                        : 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]'
                    }`}
                  >
                    {q.priority}
                  </span>
                </div>

                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className={`text-2xl font-black ${q.count > 0 ? 'text-[#102A43]' : 'text-slate-400'}`}>
                    {q.count}
                  </span>
                  <span className="text-xs text-[#64748B]">items pending</span>
                </div>

                <p className="text-xs text-[#64748B] mt-1.5 line-clamp-2">
                  {q.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                {q.count === 0 ? (
                  <span className="text-[11px] font-medium text-[#16A34A] flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Queue cleared
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-[#D97706]">
                    Action required
                  </span>
                )}
                <Link
                  href={q.href}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#102A43] hover:text-[#2563EB] border border-[#E2E8F0] transition-colors"
                >
                  <span>{q.actionLabel}</span>
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 7. PLATFORM ANALYTICS SECTION */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Platform Analytics & Distribution
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Live database aggregations across properties, municipal coverage, and platform conversion.
            </p>
          </div>

          {/* Date Range Filters */}
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5 shadow-2xs self-start sm:self-auto">
            {(['7d', '30d', '90d', 'all_time'] as AnalyticsPeriod[]).map((p) => (
              <button
                key={p}
                onClick={() => setAnalyticsPeriod(p)}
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
        </div>

        {/* Analytics Visual Breakdown Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Chart/Card 1: Property Verification Status */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                  Property Verification Status
                </h3>
                <span className="text-[11px] font-mono text-[#64748B]">
                  Total: {analyticsData?.properties?.total ?? kpis?.properties?.total ?? 0}
                </span>
              </div>

              {/* Responsive SVG Bar Distribution */}
              <div className="mt-4 space-y-3">
                {(() => {
                  const total = analyticsData?.properties?.total ?? kpis?.properties?.total ?? 1;
                  const verified = analyticsData?.properties?.verified ?? kpis?.properties?.verified ?? 0;
                  const pending = analyticsData?.properties?.pendingVerification ?? queues?.propertyVerifications?.count ?? 0;
                  const rejected = analyticsData?.properties?.rejected ?? 0;
                  const unverified = analyticsData?.properties?.unverified ?? 0;

                  const verifiedPct = Math.round((verified / (total || 1)) * 100);
                  const pendingPct = Math.round((pending / (total || 1)) * 100);
                  const rejectedPct = Math.round((rejected / (total || 1)) * 100);

                  return (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Verified Listings</span>
                          <span className="font-semibold text-[#16A34A]">{verified} ({verifiedPct}%)</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#16A34A] h-2 rounded-full transition-all" style={{ width: `${verifiedPct}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Pending Inspection</span>
                          <span className="font-semibold text-[#D97706]">{pending} ({pendingPct}%)</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#D97706] h-2 rounded-full transition-all" style={{ width: `${pendingPct}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Rejected / Incomplete</span>
                          <span className="font-semibold text-[#DC2626]">{rejected + unverified} ({rejectedPct}%)</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#DC2626] h-2 rounded-full transition-all" style={{ width: `${rejectedPct}%` }} />
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Verification Integrity</span>
              <Link href="/workspace/verifications" className="text-[#2563EB] font-semibold hover:underline">
                View Queue →
              </Link>
            </div>
          </div>

          {/* Chart/Card 2: User Role & Governance Breakdown */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                  User Role Distribution
                </h3>
                <span className="text-[11px] font-mono text-[#64748B]">
                  Total: {kpis?.users?.total ?? 0}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {(() => {
                  const totalUsers = kpis?.users?.total ?? 1;
                  const owners = kpis?.owners?.total ?? 0;
                  const pms = kpis?.platformManagers?.total ?? 0;
                  const residents = Math.max(0, (kpis?.users?.total ?? 0) - owners - pms);

                  return (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Residents / Tenants</span>
                          <span className="font-semibold text-[#2563EB]">{residents}</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#2563EB] h-2 rounded-full" style={{ width: `${Math.round((residents / totalUsers) * 100)}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Hostel Owners & Operators</span>
                          <span className="font-semibold text-[#16A34A]">{owners} ({kpis?.owners?.active ?? 0} active)</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#16A34A] h-2 rounded-full" style={{ width: `${Math.round((owners / totalUsers) * 100)}%` }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#64748B]">Platform Managers</span>
                          <span className="font-semibold text-[#102A43]">{pms}</span>
                        </div>
                        <div className="w-full bg-[#F8FAFC] rounded-full h-2 overflow-hidden border border-[#E2E8F0]">
                          <div className="bg-[#102A43] h-2 rounded-full" style={{ width: `${Math.round((pms / totalUsers) * 100)}%` }} />
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Role Governance</span>
              <Link href="/workspace/users" className="text-[#2563EB] font-semibold hover:underline">
                Manage Directory →
              </Link>
            </div>
          </div>

          {/* Chart/Card 3: Occupancy & Marketplace Conversion */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                  Inventory & Conversion
                </h3>
                <span className="text-[11px] font-mono text-[#64748B]">
                  Beds: {analyticsData?.inventory?.totalBeds ?? kpis?.beds?.total ?? 0}
                </span>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-[#64748B]">Bed Occupancy Rate</span>
                  <span className="font-bold text-[#102A43] text-sm">
                    {analyticsData?.inventory?.occupancyRatePercentage ?? 0}%
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-[#64748B]">Marketplace Conversion</span>
                  <span className="font-bold text-[#16A34A] text-sm">
                    {analyticsData?.bookings?.conversionRatePercentage ?? 0}%
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-[#64748B]">Inquiries & Scheduled Visits</span>
                  <span className="font-semibold text-[#2563EB]">
                    {(analyticsData?.bookings?.enquiriesTotal ?? 0) + (analyticsData?.bookings?.visitsScheduled ?? 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Full Analytics Console</span>
              <Link href="/workspace/metrics" className="text-[#2563EB] font-semibold hover:underline">
                Explore Metrics →
              </Link>
            </div>
          </div>
        </div>

        {/* City-Wise Property & Occupancy Distribution */}
        {analyticsData?.cityPerformance && analyticsData.cityPerformance.length > 0 && (
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_3px_rgb(0,0,0,0.02)] overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">
                  City-Wise Property & Bed Distribution
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Municipal market penetration and hostel capacity across authorized cities.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#64748B]">
                {analyticsData.cityPerformance.length} Municipalities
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
                  {analyticsData.cityPerformance.map((city) => (
                    <tr key={city.city} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-4 font-bold text-[#102A43]">{city.city}</td>
                      <td className="py-2.5 px-4 text-[#172B4D]">{city.propertyCount}</td>
                      <td className="py-2.5 px-4 text-[#172B4D]">{city.totalBeds}</td>
                      <td className="py-2.5 px-4 text-[#172B4D]">{city.occupiedBeds}</td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          city.occupancyRatePercentage >= 80 ? 'bg-[#F0FDF4] text-[#16A34A]' : 'bg-[#F8FAFC] text-[#64748B]'
                        }`}>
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
      </div>

      {/* 8. RECENT PLATFORM ACTIVITY */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Recent Platform Activity & Audit Stream
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Live immutable log of user registrations, verification decisions, and administrative actions.
            </p>
          </div>
          <Link
            href="/workspace/audit"
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            View All Audit Logs →
          </Link>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_3px_rgb(0,0,0,0.02)] overflow-hidden">
          {loadingLogs ? (
            <div className="p-8 text-center text-xs text-[#64748B]">Loading platform activity timeline...</div>
          ) : recentLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No audit logs captured in the current operational cycle.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {recentLogs.map((log) => {
                const occurredDate = new Date(log.occurredAt);
                return (
                  <div key={log.id} className="p-3.5 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 border border-[#BFDBFE] mt-0.5">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs text-[#102A43]">{log.action}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {log.entityType}
                          </span>
                          <span className="text-[10px] text-[#64748B] font-mono">
                            ID: {log.entityId ? log.entityId.slice(0, 10) + '...' : 'System'}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B] mt-0.5 truncate">
                          Actor: <strong className="text-[#172B4D]">{log.actor?.displayName || log.actor?.email || log.actorId}</strong> ({log.activeRole})
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] font-mono text-[#64748B] block">
                        {occurredDate.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 block">
                        {occurredDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 9. QUICK ACTIONS SECTION */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Super Admin Actions & Capabilities
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Link
            href="/workspace/users"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-2 group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Manage Users</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">Accounts & Roles</span>
            </div>
          </Link>

          <Link
            href="/workspace/platform-managers"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center mb-2 group-hover:bg-[#16A34A] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Platform Managers</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">Municipal Scope</span>
            </div>
          </Link>

          <Link
            href="/workspace/verifications"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-2 group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Review Properties</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">Listings & Rooms</span>
            </div>
          </Link>

          <Link
            href="/workspace/owner-kyc"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-2 group-hover:bg-[#D97706] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Review Owner KYC</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">Trade Licenses</span>
            </div>
          </Link>

          <Link
            href="/workspace/bookings"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-2 group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">View Bookings</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">Demand Pipeline</span>
            </div>
          </Link>

          <Link
            href="/workspace/metrics"
            className="p-3.5 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#F8FAFC] text-[#102A43] flex items-center justify-center mb-2 group-hover:bg-[#102A43] group-hover:text-white transition-colors border border-[#E2E8F0]">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">View Reports</span>
              <span className="text-[10px] text-[#64748B] block mt-0.5">BI & Exports</span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
