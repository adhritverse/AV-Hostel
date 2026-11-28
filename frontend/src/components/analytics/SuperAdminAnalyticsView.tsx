'use client';

import React from 'react';
import { SuperAdminAnalytics } from '@/types/analytics';
import { formatMinorUnitsToInr } from '@/lib/format';

interface Props {
  data: SuperAdminAnalytics;
}

export function SuperAdminAnalyticsView({ data }: Props) {
  const { properties, inventory, bookings, monetization, cityPerformance } = data;

  return (
    <div className="space-y-8">
      {/* Platform Health KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Verified Properties</span>
            <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{properties.verified}</div>
          <div className="text-xs text-slate-500 mt-1">
            Total {properties.total} across platform ({properties.pendingVerification} pending review)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Platform Occupancy</span>
            <svg className="w-4 h-4 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{inventory.occupancyRatePercentage}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {inventory.occupiedBeds} occupied / {inventory.availableBeds} vacant / {inventory.totalBeds} total beds
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Marketplace Conversion</span>
            <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{bookings.conversionRatePercentage}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {bookings.confirmedBookings} confirmed out of {bookings.enquiriesTotal + bookings.visitsScheduled} inquiries & visits
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Commission Volume</span>
            <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">
            {formatMinorUnitsToInr(monetization.totalCommissionAmountMinor)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {formatMinorUnitsToInr(monetization.paidCommissionAmountMinor)} settled · {formatMinorUnitsToInr(monetization.pendingCommissionAmountMinor)} pending
          </div>
        </div>
      </div>

      {/* Subscription & Monetization Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Hostel SaaS Subscription Plans
          </h3>
          <div className="space-y-3">
            {monetization.subscriptionPlansBreakdown.map((plan) => (
              <div key={plan.planCode} className="flex items-center justify-between p-3 rounded-lg bg-slate-50/70 border border-slate-200/60">
                <div>
                  <span className="font-semibold text-slate-900 text-sm">{plan.planName}</span>
                  <span className="ml-2 px-2 py-0.5 text-[10px] font-mono uppercase bg-slate-200 text-slate-700 rounded">
                    {plan.planCode}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900">{plan.count} active hosts</div>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
              <span>Active Subscriptions: {monetization.activeSubscriptionsCount}</span>
              <span>Free Trials: {monetization.trialSubscriptionsCount}</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-4">
            Commission Ledger Status
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Paid & Settled Payouts</span>
              <span className="font-semibold text-emerald-600">
                {formatMinorUnitsToInr(monetization.paidCommissionAmountMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Pending Review</span>
              <span className="font-semibold text-amber-600">
                {formatMinorUnitsToInr(monetization.pendingCommissionAmountMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
              <span className="text-slate-600">Payable Approved Dues</span>
              <span className="font-semibold text-sky-600">
                {formatMinorUnitsToInr(monetization.payableCommissionAmountMinor)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm py-2">
              <span className="text-slate-600">Reversals & Refunds</span>
              <span className="font-semibold text-rose-600">
                {formatMinorUnitsToInr(monetization.reversedCommissionAmountMinor)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* City-Wise Platform Performance Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="p-5 border-b border-slate-200/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">
            City Performance Breakdown
          </h3>
          <span className="text-xs text-slate-500 font-mono">Live Municipal Aggregation</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">City</th>
                <th className="py-3 px-4">Properties</th>
                <th className="py-3 px-4">Total Beds</th>
                <th className="py-3 px-4">Occupied Beds</th>
                <th className="py-3 px-4">Occupancy Rate</th>
                <th className="py-3 px-4">Active Residents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cityPerformance.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No city performance records found.
                  </td>
                </tr>
              ) : (
                cityPerformance.map((city) => (
                  <tr key={city.city} className="hover:bg-slate-50/50 transition">
                    <td className="py-3 px-4 font-semibold text-slate-900">{city.city}</td>
                    <td className="py-3 px-4 text-slate-600">{city.propertyCount}</td>
                    <td className="py-3 px-4 text-slate-600">{city.totalBeds}</td>
                    <td className="py-3 px-4 text-slate-600">{city.occupiedBeds}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        city.occupancyRatePercentage >= 80 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {city.occupancyRatePercentage}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{city.activeTenants}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
