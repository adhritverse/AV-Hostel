'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser, useClerk } from '@clerk/nextjs';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';
import { useWorkspace } from '../../hooks/useWorkspace';
import { RoleKey, ROLE_KEYS } from '../../types/auth';

interface AdminHeaderProps {
  unreadNotificationsCount?: number;
  onOpenMobileNav: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const PAGE_TITLE_MAP: Record<string, { title: string; subtitle?: string; roleOverrides?: Partial<Record<RoleKey, { title: string; subtitle?: string }>> }> = {
  '/admin': {
    title: 'Platform Command Center',
    subtitle: 'System telemetry, KPI benchmarks, and pending triage workflows',
  },
  '/workspace': {
    title: 'Workspace Command',
    subtitle: 'Operational dashboard, telemetry, and live action queues',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Property Operations Command',
        subtitle: 'Live hostel occupancy, roll call attendance, resident triage & facility tasks',
      },
      [ROLE_KEYS.HOSTEL_OWNER]: {
        title: 'Property Owner Hub',
        subtitle: 'Portfolio revenue, inventory occupancy, tenant leases, and business analytics',
      },
      [ROLE_KEYS.PLATFORM_MANAGER]: {
        title: 'City Operations Command',
        subtitle: 'Municipal property verifications, KYC audits, and assigned region telemetry',
      },
      [ROLE_KEYS.STUDENT_TENANT]: {
        title: 'Resident Living Hub',
        subtitle: 'Active bed stay, rental agreement, room maintenance, and monthly dues',
      },
    },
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
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Assigned Hostels & Inventory',
        subtitle: 'Assigned properties, buildings, room layouts, and bed occupancy',
      },
    },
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
    subtitle: 'Resident profiles, identity documents, emergency contacts, and tenancy status',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Resident Tenant Directory',
        subtitle: 'Verified resident student roster, emergency contacts, and KYC dossiers',
      },
    },
  },
  '/workspace/allocations': {
    title: 'Bed Allocations & Occupancy',
    subtitle: 'Bed inventory assignments, check-ins, resident transfers, and departures',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Bed Allocations & Stays',
        subtitle: 'Live room and bed assignments, room transfers, and check-outs across assigned hostels',
      },
    },
  },
  '/workspace/agreements': {
    title: 'Rental Agreements',
    subtitle: 'Tenancy contracts, legal terms, and attached signed lease documents',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Rental Agreements & Leases',
        subtitle: 'Resident stay agreements, contract durations, and signed document status',
      },
    },
  },
  '/workspace/attendance': {
    title: 'Roll Call Attendance',
    subtitle: 'Daily resident roll-call logs, night curfews, and presence tracking',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Daily Roll Call Attendance',
        subtitle: 'Nightly resident roll-call logs, overnight leave approvals, and student presence',
      },
    },
  },
  '/workspace/visitors': {
    title: 'Visitor Passes & Security',
    subtitle: 'Visitor entry logs, approval passes, check-in verifications, and gate security',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Visitor Passes & Gate Control',
        subtitle: 'Gate security logs, guest check-ins, visitor pass authorizations, and departures',
      },
    },
  },
  '/workspace/finance': {
    title: 'Finances & Invoices',
    subtitle: 'Rent payments, billing statements, and collection ledger',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Finances & Resident Dues',
        subtitle: 'Resident invoice statuses, pending dues, and payment claim verifications',
      },
    },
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
    subtitle: 'Maintenance tickets, resident complaints, and repair task workflows',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Operations & Maintenance Command',
        subtitle: 'Resident complaint triage, maintenance work orders, and repairs',
      },
    },
  },
  '/workspace/operations/services': {
    title: 'Housekeeping & Services',
    subtitle: 'Facility cleaning schedules, food mess configurations, and laundry batches',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Housekeeping & Facility Living',
        subtitle: 'Daily room & common area cleaning, meal schedules, and laundry requests',
      },
    },
  },
  '/workspace/notices': {
    title: 'Notice Board Announcements',
    subtitle: 'Broadcast hostel announcements, curfews, maintenance warnings, and events',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Hostel Notice Board',
        subtitle: 'Publish student notices, curfew updates, housekeeping announcements, and emergency alerts',
      },
    },
  },
  '/workspace/move-out': {
    title: 'Move-Out Inspections & Checkout',
    subtitle: 'Resident departure requests, room physical inspections, and key handovers',
    roleOverrides: {
      [ROLE_KEYS.PROPERTY_MANAGER_WARDEN]: {
        title: 'Move-Out Room Inspections',
        subtitle: 'Inspect room condition, inventory checklist, and record checkout before security release',
      },
    },
  },
  '/workspace/support': {
    title: 'Help & Support Center',
    subtitle: 'Technical assistance, dispute resolution, and platform enquiry tickets',
  },
  '/workspace/profile': {
    title: 'Account Profile & Security',
    subtitle: 'Manage personal details, login credentials, sessions, and notification preferences',
  },
  '/workspace/notifications': {
    title: 'Notification Center',
    subtitle: 'Operational alerts, system notices, and urgent message broadcasts',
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
  const { signOut } = useClerk();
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

  // Match title configuration with role-specific customization
  const currentConfig = React.useMemo(() => {
    let base = PAGE_TITLE_MAP[pathname];
    if (!base) {
      for (const [prefix, config] of Object.entries(PAGE_TITLE_MAP)) {
        if (pathname.startsWith(`${prefix}/`)) {
          base = config;
          break;
        }
      }
    }

    if (base) {
      if (activeRoleKey && base.roleOverrides?.[activeRoleKey]) {
        return {
          title: base.roleOverrides[activeRoleKey]!.title,
          subtitle: base.roleOverrides[activeRoleKey]!.subtitle || base.subtitle,
        };
      }
      return {
        title: base.title,
        subtitle: base.subtitle,
      };
    }

    return {
      title: activeWorkspace?.roleName || 'Workspace',
      subtitle: `Scope: ${activeWorkspace?.scopeType || 'assigned_property'}`,
    };
  }, [pathname, activeRoleKey, activeWorkspace]);

  const userDisplayName =
    user?.fullName || user?.firstName || user?.username || 'Property Manager';
  const userEmail =
    user?.primaryEmailAddress?.emailAddress || 'warden@avhostel.com';
  const userInitials = (userDisplayName || 'P').charAt(0).toUpperCase();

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

  const isWarden = activeRoleKey === ROLE_KEYS.PROPERTY_MANAGER_WARDEN;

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
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight truncate leading-tight mt-0.5">
                {currentConfig.title}
              </h1>
              {isWarden && (
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  Operations
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Area: Minimal Apple-inspired action cluster */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* 1. Public Site Link */}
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

          {/* 3. User Profile Avatar with Dropdown Menu */}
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
                      {activeWorkspace?.roleName || 'Property Operations'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {activeWorkspace?.scopeType || 'assigned_property'}
                    </span>
                  </div>
                </div>

                {/* Workspace / Role Selector within Dropdown if multiple roles exist */}
                {availableRoles.length > 1 && (
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1 mb-1">
                      Switch Workspace ({availableRoles.length})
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
                    <span>Profile & Account Settings</span>
                  </Link>

                  <Link
                    href="/workspace/profile#security"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    <span>Login & Security</span>
                  </Link>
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
