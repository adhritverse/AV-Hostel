'use client';

import React from 'react';
import { StudentAnalytics } from '@/types/analytics';
import { formatMinorUnitsToInr } from '@/lib/format';

interface Props {
  data: StudentAnalytics;
}

export function StudentAnalyticsView({ data }: Props) {
  const { stay, financialSummary, activity } = data;

  return (
    <div className="space-y-8">
      {/* Current Stay Banner */}
      <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Resident Stay Profile
            </span>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              {stay.hasActiveStay ? stay.propertyName : 'No Active Tenancy'}
            </h2>
            {stay.hasActiveStay && (
              <p className="text-sm text-slate-600 mt-1">
                Room {stay.roomNumber || '—'} · Bed {stay.bedNumber || '—'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
              stay.hasActiveStay ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
            }`}>
              {stay.hasActiveStay ? 'Active Resident' : 'Inactive'}
            </span>
          </div>
        </div>
      </div>

      {/* Financial Account Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Total Invoiced
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">
            {formatMinorUnitsToInr(financialSummary.totalBilledMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Lifetime invoices issued for current stay
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Verified Payments
          </div>
          <div className="text-3xl font-bold text-emerald-600 mt-2">
            {formatMinorUnitsToInr(financialSummary.totalPaidMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {financialSummary.unverifiedPaymentsCount} payments currently in review
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Current Outstanding Balance
          </div>
          <div className={`text-3xl font-bold mt-2 ${financialSummary.totalOutstandingMinor > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {formatMinorUnitsToInr(financialSummary.totalOutstandingMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Deposit held: {formatMinorUnitsToInr(financialSummary.depositHeldMinor)}
          </div>
        </div>
      </div>

      {/* Activity & Requests */}
      <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
          Stay Activity & Service Requests
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">Open Complaints</span>
            <div className="text-2xl font-bold text-slate-900 mt-1">{activity.openComplaintsCount}</div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">Days Present</span>
            <div className="text-2xl font-bold text-emerald-600 mt-1">{activity.attendancePresentDays}</div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">Active Laundry</span>
            <div className="text-2xl font-bold text-sky-600 mt-1">{activity.activeLaundryRequests}</div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-100">
            <span className="text-xs text-slate-500 font-medium">Visitors Logged</span>
            <div className="text-2xl font-bold text-slate-900 mt-1">{activity.visitorsLogged}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
