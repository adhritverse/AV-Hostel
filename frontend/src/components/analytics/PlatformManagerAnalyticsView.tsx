'use client';

import React from 'react';
import { PlatformManagerAnalytics } from '@/types/analytics';

interface Props {
  data: PlatformManagerAnalytics;
}

export function PlatformManagerAnalyticsView({ data }: Props) {
  const { assignedCities, properties, inventory, demand, operations, cityBreakdown } = data;

  return (
    <div className="space-y-8">
      {/* Delegated Scope Banner */}
      <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-sky-100 flex items-center justify-center text-sky-700">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Assigned Municipal Authority
            </span>
            <div className="text-sm font-bold text-slate-900">
              {assignedCities.length > 0 ? assignedCities.join(', ') : 'No Assigned City'}
            </div>
          </div>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-md bg-white border border-slate-200 font-mono text-slate-600">
          Strict Scope Isolation
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            City Properties
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{properties.total}</div>
          <div className="text-xs text-slate-500 mt-1">
            {properties.verified} verified · {properties.pendingVerification} in review pipeline
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            City Occupancy
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{inventory.occupancyRatePercentage}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {inventory.occupiedBeds} occupied / {inventory.availableBeds} vacant beds
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Demand & Enquiries
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{demand.enquiriesCount}</div>
          <div className="text-xs text-slate-500 mt-1">
            {demand.visitsCompleted} completed visits · {demand.confirmedBookingsCount} bookings
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Operational Open Tasks
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2">{operations.openComplaints}</div>
          <div className="text-xs text-slate-500 mt-1">
            {operations.escalatedComplaints} escalated · {operations.pendingMaintenance} maintenance pending
          </div>
        </div>
      </div>

      {/* City Breakdown Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="p-5 border-b border-slate-200/80">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">
            Municipal Zone Inventory Status
          </h3>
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cityBreakdown.map((row) => (
                <tr key={row.city} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{row.city}</td>
                  <td className="py-3 px-4 text-slate-600">{row.propertyCount}</td>
                  <td className="py-3 px-4 text-slate-600">{row.totalBeds}</td>
                  <td className="py-3 px-4 text-slate-600">{row.occupiedBeds}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{row.occupancyRatePercentage}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
