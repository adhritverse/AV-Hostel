'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';
import { RoleBadge } from './RoleBadge';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { ROLE_KEYS } from '../../types/auth';

interface AdminHeaderProps {
  unreadNotificationsCount?: number;
  onOpenMobileNav: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const PAGE_TITLE_MAP: Record<string, { title: string; subtitle?: string }> = {
  '/admin': {
    title: 'Platform Command Center',
    subtitle: 'System telemetry, KPI benchmarks, and pending triage workflows',
  },
  '/workspace/users': {
    title: 'User & Role Directory',
    subtitle: 'Manage platform accounts, security states, and role assignments',
  },
  '/workspace/platform-managers': {
    title: 'Platform Manager Delegation',
    subtitle: 'Delegate municipal scope and granular operational permissions',
  },
  '/workspace/owner-kyc': {
    title: 'Hostel Owner Onboarding & KYC',
    subtitle: 'Audit commercial licenses, identity credentials, and bank registrations',
  },
  '/workspace/verifications': {
    title: 'Property Verification Queue',
    subtitle: 'Review listing details, floor plans, room configurations, and photos',
  },
  '/workspace/properties': {
    title: 'Platform Property Inventory',
    subtitle: 'Global property registry, room capacity, and active bed inventory',
  },
  '/workspace/bookings': {
    title: 'Bookings & Demand Management',
    subtitle: 'Global reservation log, student bookings, and admin override controls',
  },
  '/workspace/support': {
    title: 'Support & Dispute Desk',
    subtitle: 'Manage cross-role support tickets, incident priority, and resolutions',
  },
  '/workspace/finance/monetization': {
    title: 'Platform Monetization & Commissions',
    subtitle: 'Subscription plans, owner billing tiers, and marketplace commissions',
  },
  '/workspace/metrics': {
    title: 'Analytics & Business Intelligence',
    subtitle: 'Financial velocity, density metrics, and downloadable audit reports',
  },
  '/workspace/audit': {
    title: 'System Audit & Compliance Stream',
    subtitle: 'Immutable record of platform mutations, security changes, and approvals',
  },
  '/workspace/settings': {
    title: 'System Health & Diagnostics',
    subtitle: 'Runtime telemetry, database connection health, and infrastructure parameters',
  },
  '/workspace/profile': {
    title: 'Account & Security Profile',
    subtitle: 'Manage identity credentials, active workspaces, and security sessions',
  },
  '/workspace/notifications': {
    title: 'Notification Center',
    subtitle: 'Operational alerts, system notices, and triage queue dispatches',
  },
};

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  unreadNotificationsCount = 0,
  onOpenMobileNav,
  collapsed,
  onToggleCollapse,
}) => {
  const pathname = usePathname();

  // Match title configuration
  const currentConfig = React.useMemo(() => {
    if (PAGE_TITLE_MAP[pathname]) {
      return PAGE_TITLE_MAP[pathname];
    }
    // Prefix match for dynamic routes (e.g. /workspace/properties/[id])
    for (const [prefix, config] of Object.entries(PAGE_TITLE_MAP)) {
      if (pathname.startsWith(`${prefix}/`)) {
        return config;
      }
    }
    return {
      title: 'Command Center',
      subtitle: 'Platform Administration Console',
    };
  }, [pathname]);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80 shadow-2xs">
      <div className="px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
        {/* Left: Mobile hamburger + Desktop rail toggle + Breadcrumbs & Titles */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA]"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Desktop quick toggle when sidebar is collapsed */}
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA]"
              title="Expand sidebar (⌘+B)"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {/* Breadcrumbs & Page title */}
          <div className="flex flex-col min-w-0">
            <AdminBreadcrumbs />
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate mt-0.5">
              {currentConfig.title}
            </h1>
          </div>
        </div>

        {/* Right: Notification bell + RoleBadge + WorkspaceSwitcher + Profile */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Notification Bell */}
          <Link
            href="/workspace/notifications"
            className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA]"
            title="Notifications"
            aria-label={`Notifications ${unreadNotificationsCount > 0 ? `(${unreadNotificationsCount} unread)` : ''}`}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              />
            </svg>
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow-xs">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </Link>

          {/* Active Role Indicator */}
          <div className="hidden sm:flex items-center">
            <RoleBadge roleKey={ROLE_KEYS.SUPER_ADMIN} size="sm" />
          </div>

          {/* Workspace Switcher */}
          <WorkspaceSwitcher />

          {/* Clerk Profile Avatar */}
          <div className="flex items-center pl-1 border-l border-slate-200">
            <UserButton
              appearance={{
                elements: {
                  avatarBox: 'w-8 h-8 rounded-lg shadow-2xs border border-slate-200',
                },
              }}
            />
          </div>
        </div>
      </div>
    </header>
  );
};
