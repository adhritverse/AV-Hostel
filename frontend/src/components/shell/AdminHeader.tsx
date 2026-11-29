'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser, useClerk } from '@clerk/nextjs';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';
import { useWorkspace } from '../../hooks/useWorkspace';
import { RoleKey } from '../../types/auth';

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
  const { user } = useUser();
  const { signOut, openUserProfile } = useClerk();
  const {
    activeWorkspace,
    activeRoleKey,
    workspaces,
    availableRoles,
    switchWorkspace,
    isSwitching,
  } = useWorkspace();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or pathname change
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsProfileOpen(false);
  }, [pathname]);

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

  const userDisplayName =
    user?.fullName || user?.firstName || user?.username || 'Super Admin';
  const userEmail =
    user?.primaryEmailAddress?.emailAddress || 'admin@avhostel.com';
  const userInitials = (userDisplayName || 'A').charAt(0).toUpperCase();

  const handleRoleSwitch = async (roleKey: RoleKey) => {
    if (roleKey === activeRoleKey) {
      setIsProfileOpen(false);
      return;
    }
    const success = await switchWorkspace(roleKey);
    if (success) {
      setIsProfileOpen(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 transition-colors">
      <div className="px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
        {/* Left Area: Sidebar toggle + Breadcrumbs & Page title */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* Mobile drawer toggle */}
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Desktop sidebar rail toggle (visible when sidebar is collapsed) */}
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              title="Expand sidebar (⌘+B)"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {/* Page Context: Breadcrumbs + Title */}
          <div className="flex flex-col min-w-0 justify-center">
            <div className="hidden sm:block">
              <AdminBreadcrumbs />
            </div>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight truncate leading-tight mt-0.5">
              {currentConfig.title}
            </h1>
          </div>
        </div>

        {/* Right Area: Minimal Apple-inspired action cluster */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* 1. Public Site Link (Icon-button on tablet/mobile, compact on desktop) */}
          <Link
            href="/marketplace"
            title="Open Public Marketplace"
            aria-label="Public Site"
            className="inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors text-xs font-medium"
          >
            <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span className="hidden md:inline">Public Site</span>
          </Link>

          {/* 2. Notifications Bell with unread dot */}
          <Link
            href="/workspace/notifications"
            className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </Link>

          {/* 3. User Profile Avatar with Apple-Style Dropdown Menu */}
          <div className="relative ml-1" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              aria-expanded={isProfileOpen}
              aria-label="User account menu"
              className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-700 hover:ring-2 hover:ring-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-all border border-slate-200 overflow-hidden"
            >
              {user?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.imageUrl}
                  alt={userDisplayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-semibold">{userInitials}</span>
              )}
            </button>

            {/* Profile Dropdown */}
            {isProfileOpen && (
              <div
                className="absolute right-0 mt-2 w-72 rounded-2xl bg-white shadow-xl border border-slate-200/90 py-2 z-50 animate-in fade-in zoom-in-95 duration-100 text-slate-800"
                role="menu"
              >
                {/* User Identity Header */}
                <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {userDisplayName}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {userEmail}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      {activeWorkspace?.roleName || 'Super Admin'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {activeWorkspace?.scopeType === 'platform_all' ? 'AV Platform' : activeWorkspace?.scopeType}
                    </span>
                  </div>
                </div>

                {/* Workspace / Role Selector within Dropdown if multiple roles exist */}
                {availableRoles.length > 1 && (
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1 mb-1">
                      Switch Role ({availableRoles.length})
                    </p>
                    <div className="space-y-0.5">
                      {workspaces.map((ws) => {
                        const isSelected = ws.roleKey === activeRoleKey;
                        return (
                          <button
                            key={ws.roleKey}
                            type="button"
                            onClick={() => handleRoleSwitch(ws.roleKey)}
                            disabled={isSwitching}
                            className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-700 font-medium'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate">{ws.roleName}</span>
                            {isSelected && (
                              <svg className="w-3.5 h-3.5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                <path
                                  fillRule="evenodd"
                                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                  clipRule="evenodd"
                                />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Account Navigation Links */}
                <div className="py-1 px-1">
                  <Link
                    href="/workspace/profile"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <span>Profile Settings</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      openUserProfile();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-lg transition-colors text-left"
                  >
                    <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span>Account Security</span>
                  </button>
                </div>

                {/* Sign Out Action */}
                <div className="pt-1 mt-1 border-t border-slate-100 px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      signOut();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg transition-colors text-left"
                  >
                    <svg className="w-4 h-4 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
