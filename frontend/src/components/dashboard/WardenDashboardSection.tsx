'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../context/WorkspaceContext';
import { operationsApi } from '../../lib/operations-api';
import { analyticsApi } from '../../lib/analytics-api';
import { propertyApi } from '../../lib/property-api';
import { WardenAnalytics } from '../../types/analytics';
import { Property } from '../../types/property';
import { DashboardStatCard } from '../../design-system/DashboardStatCard';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Card } from '../../design-system/Card';

export function WardenDashboardSection() {
  const { getToken } = useAuth();
  const { activeWorkspace, activeRoleKey } = useWorkspace();
  const [analytics, setAnalytics] = useState<WardenAnalytics | null>(null);
  const [opsData, setOpsData] = useState<any | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWardenData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';

      const propIdParam = selectedPropertyId !== 'all' ? selectedPropertyId : undefined;

      const [analyticsRes, opsRes, propsRes] = await Promise.allSettled([
        analyticsApi.getOverview(token, propIdParam ? { propertyId: propIdParam } : undefined),
        operationsApi.dashboard.getDashboard(token, propIdParam, activeRoleKey || 'property_manager_warden'),
        propertyApi.listProperties(token, undefined, activeRoleKey || 'property_manager_warden'),
      ]);

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value?.scope === 'assigned_property') {
        setAnalytics(analyticsRes.value as WardenAnalytics);
      }
      if (opsRes.status === 'fulfilled') {
        setOpsData(opsRes.value);
      }
      if (propsRes.status === 'fulfilled' && Array.isArray(propsRes.value)) {
        setProperties(propsRes.value);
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

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Property Operations Command</h2>
          <span className="text-xs text-slate-500 font-medium">Loading assigned hostel metrics...</span>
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

  const assignedScopeCount = properties.length > 0 ? properties.length : (activeWorkspace?.scopeIds?.length || 1);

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

  const todayArrivals = opsData?.metrics?.todayArrivals ?? occupancy.arrivalsInPeriod ?? 0;
  const todayDepartures = opsData?.metrics?.todayDepartures ?? occupancy.departuresInPeriod ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <Badge variant="brand" dot>
              Assigned Property Scope
            </Badge>
            <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              Assigned Hostels: {assignedScopeCount}
            </span>
            {properties.length > 1 && (
              <select
                value={selectedPropertyId}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="text-xs px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Assigned Properties ({properties.length})</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.city})
                  </option>
                ))}
              </select>
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Property Manager & Warden Command
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time occupancy, resident allocations, attendance check-ins, maintenance dispatch, and visitor security.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button href="/workspace/allocations" variant="primary" size="sm" arrowIcon>
            Allocate Bed
          </Button>
          <Button href="/workspace/attendance" variant="secondary" size="sm">
            Roll Call
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          label="Hostel Bed Occupancy"
          value={`${occupancy.occupancyRatePercentage}%`}
          subValue={`${occupancy.occupiedBeds} / ${occupancy.totalBeds} Beds`}
          badge={{ text: 'Inventory', variant: 'emerald' }}
          footerLabel="Available Beds:"
          footerValue={occupancy.availableBeds}
          footerHighlight="text-emerald-700"
        />

        <DashboardStatCard
          label="Daily Roll Call"
          value={attendance.presentCount}
          subValue="Present Tonight"
          badge={{ text: 'Attendance', variant: 'blue' }}
          footerLabel="Absent / On Leave:"
          footerValue={`${attendance.absentCount} / ${attendance.leaveCount}`}
          footerHighlight="text-slate-700"
        />

        <DashboardStatCard
          label="Today's Arrivals & Departures"
          value={todayArrivals}
          subValue="Expected Arrivals"
          badge={{ text: 'Turnover', variant: 'slate' }}
          footerLabel="Departures Today:"
          footerValue={`${todayDepartures} Check-outs`}
          footerHighlight="text-slate-800"
        />

        <DashboardStatCard
          label="Complaints & Maintenance"
          value={operations.openComplaints}
          subValue="Open Issues"
          badge={{ text: 'Operations', variant: 'amber' }}
          footerLabel="Pending Repairs:"
          footerValue={`${operations.pendingMaintenance} tasks`}
          footerHighlight="text-amber-700"
        />
      </div>

      {/* Operational Modules & Quick Workflows */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Assigned Operational Modules (Section 8 Blueprint)
          </h3>
          <span className="text-xs text-slate-500 font-medium">Daily Hostel Workflows</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Residents & Stays</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Bed Allocations & Turnover</span>
              <p className="text-xs text-slate-500 mt-0.5">Manage bed allocations, resident transfers, and departure check-outs.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/allocations" variant="secondary" size="sm" arrowIcon>
                Bed Allocations
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Tenant Registry</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Tenant Directory & KYC</span>
              <p className="text-xs text-slate-500 mt-0.5">View verified resident profiles, emergency contacts, and ID documents.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/tenants" variant="secondary" size="sm" arrowIcon>
                Tenant Directory
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Roll Call</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Nightly Attendance</span>
              <p className="text-xs text-slate-500 mt-0.5">Record resident student presence, absences, and overnight leaves.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/attendance" variant="secondary" size="sm" arrowIcon>
                Take Roll Call
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Security</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Visitor Passes & Gate Log</span>
              <p className="text-xs text-slate-500 mt-0.5">Authorize guest check-ins, approve passes, and verify departure logs.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/visitors" variant="secondary" size="sm" arrowIcon>
                Visitor Passes
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Maintenance</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Complaints & Work Orders</span>
              <p className="text-xs text-slate-500 mt-0.5">Triage resident complaints, assign technicians, and track repairs.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/operations" variant="secondary" size="sm" arrowIcon>
                Complaints & Tasks
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Facility Living</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Housekeeping & Food Services</span>
              <p className="text-xs text-slate-500 mt-0.5">Daily cleaning checklists, meal menus, and laundry batches.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/operations/services" variant="secondary" size="sm" arrowIcon>
                Services
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Communication</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Notice Board Announcements</span>
              <p className="text-xs text-slate-500 mt-0.5">Publish hostel notices, curfews, guidelines, and emergency alerts.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/notices" variant="secondary" size="sm" arrowIcon>
                Notice Board
              </Button>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-[0_2px_8px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Departures</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Move-Out Inspections</span>
              <p className="text-xs text-slate-500 mt-0.5">Conduct room physical inspections before final security settlement.</p>
            </div>
            <div className="pt-2">
              <Button href="/workspace/move-out" variant="secondary" size="sm" arrowIcon>
                Inspections
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Operational Activity Stream */}
      {opsData && (opsData.recentComplaints?.length > 0 || opsData.recentMaintenanceTasks?.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Recent Complaints */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Recent Complaints</h4>
              <Link href="/workspace/operations" className="text-xs text-blue-600 hover:underline font-medium">
                View All →
              </Link>
            </div>
            <div className="space-y-2">
              {opsData.recentComplaints.slice(0, 4).map((c: any) => (
                <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 block">{c.title}</span>
                    <span className="text-[11px] text-slate-500 capitalize">{c.category?.replace('_', ' ')} • {c.priority}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                    c.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Maintenance Work Orders */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Maintenance Tasks</h4>
              <Link href="/workspace/operations?tab=maintenance" className="text-xs text-blue-600 hover:underline font-medium">
                View All →
              </Link>
            </div>
            <div className="space-y-2">
              {opsData.recentMaintenanceTasks.slice(0, 4).map((t: any) => (
                <div key={t.id} className="p-2.5 rounded-lg bg-slate-50 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 block">{t.title}</span>
                    <span className="text-[11px] text-slate-500 capitalize">{t.priority} Priority</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                    t.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
