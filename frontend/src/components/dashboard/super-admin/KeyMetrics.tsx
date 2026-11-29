import React from 'react';
import { SuperAdminDashboardData } from '../../../types/admin';

interface KeyMetricsProps {
  data: SuperAdminDashboardData | null;
}

export function KeyMetrics({ data }: KeyMetricsProps) {
  const kpis = data?.kpis;

  const totalUsers = kpis?.users?.total;
  const totalProperties = kpis?.properties?.total;
  const totalBookings = kpis?.bookings?.total;
  const occupiedBeds = kpis?.beds?.occupied;

  const metrics = [
    {
      id: 'total-users',
      label: 'Total Users',
      sublabel: 'Registered platform users',
      value: totalUsers,
      status: kpis?.users?.status || 'available',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
      iconBg: 'bg-[#EFF6FF]',
    },
    {
      id: 'total-properties',
      label: 'Total Properties',
      sublabel: 'Listed hostel properties',
      value: totalProperties,
      status: kpis?.properties?.status || 'available',
      icon: (
        <svg className="w-5 h-5 text-[#16A34A]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      iconBg: 'bg-[#F0FDF4]',
    },
    {
      id: 'total-bookings',
      label: 'Total Bookings',
      sublabel: 'Platform bookings made',
      value: totalBookings,
      status: kpis?.bookings?.status || 'available',
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      iconBg: 'bg-[#EFF6FF]',
    },
    {
      id: 'occupied-beds',
      label: 'Occupied Beds',
      sublabel: 'Currently occupied capacity',
      value: occupiedBeds,
      status: kpis?.beds?.status || 'available',
      icon: (
        <svg className="w-5 h-5 text-[#102A43]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      ),
      iconBg: 'bg-[#F8FAFC]',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((m) => {
        const isUnavailable = m.status === 'unavailable' || m.value === null || m.value === undefined;
        return (
          <div
            key={m.id}
            className="bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                {m.label}
              </span>
              <div className={`w-8 h-8 rounded-lg ${m.iconBg} flex items-center justify-center shrink-0`}>
                {m.icon}
              </div>
            </div>

            <div className="mt-3">
              {isUnavailable ? (
                <span className="text-sm font-semibold text-slate-400 italic">
                  Data Unavailable
                </span>
              ) : (
                <span className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
                  {typeof m.value === 'number' ? m.value.toLocaleString() : m.value}
                </span>
              )}
              <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                {m.sublabel}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
