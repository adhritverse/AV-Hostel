'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth, useUser } from '@clerk/nextjs';
import { useWorkspace } from '../../context/WorkspaceContext';
import { operationsApi } from '../../lib/operations-api';
import { analyticsApi } from '../../lib/analytics-api';
import { propertyApi } from '../../lib/property-api';
import { WardenAnalytics } from '../../types/analytics';
import { Property } from '../../types/property';
import {
  PropertyManagerPageHeader,
  PropertyManagerMetricCard,
  PropertyManagerSection,
  PropertyManagerPropertySelector,
  PropertyManagerEmptyState,
  PropertyManagerStatusBadge,
} from '../property-manager';

export function WardenDashboardSection() {
  const { getToken } = useAuth();
  const { user: clerkUser } = useUser();
  const { user: dbUser, activeWorkspace, activeRoleKey } = useWorkspace();

  const [analytics, setAnalytics] = useState<WardenAnalytics | null>(null);
  const [opsData, setOpsData] = useState<any | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Discrete API state tracking to distinguish genuine 0 from failed API calls
  const [analyticsFailed, setAnalyticsFailed] = useState(false);
  const [opsFailed, setOpsFailed] = useState(false);
  const [propsFailed, setPropsFailed] = useState(false);

  const fetchWardenData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setAnalyticsFailed(false);
      setOpsFailed(false);
      setPropsFailed(false);

      const token = (await getToken()) || '';
      const propIdParam = selectedPropertyId !== 'all' ? selectedPropertyId : undefined;

      const [analyticsRes, opsRes, propsRes] = await Promise.allSettled([
        analyticsApi.getOverview(token, propIdParam ? { propertyId: propIdParam } : undefined),
        operationsApi.dashboard.getDashboard(token, propIdParam, activeRoleKey || 'property_manager_warden'),
        propertyApi.listProperties(token, undefined, activeRoleKey || 'property_manager_warden'),
      ]);

      if (analyticsRes.status === 'fulfilled') {
        if (analyticsRes.value?.scope === 'assigned_property') {
          setAnalytics(analyticsRes.value as WardenAnalytics);
        } else {
          setAnalytics(analyticsRes.value as any);
        }
      } else {
        setAnalyticsFailed(true);
      }

      if (opsRes.status === 'fulfilled') {
        setOpsData(opsRes.value);
      } else {
        setOpsFailed(true);
      }

      if (propsRes.status === 'fulfilled' && Array.isArray(propsRes.value)) {
        setProperties(propsRes.value);
      } else {
        setPropsFailed(true);
      }

      if (
        analyticsRes.status === 'rejected' &&
        opsRes.status === 'rejected' &&
        propsRes.status === 'rejected'
      ) {
        setError('Unable to reach property operations backend. Please check network connectivity and retry.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property operational metrics.');
    } finally {
      setLoading(false);
    }
  }, [getToken, selectedPropertyId, activeRoleKey]);

  useEffect(() => {
    fetchWardenData();
  }, [fetchWardenData]);

  const userName =
    dbUser?.displayName ||
    clerkUser?.firstName ||
    clerkUser?.fullName ||
    'Property Manager';

  // Greeting based on time of day
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const todayFormatted = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
            <div className="h-4 w-72 bg-slate-100 rounded animate-pulse" />
          </div>
          <div className="h-8 w-36 bg-slate-100 rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200 p-5 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && properties.length === 0 && !opsData && !analytics) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 text-center max-w-lg mx-auto my-8 space-y-3">
        <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 className="text-sm font-bold text-slate-900">Operations Data Unavailable</h3>
        <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
        <button
          type="button"
          onClick={fetchWardenData}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
        >
          Retry Loading
        </button>
      </div>
    );
  }

  // Authoritative metrics derived with fallbacks and failure indicators
  const totalBeds = opsData?.metrics?.totalBeds ?? analytics?.occupancy?.totalBeds;
  const occupiedBeds = opsData?.metrics?.occupiedBeds ?? analytics?.occupancy?.occupiedBeds;
  const availableBeds = opsData?.metrics?.vacantBeds ?? analytics?.occupancy?.availableBeds;
  const occupancyPercentage = opsData?.metrics?.occupancyRatePercentage ?? analytics?.occupancy?.occupancyRatePercentage;

  const openComplaints = opsData?.metrics?.openComplaints ?? analytics?.operations?.openComplaints;
  const pendingMaintenance = opsData?.metrics?.pendingMaintenanceTasks ?? analytics?.operations?.pendingMaintenance;

  const todayArrivals = opsData?.metrics?.todayArrivals ?? analytics?.occupancy?.arrivalsInPeriod;
  const todayDepartures = opsData?.metrics?.todayDepartures ?? analytics?.occupancy?.departuresInPeriod;

  const presentCount = analytics?.attendance?.presentCount;
  const absentCount = analytics?.attendance?.absentCount;
  const leaveCount = analytics?.attendance?.leaveCount;

  const totalAssignedHostels = properties.length > 0 ? properties.length : (activeWorkspace?.scopeIds?.length || 1);

  return (
    <div className="space-y-6">
      {/* 1. Operations Command Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#DBEAFE]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              Assigned Hostels ({totalAssignedHostels})
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs font-medium text-slate-500">
              {todayFormatted}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#102A43]">
            {greeting}, {userName}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#64748B]">
            Here is what is happening across your assigned properties today.
          </p>
        </div>

        {/* Controls: Property Selector & Primary Quick Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {properties.length > 1 && (
            <PropertyManagerPropertySelector
              properties={properties}
              selectedPropertyId={selectedPropertyId}
              onChange={setSelectedPropertyId}
            />
          )}

          <button
            type="button"
            onClick={fetchWardenData}
            title="Refresh operational metrics"
            aria-label="Refresh operational metrics"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          <Link
            href="/workspace/allocations"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Allocate Bed</span>
          </Link>

          <Link
            href="/workspace/attendance"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <span>Roll Call</span>
          </Link>
        </div>
      </div>

      {/* 2. Primary KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Beds */}
        <PropertyManagerMetricCard
          label="Total Beds"
          value={totalBeds !== undefined ? totalBeds : (opsFailed ? '—' : '0')}
          subValue={totalBeds !== undefined ? 'Configured capacity' : undefined}
          badge={{ text: 'Inventory', variant: 'slate' }}
          footerLabel="Assigned Hostels:"
          footerValue={totalAssignedHostels}
        />

        {/* KPI 2: Occupied Beds */}
        <PropertyManagerMetricCard
          label="Occupied Beds"
          value={occupiedBeds !== undefined ? occupiedBeds : (opsFailed ? '—' : '0')}
          subValue={
            occupancyPercentage !== undefined
              ? `${occupancyPercentage}% Occupied`
              : undefined
          }
          badge={{ text: 'Occupancy', variant: 'emerald' }}
          footerLabel="Occupancy Rate:"
          footerValue={occupancyPercentage !== undefined ? `${occupancyPercentage}%` : '—'}
          footerHighlight="text-emerald-600"
        />

        {/* KPI 3: Available Beds */}
        <PropertyManagerMetricCard
          label="Available Beds"
          value={availableBeds !== undefined ? availableBeds : (opsFailed ? '—' : '0')}
          subValue="Ready for move-in"
          badge={{ text: 'Available', variant: 'blue' }}
          footerLabel="Turnover Today:"
          footerValue={todayArrivals !== undefined ? `${todayArrivals} in / ${todayDepartures ?? 0} out` : '0 in / 0 out'}
          footerHighlight="text-blue-600"
        />

        {/* KPI 4: Open Operational Issues */}
        <PropertyManagerMetricCard
          label="Open Operational Issues"
          value={openComplaints !== undefined ? openComplaints : (opsFailed ? '—' : '0')}
          subValue="Active complaints"
          badge={{ text: 'Operations', variant: openComplaints ? 'amber' : 'slate' }}
          footerLabel="Pending Maintenance:"
          footerValue={pendingMaintenance !== undefined ? `${pendingMaintenance} tasks` : '0 tasks'}
          footerHighlight={pendingMaintenance ? 'text-amber-600' : 'text-slate-600'}
        />
      </div>

      {/* 3. Balanced Two-Column Operational Command Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Occupancy & Arrivals/Departures (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Occupancy Overview Card */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-[#102A43]">
                  Occupancy & Bed Utilization
                </h2>
                <p className="text-xs text-[#64748B]">
                  Live physical inventory occupancy across assigned hostel rooms
                </p>
              </div>
              <Link
                href="/workspace/allocations"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Manage Beds →
              </Link>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-[#64748B]">Current Occupancy</span>
                <span className="font-bold text-[#102A43]">
                  {occupancyPercentage !== undefined ? `${occupancyPercentage}%` : '0%'}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(Math.max(occupancyPercentage || 0, 0), 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Breakdown Sub-Metrics */}
            <div className="grid grid-cols-3 gap-3 pt-2 text-center">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">
                  Total
                </span>
                <span className="text-lg font-bold text-[#102A43] mt-0.5 block">
                  {totalBeds ?? '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-100">
                <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">
                  Occupied
                </span>
                <span className="text-lg font-bold text-emerald-800 mt-0.5 block">
                  {occupiedBeds ?? '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-blue-50/50 border border-blue-100">
                <span className="text-[10px] uppercase font-bold text-blue-700 tracking-wider block">
                  Vacant
                </span>
                <span className="text-lg font-bold text-blue-800 mt-0.5 block">
                  {availableBeds ?? '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Today's Arrivals & Departures */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-[#102A43]">
                  Today&apos;s Arrivals & Departures
                </h2>
                <p className="text-xs text-[#64748B]">
                  Expected resident check-ins, key allocations, and checkout inspections
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Link
                  href="/workspace/allocations"
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Allocations
                </Link>
                <span className="text-slate-300">•</span>
                <Link
                  href="/workspace/move-out"
                  className="text-xs font-semibold text-[#64748B] hover:text-slate-900"
                >
                  Move-Outs
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Expected Arrivals Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      Check-In Turnovers
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                      {todayArrivals ?? 0} Expected
                    </span>
                  </div>
                  <span className="text-sm font-bold text-slate-900 mt-1.5 block">
                    Scheduled Arrivals
                  </span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prepare room keys, verify resident KYC documents, and record initial allocation.
                  </p>
                </div>
                <div className="pt-2">
                  <Link
                    href="/workspace/allocations"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 transition-colors shadow-2xs"
                  >
                    Check-in Resident
                  </Link>
                </div>
              </div>

              {/* Expected Departures Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                      Departures & Vacations
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                      {todayDepartures ?? 0} Departures
                    </span>
                  </div>
                  <span className="text-sm font-bold text-slate-900 mt-1.5 block">
                    Scheduled Move-Outs
                  </span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Execute room damage inspection, collect keys, and confirm handover before checkout.
                  </p>
                </div>
                <div className="pt-2">
                  <Link
                    href="/workspace/move-out"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 transition-colors shadow-2xs"
                  >
                    Move-Out Inspection
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Operational Tasks & Attendance Summary (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Daily Attendance Summary */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-[#102A43]">
                  Night Roll Call Attendance
                </h2>
                <p className="text-xs text-[#64748B]">
                  Resident presence, verified leaves, and night curfew
                </p>
              </div>
              <Link
                href="/workspace/attendance"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Roll Call →
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-100">
                <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">
                  Present
                </span>
                <span className="text-xl font-bold text-emerald-800 mt-0.5 block">
                  {presentCount !== undefined ? presentCount : '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-100">
                <span className="text-[10px] uppercase font-bold text-rose-700 tracking-wider block">
                  Absent
                </span>
                <span className="text-xl font-bold text-rose-800 mt-0.5 block">
                  {absentCount !== undefined ? absentCount : '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-600 tracking-wider block">
                  On Leave
                </span>
                <span className="text-xl font-bold text-slate-800 mt-0.5 block">
                  {leaveCount !== undefined ? leaveCount : '—'}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <Link
                href="/workspace/attendance"
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
                <span>Take Night Roll Call</span>
              </Link>
            </div>
          </div>

          {/* Operational Tasks Quick Summary */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-[#102A43]">
                  Operational Action Queues
                </h2>
                <p className="text-xs text-[#64748B]">
                  Complaints triage, repairs dispatch & security gate
                </p>
              </div>
              <Link
                href="/workspace/operations"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Operations →
              </Link>
            </div>

            <div className="space-y-2">
              <Link
                href="/workspace/operations"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-[#102A43] block">
                      Resident Complaints
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Pending resolution triage
                    </span>
                  </div>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-[#102A43]">
                  {openComplaints ?? 0} Open
                </span>
              </Link>

              <Link
                href="/workspace/operations?tab=maintenance"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-[#102A43] block">
                      Maintenance Work Orders
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Repairs and vendor dispatch
                    </span>
                  </div>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-[#102A43]">
                  {pendingMaintenance ?? 0} Pending
                </span>
              </Link>

              <Link
                href="/workspace/visitors"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-[#102A43] block">
                      Visitor Passes & Gate Log
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      Guest entries and checkout
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#2563EB]">
                  Gate Pass →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Quick Actions Compact Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Property Operations Workflows
          </h2>
          <span className="text-xs text-[#64748B]">Quick Shortcuts</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Link
            href="/workspace/allocations"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Allocate Bed</span>
              <span className="text-[10px] text-[#64748B]">Assign rooms</span>
            </div>
          </Link>

          <Link
            href="/workspace/tenants"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Tenant Directory</span>
              <span className="text-[10px] text-[#64748B]">KYC profiles</span>
            </div>
          </Link>

          <Link
            href="/workspace/attendance"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Roll Call</span>
              <span className="text-[10px] text-[#64748B]">Nightly curfews</span>
            </div>
          </Link>

          <Link
            href="/workspace/visitors"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Visitor Passes</span>
              <span className="text-[10px] text-[#64748B]">Guest log</span>
            </div>
          </Link>

          <Link
            href="/workspace/operations"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Complaints</span>
              <span className="text-[10px] text-[#64748B]">Triage issues</span>
            </div>
          </Link>

          <Link
            href="/workspace/notices"
            className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-slate-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block">Notice Board</span>
              <span className="text-[10px] text-[#64748B]">Broadcast alerts</span>
            </div>
          </Link>
        </div>
      </div>

      {/* 5. Recent Activity Streams */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Recent Complaints */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-xs font-bold text-[#102A43] uppercase tracking-wider">
              Recent Complaints
            </h3>
            <Link href="/workspace/operations" className="text-xs text-[#2563EB] hover:underline font-medium">
              View All →
            </Link>
          </div>

          {opsData?.recentComplaints && opsData.recentComplaints.length > 0 ? (
            <div className="space-y-2">
              {opsData.recentComplaints.slice(0, 4).map((c: any) => (
                <div key={c.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-3">
                    <span className="font-semibold text-slate-900 truncate block">
                      {c.title}
                    </span>
                    <span className="text-[11px] text-slate-500 capitalize">
                      {c.category ? c.category.replace(/_/g, ' ') : 'General'} • {c.priority} priority
                    </span>
                  </div>
                  <PropertyManagerStatusBadge status={c.status} />
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400">
              No recent complaints logged.
            </div>
          )}
        </div>

        {/* Recent Maintenance Work Orders */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-xs font-bold text-[#102A43] uppercase tracking-wider">
              Maintenance Tasks
            </h3>
            <Link href="/workspace/operations?tab=maintenance" className="text-xs text-[#2563EB] hover:underline font-medium">
              View All →
            </Link>
          </div>

          {opsData?.recentMaintenanceTasks && opsData.recentMaintenanceTasks.length > 0 ? (
            <div className="space-y-2">
              {opsData.recentMaintenanceTasks.slice(0, 4).map((t: any) => (
                <div key={t.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-3">
                    <span className="font-semibold text-slate-900 truncate block">
                      {t.title}
                    </span>
                    <span className="text-[11px] text-slate-500 capitalize">
                      {t.priority} priority
                    </span>
                  </div>
                  <PropertyManagerStatusBadge status={t.status} />
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400">
              No pending maintenance tasks.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
