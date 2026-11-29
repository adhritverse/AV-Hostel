import React from 'react';
import Link from 'next/link';
import { DashboardSectionHeader } from './DashboardSectionHeader';

export function SuperAdminQuickActions() {
  const quickLinks = [
    {
      id: 'users',
      label: 'User Management',
      sublabel: 'Accounts & Roles',
      href: '/workspace/users',
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#2563EB]',
      hoverBg: 'group-hover:bg-[#2563EB]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
    },
    {
      id: 'platform-managers',
      label: 'Platform Managers',
      sublabel: 'Municipal Scopes',
      href: '/workspace/platform-managers',
      iconBg: 'bg-[#F0FDF4]',
      iconColor: 'text-[#16A34A]',
      hoverBg: 'group-hover:bg-[#16A34A]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      ),
    },
    {
      id: 'owner-onboarding',
      label: 'Owner Onboarding',
      sublabel: 'KYC & Trade Licenses',
      href: '/workspace/owner-kyc',
      iconBg: 'bg-[#FEF3C7]',
      iconColor: 'text-[#D97706]',
      hoverBg: 'group-hover:bg-[#D97706]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      id: 'property-verification',
      label: 'Property Verification',
      sublabel: 'Listing Approvals',
      href: '/workspace/verifications',
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#2563EB]',
      hoverBg: 'group-hover:bg-[#2563EB]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
    },
    {
      id: 'bookings',
      label: 'Bookings & Demand',
      sublabel: 'Pipeline & Reservations',
      href: '/workspace/bookings',
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#2563EB]',
      hoverBg: 'group-hover:bg-[#2563EB]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      id: 'monetization',
      label: 'Platform Monetization',
      sublabel: 'Commissions & Subscriptions',
      href: '/workspace/finance/monetization',
      iconBg: 'bg-[#F0FDF4]',
      iconColor: 'text-[#16A34A]',
      hoverBg: 'group-hover:bg-[#16A34A]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      id: 'support',
      label: 'Support & Disputes',
      sublabel: 'Tickets & Grievances',
      href: '/workspace/support',
      iconBg: 'bg-[#FEF2F2]',
      iconColor: 'text-[#DC2626]',
      hoverBg: 'group-hover:bg-[#DC2626]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
    },
    {
      id: 'metrics',
      label: 'Analytics & Reports',
      sublabel: 'BI & Data Exports',
      href: '/workspace/metrics',
      iconBg: 'bg-[#F8FAFC]',
      iconColor: 'text-[#102A43]',
      hoverBg: 'group-hover:bg-[#102A43]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
    {
      id: 'audit',
      label: 'Audit & Compliance',
      sublabel: 'Immutable Audit Trail',
      href: '/workspace/audit',
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#2563EB]',
      hoverBg: 'group-hover:bg-[#2563EB]',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <DashboardSectionHeader
        title="Quick Administration"
        badge="Navigation Shortcuts"
        description="Direct administrative access points to all authorized platform operations and management modules."
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-9 gap-3">
        {quickLinks.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="p-3 bg-white rounded-xl border border-[#E2E8F0] shadow-2xs hover:border-[#2563EB] hover:bg-[#F8FAFC] transition-all flex flex-col justify-between group"
          >
            <div
              className={`w-7 h-7 rounded-lg ${item.iconBg} ${item.iconColor} flex items-center justify-center mb-2.5 ${item.hoverBg} group-hover:text-white transition-colors`}
            >
              {item.icon}
            </div>
            <div>
              <span className="text-xs font-bold text-[#102A43] block leading-tight truncate">
                {item.label}
              </span>
              <span className="text-[10px] text-[#64748B] block mt-0.5 truncate">
                {item.sublabel}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
