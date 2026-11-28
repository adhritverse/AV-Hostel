'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { analyticsApi } from '../../lib/analytics-api';
import { StudentAnalytics } from '../../types/analytics';
import { formatMinorUnitsToInr } from '../../lib/format';
import { DashboardStatCard } from '../../design-system/DashboardStatCard';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
import { Card } from '../../design-system/Card';

export function StudentDashboardSection() {
  const { getToken } = useAuth();
  const [analytics, setAnalytics] = useState<StudentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStudentData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await analyticsApi.getOverview(token);
      if (res?.scope === 'own_record') {
        setAnalytics(res as StudentAnalytics);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resident stay metrics.');
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchStudentData();
  }, [fetchStudentData]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Student Resident Hub</h2>
          <span className="text-xs text-slate-500 font-medium">Loading stay telemetry...</span>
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
            <h3 className="text-sm font-bold text-rose-900">Resident Stay Error</h3>
            <p className="text-xs text-rose-700">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchStudentData}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const stay = analytics?.stay || {
    hasActiveStay: false,
    propertyName: null,
    roomNumber: null,
    bedNumber: null,
    startDate: null,
    endDate: null,
  };

  const finance = analytics?.financialSummary || {
    totalBilledMinor: 0,
    totalPaidMinor: 0,
    totalOutstandingMinor: 0,
    depositHeldMinor: 0,
    unverifiedPaymentsCount: 0,
  };

  const activity = analytics?.activity || {
    openComplaintsCount: 0,
    attendancePresentDays: 0,
    activeLaundryRequests: 0,
    visitorsLogged: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header & Stay Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant={stay.hasActiveStay ? 'lime' : 'neutral'} dot>
              {stay.hasActiveStay ? 'Active Resident' : 'No Active Stay'}
            </Badge>
            <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              Scope: own_record
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {stay.hasActiveStay && stay.propertyName ? stay.propertyName : 'Student Resident Command'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {stay.hasActiveStay
              ? `Room ${stay.roomNumber || '—'} · Bed ${stay.bedNumber || '—'} · Real-time dues, requests, and attendance.`
              : 'Browse verified student accommodations, manage bookings, and view past stay histories.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stay.hasActiveStay ? (
            <>
              <Button href="/workspace/operations" variant="primary" size="sm" arrowIcon>
                Raise Issue
              </Button>
              <Button href="/workspace/finance" variant="secondary" size="sm">
                Pay Rent
              </Button>
            </>
          ) : (
            <Button href="/marketplace" variant="primary" size="sm" arrowIcon>
              Explore Hostels
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          label="Rent Outstanding"
          value={formatMinorUnitsToInr(finance.totalOutstandingMinor)}
          subValue={finance.totalOutstandingMinor === 0 ? 'Clear' : 'Due'}
          badge={{
            text: finance.totalOutstandingMinor > 0 ? 'Action Due' : 'Paid',
            variant: finance.totalOutstandingMinor > 0 ? 'amber' : 'emerald',
          }}
          footerLabel="Deposit Held:"
          footerValue={formatMinorUnitsToInr(finance.depositHeldMinor)}
          footerHighlight="text-slate-700"
        />

        <DashboardStatCard
          label="Verified Payments"
          value={formatMinorUnitsToInr(finance.totalPaidMinor)}
          subValue={`${finance.unverifiedPaymentsCount} in review`}
          badge={{ text: 'Receipts', variant: 'blue' }}
          footerLabel="Total Lifetime Invoiced:"
          footerValue={formatMinorUnitsToInr(finance.totalBilledMinor)}
          footerHighlight="text-slate-800"
        />

        <DashboardStatCard
          label="Days Present"
          value={activity.attendancePresentDays}
          subValue="Logged"
          badge={{ text: 'Attendance', variant: 'emerald' }}
          footerLabel="Visitors Logged:"
          footerValue={`${activity.visitorsLogged} passes`}
          footerHighlight="text-slate-700"
        />

        <DashboardStatCard
          label="Service Requests"
          value={activity.openComplaintsCount}
          subValue="Complaints"
          badge={{ text: 'Support', variant: activity.openComplaintsCount > 0 ? 'rose' : 'slate' }}
          footerLabel="Active Laundry:"
          footerValue={`${activity.activeLaundryRequests} in queue`}
          footerHighlight="text-[#1769AA]"
        />
      </div>

      {/* Student Resident Action Cards */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Resident Life Services
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Stay & Bed</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Allocation Details</span>
            </div>
            <Button href="/workspace/allocations" variant="secondary" size="sm" arrowIcon>
              View Stay
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Rental Agreement</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Lease & Terms</span>
            </div>
            <Button href="/workspace/agreements" variant="secondary" size="sm" arrowIcon>
              Agreement
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Maintenance Issues</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Report Complaints</span>
            </div>
            <Button href="/workspace/operations" variant="secondary" size="sm" arrowIcon>
              Complaints
            </Button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] flex flex-col justify-between space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-600">Visitor Passes</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">Request Visitor Pass</span>
            </div>
            <Button href="/workspace/visitors" variant="secondary" size="sm" arrowIcon>
              Passes
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
