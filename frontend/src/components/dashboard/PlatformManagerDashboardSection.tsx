'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { operationsApi } from '../../lib/operations-api';
import { useWorkspace } from '../../hooks/useWorkspace';
import { DashboardStatCard } from '../../design-system/DashboardStatCard';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Card } from '../../design-system/Card';

export function PlatformManagerDashboardSection() {
  const { getToken } = useAuth();
  const { activeWorkspace, activeRoleKey } = useWorkspace();
  const [data, setData] = useState<any | null>(null);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [pendingVerifications, setPendingVerifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);

  const assignedCities = activeWorkspace?.scopeIds || [];
  const assignedCityDisplay =
    assignedCities.length > 0 ? assignedCities.join(', ') : 'Unassigned City';

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setQueueError(null);
      const token = (await getToken()) || '';
      const effectiveRole = activeRoleKey || 'platform_manager';

      const [metricsRes, submittedRes, underReviewRes] = await Promise.allSettled([
        operationsApi.dashboard.getDashboard(token, undefined, effectiveRole),
        operationsApi.verifications.getQueue(token, { status: 'submitted', limit: 20 }, effectiveRole),
        operationsApi.verifications.getQueue(token, { status: 'under_review', limit: 20 }, effectiveRole),
      ]);

      if (metricsRes.status === 'fulfilled') {
        setData(metricsRes.value);
      } else {
        const metricsErr = metricsRes.reason;
        setError(
          metricsErr instanceof Error
            ? metricsErr.message
            : 'Failed to load Platform Manager municipal telemetry.'
        );
      }

      if (submittedRes.status === 'fulfilled' || underReviewRes.status === 'fulfilled') {
        const submittedItems =
          submittedRes.status === 'fulfilled' && Array.isArray(submittedRes.value?.queue)
            ? submittedRes.value.queue
            : [];
        const underReviewItems =
          underReviewRes.status === 'fulfilled' && Array.isArray(underReviewRes.value?.queue)
            ? underReviewRes.value.queue
            : [];
        const combined = [...submittedItems, ...underReviewItems];
        const totalSubmitted =
          submittedRes.status === 'fulfilled'
            ? (submittedRes.value?.pagination?.total ?? submittedItems.length)
            : 0;
        const totalUnderReview =
          underReviewRes.status === 'fulfilled'
            ? (underReviewRes.value?.pagination?.total ?? underReviewItems.length)
            : 0;
        setPendingVerifications(combined);
        setQueueCount(totalSubmitted + totalUnderReview);
      } else {
        const qErr = submittedRes.status === 'rejected' ? submittedRes.reason : null;
        setPendingVerifications([]);
        setQueueError(
          qErr instanceof Error
            ? qErr.message
            : 'Missing permission to view property verification queue.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Platform Manager municipal telemetry.');
    } finally {
      setLoading(false);
    }
  }, [getToken, activeRoleKey]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Municipal Operations Command</h2>
          <span className="text-xs text-slate-500 font-medium">Loading city telemetry...</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-100 rounded-xl border border-slate-200/80" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card variant="base" padding="md" rounded="card" className="border-rose-200 bg-rose-50/50">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-rose-900">City Telemetry Error</h3>
            <p className="text-xs text-rose-700">{error}</p>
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
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="lime" dot>
              Assigned City Scope
            </Badge>
            <span className="text-xs font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
              Jurisdiction: {assignedCityDisplay}
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Platform Manager City Operations
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time municipal hostel monitoring, verification review queue, and localized resident support.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            Refresh
          </Button>
          <Button href="/workspace/owners" variant="secondary" size="sm">
            Hostel Owners
          </Button>
          <Button href="/workspace/verifications" variant="primary" size="sm" arrowIcon>
            Review Queue
          </Button>
        </div>
      </div>

      {/* City KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          label="City Hostels"
          value={propertyCount}
          subValue="Registered"
          badge={{ text: 'Jurisdiction', variant: 'blue' }}
          footerLabel="Pending Verification:"
          footerValue={queueError ? 'Restricted' : `${queueCount} submitted`}
          footerHighlight={queueError ? 'text-rose-600' : 'text-amber-700'}
        />

        <DashboardStatCard
          label="Beds & Occupancy"
          value={metrics.totalBeds}
          subValue={`${metrics.occupancyRatePercentage}% Occ`}
          badge={{ text: 'Capacity', variant: 'emerald' }}
          footerLabel="Vacant Beds:"
          footerValue={metrics.vacantBeds}
          footerHighlight="text-emerald-700"
        />

        <DashboardStatCard
          label="Active Residents"
          value={metrics.activeTenants}
          subValue="Tenants"
          badge={{ text: 'Occupants', variant: 'blue' }}
          footerLabel="Today Arrivals / Departures:"
          footerValue={`+${metrics.todayArrivals} / -${metrics.todayDepartures}`}
          footerHighlight="text-[#2563EB]"
        />

        <DashboardStatCard
          label="Operational Triage"
          value={metrics.openComplaints}
          subValue="Open Issues"
          badge={{ text: 'Support', variant: 'rose' }}
          footerLabel="Maintenance Tasks:"
          footerValue={`${metrics.pendingMaintenanceTasks} pending`}
          footerHighlight="text-slate-700"
        />
      </div>

      {/* Municipal Action Queues */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Municipal Action Queues
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-amber-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-amber-800">Hostel Verifications</span>
              <span className="text-xl font-extrabold text-amber-950 mt-0.5 block">
                {queueError ? 'Restricted' : `${queueCount} pending`}
              </span>
              {queueError && (
                <span className="text-[10px] text-rose-600 block mt-0.5">{queueError}</span>
              )}
            </div>
            <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
              Audit Queue
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-blue-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-blue-800">Owner KYC Approvals</span>
              <span className="text-xl font-extrabold text-blue-950 mt-0.5 block">City Review</span>
            </div>
            <Button href="/workspace/owner-kyc" variant="secondary" size="sm" arrowIcon>
              Review
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex items-center justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-700">Marketplace Metrics</span>
              <span className="text-xl font-extrabold text-slate-900 mt-0.5 block">Telemetry</span>
            </div>
            <Button href="/workspace/metrics" variant="secondary" size="sm" arrowIcon>
              Inspect
            </Button>
          </div>
        </div>
      </div>

      {/* Hostels Awaiting Verification */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Hostels Awaiting Verification
          </h3>
          <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
            View All Verifications
          </Button>
        </div>

        <Card variant="base" padding="none" rounded="card" className="overflow-hidden border-slate-200/80">
          {queueError ? (
            <div className="p-5 text-xs text-rose-700 bg-rose-50/50">
              {queueError}
            </div>
          ) : pendingVerifications.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No hostels are currently awaiting verification in your assigned city scope.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Hostel</th>
                    <th className="py-3 px-4">City &amp; Locality</th>
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {pendingVerifications.slice(0, 5).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {item.name}
                        <span className="block text-[11px] font-normal text-slate-500 capitalize">
                          {item.propertyType} • {item.genderCategory}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {item.locality ? `${item.locality}, ` : ''}
                        {item.city}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {item.owner?.businessName || 'Unknown Business'}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={item.verificationStatus === 'under_review' ? 'brand' : 'warning'} size="sm">
                          {String(item.verificationStatus || 'submitted').replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {item.submittedAt
                          ? new Date(item.submittedAt).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
