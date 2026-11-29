'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';
import { RoleBadge } from './RoleBadge';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { useWorkspace } from '../../hooks/useWorkspace';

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
  '/workspace': {
    title: 'Workspace Command',
    subtitle: 'Operational dashboard, telemetry, and live action queues',
  },
  '/marketplace': {
    title: 'Explore Hostels',
    subtitle: 'Verified student accommodations, rooms, and real-time availability',
  },
  '/workspace/saved': {
    title: 'Saved Favorites',
    subtitle: 'Bookmarked hostels and saved accommodations',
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
    title: 'Hostel Properties & Inventory',
    subtitle: 'Property registry, room capacity, and active bed inventory',
  },
  '/workspace/bookings': {
    title: 'Bookings & Demand Management',
    subtitle: 'Reservation requests, stay bookings, and confirmation workflows',
  },
  '/workspace/enquiries': {
    title: 'Enquiries & Inquiries',
    subtitle: 'Resident and prospective student enquiry pipeline',
  },
  '/workspace/visits': {
    title: 'Physical Visits',
    subtitle: 'Scheduled student hostel walkthroughs and visit inspections',
  },
  '/workspace/tenants': {
    title: 'Tenant Directory & KYC',
    subtitle: 'Resident profiles, identity documents, and tenancy verification',
  },
  '/workspace/allocations': {
    title: 'Room & Bed Allocations',
    subtitle: 'Bed inventory assignments, check-ins, transfers, and checkouts',
  },
  '/workspace/agreements': {
    title: 'Rental Agreements',
    subtitle: 'Lease contracts, legal terms, and attached signed documents',
  },
  '/workspace/attendance': {
    title: 'Roll Call Attendance',
    subtitle: 'Daily resident roll-call logs and presence tracking',
  },
  '/workspace/visitors': {
    title: 'Visitor Passes & Security',
    subtitle: 'Visitor entry logs, approval passes, and check-in verifications',
  },
  '/workspace/finance': {
    title: 'Finances & Invoices',
    subtitle: 'Rent payments, billing statements, and collection ledger',
  },
  '/workspace/finance/expenses': {
    title: 'Operational Expenses',
    subtitle: 'Hostel utility bills, repairs, and vendor expense tracking',
  },
  '/workspace/finance/monetization': {
    title: 'Platform Monetization & Commissions',
    subtitle: 'Subscription plans, owner billing tiers, and marketplace commissions',
  },
  '/workspace/operations': {
    title: 'Operations & Maintenance',
    subtitle: 'Resident complaints triage, work orders, and repairs',
  },
  '/workspace/operations/services': {
    title: 'Housekeeping & Laundry',
    subtitle: 'Daily cleaning checklists and laundry batch operations',
  },
  '/workspace/notices': {
    title: 'Hostel Notice Board',
    subtitle: 'Resident announcements, guidelines, and urgent notifications',
  },
  '/workspace/move-out': {
    title: 'Move-Out & Settlement',
    subtitle: 'Move-out requests, room inspections, and deposit settlements',
  },
  '/workspace/documents': {
    title: 'Resident Documents',
    subtitle: 'Identity verification credentials and tenancy legal documents',
  },
  '/workspace/support': {
    title: 'Support & Dispute Desk',
    subtitle: 'Manage cross-role support tickets, incident priority, and resolutions',
  },
  '/workspace/metrics': {
    title: 'Analytics & Business Intelligence',
    subtitle: 'Occupancy telemetry, operational velocity, and reports',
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
  '/workspace/owner/profile': {
    title: 'Commercial Entity & KYC Profile',
    subtitle: 'Business registrations, trade licenses, and tax identification',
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
  const { activeWorkspace, activeRoleKey } = useWorkspace();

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
      title: activeWorkspace?.roleName || 'Workspace',
      subtitle: `Scope: ${activeWorkspace?.scopeType || 'own_record'}`,
    };
  }, [pathname, activeWorkspace]);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] shadow-[0_1px_2px_rgb(0,0,0,0.02)]">
      <div className="px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Left: Mobile hamburger + Desktop rail toggle + Breadcrumbs & Titles */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Desktop quick toggle when sidebar is collapsed */}
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="hidden lg:flex p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              title="Expand sidebar (⌘+B)"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {/* Breadcrumbs & Page title */}
          <div className="flex flex-col min-w-0 justify-center">
            <AdminBreadcrumbs />
            <h1 className="text-sm sm:text-base font-bold text-[#102A43] tracking-tight truncate leading-tight">
              {currentConfig.title}
            </h1>
          </div>
        </div>

        {/* Right: Public Site link + Notification bell + RoleBadge + WorkspaceSwitcher + Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Public Site button */}
          <Link
            href="/marketplace"
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC] border border-[#E2E8F0] transition-colors"
          >
            <span>Public Site</span>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </Link>

          {/* Notification Bell */}
          <Link
            href="/workspace/notifications"
            className="relative p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            title="Notifications"
            aria-label={`Notifications ${unreadNotificationsCount > 0 ? `(${unreadNotificationsCount} unread)` : ''}`}
          >
            <svg
              className="w-4.5 h-4.5"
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
              <span className="absolute top-1 right-1 flex h-3.5 min-w-3.5 px-0.5 items-center justify-center rounded-full bg-[#DC2626] text-[8px] font-bold text-white shadow-2xs">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </Link>

          {/* Active Role Indicator */}
          <div className="hidden lg:flex items-center">
            <RoleBadge roleKey={activeRoleKey} size="sm" />
          </div>

          {/* Workspace Switcher */}
          <WorkspaceSwitcher />

          {/* Clerk Profile Avatar */}
          <div className="flex items-center pl-1 border-l border-[#E2E8F0]">
            <UserButton
              appearance={{
                elements: {
                  avatarBox: 'w-7.5 h-7.5 rounded-lg shadow-2xs border border-[#E2E8F0]',
                },
              }}
            />
          </div>
        </div>
      </div>
    </header>
  );
};
