'use client';

import React from 'react';
import { WardenAnalytics } from '@/types/analytics';

interface Props {
  data: WardenAnalytics;
}

export function WardenAnalyticsView({ data }: Props) {
  const { assignedPropertyCount, occupancy, attendance, visitors, operations } = data;

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Residence Occupancy
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{occupancy.occupancyRatePercentage}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {occupancy.occupiedBeds} occupied / {occupancy.availableBeds} vacant across {assignedPropertyCount} assigned hostel(s)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Daily Attendance Status
          </div>
          <div className="text-3xl font-bold text-emerald-600 mt-2">{attendance.presentCount}</div>
          <div className="text-xs text-slate-500 mt-1">
            Present today · {attendance.absentCount} absent · {attendance.leaveCount} on leave
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Visitor Inflows
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{visitors.checkedInVisitors}</div>
          <div className="text-xs text-slate-500 mt-1">
            Currently checked-in ({visitors.expectedVisitors} expected, {visitors.checkedOutVisitors} departed)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Open Complaints & Tasks
          </div>
          <div className="text-3xl font-bold text-amber-600 mt-2">{operations.openComplaints}</div>
          <div className="text-xs text-slate-500 mt-1">
            {operations.inProgressComplaints} in progress · {operations.pendingMaintenance} maintenance tasks
          </div>
        </div>
      </div>

      {/* Housekeeping and Services Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Housekeeping Duties
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Scheduled Tasks</span>
              <span className="font-semibold text-slate-900">{operations.housekeepingTasksTotal}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Completed Checklist Tasks</span>
              <span className="font-semibold text-emerald-600">{operations.housekeepingCompleted}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2">
              <span className="text-slate-600">Completion Health</span>
              <span className="font-semibold text-slate-900">
                {operations.housekeepingTasksTotal > 0
                  ? Math.round((operations.housekeepingCompleted / operations.housekeepingTasksTotal) * 100)
                  : 100}%
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Laundry & Resident Turnover
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Active Laundry Batches</span>
              <span className="font-semibold text-sky-600">{operations.laundryActiveRequests}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Arrivals Scheduled</span>
              <span className="font-semibold text-slate-900">{occupancy.arrivalsInPeriod}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2">
              <span className="text-slate-600">Departures Scheduled</span>
              <span className="font-semibold text-slate-900">{occupancy.departuresInPeriod}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
