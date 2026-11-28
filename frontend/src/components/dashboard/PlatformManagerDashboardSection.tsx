'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { operationsApi } from '../../lib/operations-api';
import { useWorkspace } from '../../hooks/useWorkspace';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';

export function PlatformManagerDashboardSection() {
  const { getToken } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const [data, setData] = useState<any | null>(null);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const assignedCities = activeWorkspace?.scopeIds || [];
  const assignedCityDisplay = assignedCities.length > 0 ? assignedCities.join(', ') : 'Unassigned City';

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      
      const [metricsRes, verificationsRes] = await Promise.all([
        operationsApi.dashboard.getDashboard(token, undefined, 'platform_manager'),
        operationsApi.verifications.getQueue(token, { status: 'submitted' }, 'platform_manager'),
      ]);

      setData(metricsRes);
      setQueueCount(verificationsRes?.pagination?.total ?? verificationsRes?.queue?.length ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Platform Manager municipal telemetry.');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-[#0B1F3A]">Municipal Operations Command</h2>
          <span className="text-xs text-slate-500">Loading city telemetry...</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-100 rounded-xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card variant="base" padding="md" rounded="card" className="border-red-200 bg-red-50/50">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-red-900">City Telemetry Error</h3>
            <p className="text-xs text-red-700">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const metrics = data?.metrics || {
    totalBeds: 0,
    occupiedBeds: 0,
    vacantBeds: 0,
    occupancyRatePercentage: 0,
    activeTenants: 0,
    openComplaints: 0,
    pendingMaintenanceTasks: 0,
    todayArrivals: 0,
    todayDepartures: 0,
  };

  const propertyCount = data?.scopeSummary?.propertyCount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="lime" dot>
              Assigned City Scope
            </Badge>
            <span className="text-xs font-mono font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
              Jurisdiction: {assignedCityDisplay}
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#0B1F3A]">Platform Manager City Operations</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time municipal hostel monitoring, verification review queue, and localized resident support.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            Refresh
          </Button>
          <Button href="/workspace/verifications" variant="primary" size="sm" arrowIcon>
            Review Queue
          </Button>
        </div>
      </div>

      {/* City KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* City Properties */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">City Hostels</span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{propertyCount}</span>
            <span className="text-xs text-slate-500">Scoped in {assignedCityDisplay}</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Pending Review:</span>
            <span className="font-semibold text-amber-700">{queueCount} submitted</span>
          </div>
        </Card>

        {/* Occupancy & Beds */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Beds & Occupancy</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{metrics.totalBeds}</span>
            <span className="text-xs text-emerald-600 font-semibold">{metrics.occupancyRatePercentage}% Occupied</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Vacant Beds:</span>
            <span className="font-semibold text-slate-700">{metrics.vacantBeds}</span>
          </div>
        </Card>

        {/* Active Residents & Inflows */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Tenants</span>
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{metrics.activeTenants}</span>
            <span className="text-xs text-slate-500">Residents</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Today Arrivals / Departures:</span>
            <span className="font-semibold text-blue-700">+{metrics.todayArrivals} / -{metrics.todayDepartures}</span>
          </div>
        </Card>

        {/* Operational Triage */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Operational Issues</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{metrics.openComplaints}</span>
            <span className="text-xs text-rose-600 font-semibold">Open Complaints</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Maintenance Tasks:</span>
            <span className="font-semibold text-slate-700">{metrics.pendingMaintenanceTasks} pending</span>
          </div>
        </Card>
      </div>

      {/* City Action Queues */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">Municipal Action Queues</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card variant="base" padding="md" rounded="card" className="border-amber-200/80 bg-amber-50/30 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-amber-800">Hostel Verifications</span>
              <span className="text-xl font-black text-amber-950 mt-0.5 block">{queueCount} pending</span>
            </div>
            <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
              Audit
            </Button>
          </Card>

          <Card variant="base" padding="md" rounded="card" className="border-blue-200/80 bg-blue-50/30 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-blue-800">Owner Onboarding & KYC</span>
              <span className="text-xl font-black text-blue-950 mt-0.5 block">City Review</span>
            </div>
            <Button href="/workspace/owner-kyc" variant="secondary" size="sm" arrowIcon>
              Review
            </Button>
          </Card>

          <Card variant="base" padding="md" rounded="card" className="border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Marketplace Metrics</span>
              <span className="text-xl font-black text-slate-900 mt-0.5 block">Telemetry</span>
            </div>
            <Button href="/workspace/metrics" variant="secondary" size="sm" arrowIcon>
              Inspect
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
