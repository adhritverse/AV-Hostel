'use client';

import React from 'react';
import { OwnerAnalytics } from '@/types/analytics';
import { formatMinorUnitsToInr } from '@/lib/format';

interface Props {
  data: OwnerAnalytics;
}

export function OwnerAnalyticsView({ data }: Props) {
  const { propertyCount, occupancy, financials, operations } = data;

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Portfolio Occupancy
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{occupancy.occupancyRatePercentage}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {occupancy.occupiedBeds} occupied / {occupancy.availableBeds} vacant across {propertyCount} properties
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Verified Rent Collected
          </div>
          <div className="text-3xl font-bold text-emerald-600 mt-2">
            {formatMinorUnitsToInr(financials.totalCollectedMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Collection rate: {financials.collectionRatePercentage}% ({formatMinorUnitsToInr(financials.totalOverdueMinor)} outstanding)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Verified Operating Expenses
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">
            {formatMinorUnitsToInr(financials.totalExpensesMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {formatMinorUnitsToInr(financials.unverifiedExpensesMinor)} pending verification
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Net Operating Income (NOI)
          </div>
          <div className={`text-3xl font-bold mt-2 ${financials.netOperatingIncomeMinor >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatMinorUnitsToInr(financials.netOperatingIncomeMinor)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Verified collections minus verified expenses
          </div>
        </div>
      </div>

      {/* Financial Governance & Deposit Settlement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Security Deposits & Escrow Liability
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Active Deposits Held</span>
              <span className="font-semibold text-slate-900">
                {formatMinorUnitsToInr(financials.totalDepositsHeldMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Deductions Liquidated</span>
              <span className="font-semibold text-rose-600">
                {formatMinorUnitsToInr(financials.totalDepositsDeductedMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Refunded to Tenants</span>
              <span className="font-semibold text-sky-600">
                {formatMinorUnitsToInr(financials.totalDepositsRefundedMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2">
              <span className="text-slate-600">Fully Settled Move-Outs</span>
              <span className="font-semibold text-slate-900">
                {financials.settledDepositsCount} tenants
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Hostel Operations & Service Health
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Open Resident Complaints</span>
              <span className="font-semibold text-amber-600">{operations.openComplaints}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Pending Maintenance Tasks</span>
              <span className="font-semibold text-slate-900">{operations.pendingMaintenance}</span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Housekeeping Completion Rate</span>
              <span className="font-semibold text-emerald-600">
                {operations.housekeepingTaskCompletionRate}%
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2">
              <span className="text-slate-600">Pending Laundry Requests</span>
              <span className="font-semibold text-slate-900">
                {operations.laundryRequestsPending}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
