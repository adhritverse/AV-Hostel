import React from 'react';
import { SuperAdminDashboardKpis, SuperAdminDashboardData } from '../../../types/admin';
import { SuperAdminAnalytics } from '../../../types/analytics';
import { DashboardMetricCard } from './DashboardMetricCard';
import { DashboardSectionHeader } from './DashboardSectionHeader';
import { formatMinorUnitsToInr } from '../../../lib/format';

interface SuperAdminKpiGridProps {
  data: SuperAdminDashboardData | null;
  analyticsData: SuperAdminAnalytics | null;
}

export function SuperAdminKpiGrid({ data, analyticsData }: SuperAdminKpiGridProps) {
  const kpis = data?.kpis;
  const queues = data?.pendingQueues;

  const totalUsers = kpis?.users?.total;
  const activeUsers = kpis?.users?.active;
  const suspendedUsers = kpis?.users?.suspended;
  const pendingUsers = kpis?.users?.pending;

  const totalOwners = kpis?.owners?.total;
  const activeOwners = kpis?.owners?.active;

  const totalPMs = kpis?.platformManagers?.total;
  const activePMs = kpis?.platformManagers?.active;

  const totalProperties = kpis?.properties?.total;
  const verifiedProperties = kpis?.properties?.verified;
  const pendingProps = queues?.propertyVerifications?.count;

  const totalBeds = kpis?.beds?.total;
  const occupiedBeds = kpis?.beds?.occupied;
  const availableBeds = kpis?.beds?.available;

  const totalBookings = kpis?.bookings?.total;
  const pendingBookings = queues?.bookingRequests?.count;

  // Platform Monetization
  const totalCommissionMinor = analyticsData?.monetization?.totalCommissionAmountMinor;
  const settledCommissionMinor = analyticsData?.monetization?.paidCommissionAmountMinor;
  const pendingCommissionMinor = analyticsData?.monetization?.pendingCommissionAmountMinor;
  const activeSubscriptions = analyticsData?.monetization?.activeSubscriptionsCount;

  return (
    <div className="space-y-3">
      <DashboardSectionHeader
        title="Platform Overview"
        badge="Live Metrics"
        description="Core operational metrics across platform users, properties, inventory, demand, and monetization."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* 1. Total Users */}
        <DashboardMetricCard
          title="Total Users"
          value={totalUsers}
          status={kpis?.users?.status || 'available'}
          href="/workspace/users"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          }
          iconBg="bg-[#EFF6FF]"
          iconColor="text-[#2563EB]"
          submetrics={[
            { label: 'Active', value: activeUsers ?? 0, color: 'text-[#16A34A] font-semibold' },
            { label: 'Suspended', value: suspendedUsers ?? 0, color: 'text-[#DC2626] font-semibold' },
            { label: 'Pending', value: pendingUsers ?? 0, color: 'text-[#D97706] font-semibold' },
          ]}
        />

        {/* 2. Hostel Owners */}
        <DashboardMetricCard
          title="Hostel Owners"
          value={totalOwners}
          status={kpis?.owners?.status || 'available'}
          href="/workspace/owner-kyc"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          }
          iconBg="bg-[#F0FDF4]"
          iconColor="text-[#16A34A]"
          submetrics={[
            { label: 'Total', value: totalOwners ?? 0, color: 'font-medium' },
            { label: 'Active', value: activeOwners ?? 0, color: 'text-[#16A34A] font-semibold' },
          ]}
        />

        {/* 3. Platform Managers */}
        <DashboardMetricCard
          title="Platform Managers"
          value={totalPMs}
          status={kpis?.platformManagers?.status || 'available'}
          href="/workspace/platform-managers"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          }
          iconBg="bg-[#F8FAFC]"
          iconColor="text-[#102A43]"
          submetrics={[
            { label: 'Total', value: totalPMs ?? 0, color: 'font-medium' },
            { label: 'Active', value: activePMs ?? 0, color: 'text-[#2563EB] font-semibold' },
          ]}
        />

        {/* 4. Properties */}
        <DashboardMetricCard
          title="Properties"
          value={totalProperties}
          status={kpis?.properties?.status || 'available'}
          href="/workspace/properties"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          }
          iconBg="bg-[#EFF6FF]"
          iconColor="text-[#2563EB]"
          submetrics={[
            { label: 'Verified', value: verifiedProperties ?? 0, color: 'text-[#16A34A] font-semibold' },
            { label: 'Pending', value: pendingProps ?? 0, color: 'text-[#D97706] font-semibold' },
          ]}
        />

        {/* 5. Inventory */}
        <DashboardMetricCard
          title="Inventory (Beds)"
          value={totalBeds}
          status={kpis?.beds?.status || 'available'}
          href="/workspace/properties"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          }
          iconBg="bg-[#F8FAFC]"
          iconColor="text-[#102A43]"
          submetrics={[
            { label: 'Occupied', value: occupiedBeds ?? 0, color: 'font-semibold text-[#102A43]' },
            { label: 'Available', value: availableBeds ?? 0, color: 'text-[#16A34A] font-semibold' },
          ]}
        />

        {/* 6. Bookings */}
        <DashboardMetricCard
          title="Bookings"
          value={totalBookings}
          status={kpis?.bookings?.status || 'available'}
          href="/workspace/bookings"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          }
          iconBg="bg-[#EFF6FF]"
          iconColor="text-[#2563EB]"
          submetrics={[
            { label: 'Total', value: totalBookings ?? 0, color: 'font-medium' },
            { label: 'Pending Requests', value: pendingBookings ?? 0, color: 'text-[#D97706] font-semibold' },
          ]}
        />

        {/* 7. Platform Monetization */}
        <DashboardMetricCard
          title="Platform Monetization"
          value={
            totalCommissionMinor !== undefined && totalCommissionMinor !== null
              ? formatMinorUnitsToInr(totalCommissionMinor)
              : null
          }
          status={analyticsData ? 'available' : 'unavailable'}
          href="/workspace/finance/monetization"
          className="sm:col-span-2 lg:col-span-2"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
          iconBg="bg-[#F0FDF4]"
          iconColor="text-[#16A34A]"
          valueHighlightColor="text-[#16A34A] group-hover:text-[#15803D]"
          submetrics={[
            {
              label: 'Settled',
              value: settledCommissionMinor !== undefined ? formatMinorUnitsToInr(settledCommissionMinor) : '₹0',
              color: 'text-[#16A34A] font-semibold',
            },
            {
              label: 'Pending',
              value: pendingCommissionMinor !== undefined ? formatMinorUnitsToInr(pendingCommissionMinor) : '₹0',
              color: 'text-[#D97706] font-semibold',
            },
            {
              label: 'Active Subscriptions',
              value: activeSubscriptions ?? 0,
              color: 'text-[#2563EB] font-semibold',
            },
          ]}
        />
      </div>
    </div>
  );
}
