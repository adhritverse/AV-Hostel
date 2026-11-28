'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { adminApi } from '../../lib/admin-api';
import { SuperAdminDashboardData } from '../../types/admin';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';

export function SuperAdminDashboardSection() {
  const { getToken } = useAuth();
  const [data, setData] = useState<SuperAdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await adminApi.getDashboard(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Super Admin dashboard telemetry.');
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
          <h2 className="text-lg font-bold text-[#0B1F3A]">Platform Administration & Telemetry</h2>
          <span className="text-xs text-slate-500">Loading metrics...</span>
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
            <h3 className="text-sm font-bold text-red-900">Dashboard Loading Error</h3>
            <p className="text-xs text-red-700">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const kpis = data?.kpis;
  const queues = data?.pendingQueues;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="brand" dot>
              Platform All Scope
            </Badge>
            <span className="text-xs font-mono text-slate-500">
              Refreshed: {data?.generatedAt ? new Date(data.generatedAt).toLocaleTimeString() : 'Just now'}
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#0B1F3A]">Super Admin Global Command Center</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Platform-wide identity distribution, hostel inventory telemetry, and actionable approval queues.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            Refresh Telemetry
          </Button>
          <Button href="/workspace/platform-managers" variant="primary" size="sm" arrowIcon>
            Manage PMs
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users & Status */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Users</span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{kpis?.users.total ?? 0}</span>
            <div className="text-right text-[11px] text-slate-500 font-medium space-x-1.5">
              <span className="text-emerald-600 font-semibold">{kpis?.users.active ?? 0} Active</span>
              <span>•</span>
              <span className="text-rose-600 font-semibold">{kpis?.users.suspended ?? 0} Suspended</span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Pending Review:</span>
            <span className="font-semibold text-amber-700">{kpis?.users.pending ?? 0}</span>
          </div>
        </Card>

        {/* Owners & Managers */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Operators & Staff</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{kpis?.owners.total ?? 0}</span>
            <span className="text-xs text-slate-500">Hostel Owners ({kpis?.owners.active ?? 0} active)</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Platform Managers:</span>
            <span className="font-semibold text-blue-700">{kpis?.platformManagers.total ?? 0} ({kpis?.platformManagers.active ?? 0} active)</span>
          </div>
        </Card>

        {/* Properties Telemetry */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Properties</span>
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{kpis?.properties.total ?? 0}</span>
            <span className="text-xs text-emerald-600 font-semibold">{kpis?.properties.verified ?? 0} Verified</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Pending Verification:</span>
            <span className="font-semibold text-amber-600">{queues?.propertyVerifications.count ?? 0}</span>
          </div>
        </Card>

        {/* Inventory & Bookings */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Inventory & Stays</span>
            <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-[#0B1F3A]">{kpis?.beds.total ?? 0}</span>
            <span className="text-xs text-slate-500">Total Beds ({kpis?.beds.occupied ?? 0} occ)</span>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Bookings / Requests:</span>
            <span className="font-semibold text-blue-700">{kpis?.bookings.total ?? 0} ({queues?.bookingRequests.count ?? 0} req)</span>
          </div>
        </Card>
      </div>

      {/* Actionable Pending Queues */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">Administrative Priority Queues</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card variant="base" padding="md" rounded="card" className="border-amber-200/80 bg-amber-50/30 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-amber-800">Property Listings Queue</span>
              <span className="text-xl font-black text-amber-950 mt-0.5 block">{queues?.propertyVerifications.count ?? 0} pending</span>
            </div>
            <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
              Review
            </Button>
          </Card>

          <Card variant="base" padding="md" rounded="card" className="border-blue-200/80 bg-blue-50/30 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-blue-800">Owner KYC Approvals</span>
              <span className="text-xl font-black text-blue-950 mt-0.5 block">{queues?.ownerOnboarding.count ?? 0} pending</span>
            </div>
            <Button href="/workspace/owner-kyc" variant="secondary" size="sm" arrowIcon>
              Inspect
            </Button>
          </Card>

          <Card variant="base" padding="md" rounded="card" className="border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Account Governance</span>
              <span className="text-xl font-black text-slate-900 mt-0.5 block">{kpis?.users.total ?? 0} users</span>
            </div>
            <Button href="/workspace/users" variant="secondary" size="sm" arrowIcon>
              Directory
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
