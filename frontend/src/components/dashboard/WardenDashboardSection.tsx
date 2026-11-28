'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { operationsApi } from '../../lib/operations-api';
import { analyticsApi } from '../../lib/analytics-api';
import { WardenAnalytics } from '../../types/analytics';
import { DashboardStatCard } from '../../design-system/DashboardStatCard';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Card } from '../../design-system/Card';

export function WardenDashboardSection() {
  const { getToken } = useAuth();
  const [analytics, setAnalytics] = useState<WardenAnalytics | null>(null);
  const [opsData, setOpsData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWardenData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';

      const [analyticsRes, opsRes] = await Promise.allSettled([
        analyticsApi.getOverview(token),
        operationsApi.dashboard.getDashboard(token, undefined, 'property_manager_warden'),
      ]);

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value?.scope === 'assigned_property') {
        setAnalytics(analyticsRes.value as WardenAnalytics);
      }
      if (opsRes.status === 'fulfilled') {
        setOpsData(opsRes.value);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property operational metrics.');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchWardenData();
  }, [fetchWardenData]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Hostel Operational Command</h2>
          <span className="text-xs text-slate-500 font-medium">Loading property metrics...</span>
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
            <h3 className="text-sm font-bold text-rose-900">Operations Loading Error</h3>
            <p className="text-xs text-rose-700">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchWardenData}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const occupancy = analytics?.occupancy || {
    totalBeds: opsData?.metrics?.totalBeds ?? 0,
    occupiedBeds: opsData?.metrics?.occupiedBeds ?? 0,
    availableBeds: opsData?.metrics?.vacantBeds ?? 0,
    occupancyRatePercentage: opsData?.metrics?.occupancyRatePercentage ?? 0,
    arrivalsInPeriod: opsData?.metrics?.todayArrivals ?? 0,
    departuresInPeriod: opsData?.metrics?.todayDepartures ?? 0,
  };

  const attendance = analytics?.attendance || {
    presentCount: 0,
    absentCount: 0,
    leaveCount: 0,
  };

  const visitors = analytics?.visitors || {
    checkedInVisitors: 0,
    expectedVisitors: 0,
    checkedOutVisitors: 0,
  };

  const operations = analytics?.operations || {
    openComplaints: opsData?.metrics?.openComplaints ?? 0,
    inProgressComplaints: 0,
    pendingMaintenance: opsData?.metrics?.pendingMaintenanceTasks ?? 0,
    housekeepingTasksTotal: 0,
    housekeepingCompleted: 0,
    laundryActiveRequests: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="brand" dot>
              Assigned Property Scope
            </Badge>
            <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              Assigned Hostels: {analytics?.assignedPropertyCount ?? 1}
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Property Warden Operational Command
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily resident roll call, check-in arrivals, maintenance dispatch, and visitor verification.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button href="/workspace/attendance" variant="primary" size="sm" arrowIcon>
            Roll Call
          </Button>
          <Button href="/workspace/operations" variant="secondary" size="sm">
            Complaints
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          label="Residence Occupancy"
          value={`${occupancy.occupancyRatePercentage}%`}
          subValue={`${occupancy.occupiedBeds} Beds Occ`}
          badge={{ text: 'Capacity', variant: 'emerald' }}
          footerLabel="Available Beds:"
          footerValue={occupancy.availableBeds}
          footerHighlight="text-emerald-700"
        />

        <DashboardStatCard
          label="Today's Attendance"
          value={attendance.presentCount}
          subValue="Present"
          badge={{ text: 'Roll Call', variant: 'blue' }}
          footerLabel="Absent / On Leave:"
          footerValue={`${attendance.absentCount} / ${attendance.leaveCount}`}
          footerHighlight="text-slate-700"
        />

        <DashboardStatCard
          label="Visitor Passes"
          value={visitors.checkedInVisitors}
          subValue="Checked-In"
          badge={{ text: 'Security', variant: 'slate' }}
          footerLabel="Expected / Departed:"
          footerValue={`${visitors.expectedVisitors} / ${visitors.checkedOutVisitors}`}
          footerHighlight="text-slate-800"
        />

        <DashboardStatCard
          label="Complaints & Tasks"
          value={operations.openComplaints}
          subValue="Open"
          badge={{ text: 'Maintenance', variant: 'amber' }}
          footerLabel="Pending Repairs:"
          footerValue={`${operations.pendingMaintenance} tasks`}
          footerHighlight="text-amber-700"
        />
      </div>

      {/* Quick Action Operations */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Daily Operational Workflows
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Daily Roll Call</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Verify Attendance</span>
            </div>
            <Button href="/workspace/attendance" variant="secondary" size="sm" arrowIcon>
              Open Log
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Visitor Passes</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Manage Passes</span>
            </div>
            <Button href="/workspace/visitors" variant="secondary" size="sm" arrowIcon>
              Passes
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Check-in / Check-out</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Resident Turnovers</span>
            </div>
            <Button href="/workspace/allocations" variant="secondary" size="sm" arrowIcon>
              Allocations
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Services & Housekeeping</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Checklists & Laundry</span>
            </div>
            <Button href="/workspace/operations/services" variant="secondary" size="sm" arrowIcon>
              Services
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
