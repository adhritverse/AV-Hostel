'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, UserButton, SignOutButton } from '@clerk/nextjs';
import { useWorkspace } from '../../hooks/useWorkspace';
import { Logo } from '../../design-system/Logo';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { RoleBadge } from './RoleBadge';
import { RoleSelectorModal } from './RoleSelectorModal';
import { ROLE_KEYS, RoleKey } from '../../types/auth';
import { notificationApi } from '../../lib/notification-api';
import { AdminShell } from './AdminShell';

interface AppShellProps {
  children: React.ReactNode;
}

interface NavLinkItem {
  label: string;
  href: string;
}

interface NavGroupItem {
  label: string;
  items: NavLinkItem[];
}

type NavEntry =
  | { type: 'link'; label: string; href: string }
  | { type: 'group'; label: string; items: NavLinkItem[] };

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const pathname = usePathname();
  const { getToken, isSignedIn } = useAuth();
  const { activeRoleKey, isLoading, error, clearError } = useWorkspace();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const navRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
  }, [pathname, activeRoleKey]);

  useEffect(() => {
    let isMounted = true;
    async function loadUnreadCount() {
      if (!isSignedIn) return;
      try {
        const token = await getToken();
        if (!token) return;
        const res = await notificationApi.getUnreadCount(token, activeRoleKey || undefined);
        if (isMounted && res && typeof res.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // Silently catch background badge polling errors
      }
    }

    loadUnreadCount();
    return () => {
      isMounted = false;
    };
  }, [getToken, isSignedIn, activeRoleKey, pathname]);

  // Grouped Domain Navigation structure for clean, responsive desktop/mobile UX (Option 3)
  const getNavEntries = (role: RoleKey | null): NavEntry[] => {
    if (!role) return [];
    switch (role) {
      case ROLE_KEYS.HOSTEL_OWNER:
        return [
          { type: 'link', label: 'Overview', href: '/workspace' },
          {
            type: 'group',
            label: 'Properties & Pipeline',
            items: [
              { label: 'Properties & Inventory', href: '/workspace/properties' },
              { label: 'Owner KYC & Profile', href: '/workspace/owner/profile' },
              { label: 'Bookings', href: '/workspace/bookings' },
              { label: 'Enquiries', href: '/workspace/enquiries' },
              { label: 'Visits', href: '/workspace/visits' },
            ],
          },
          {
            type: 'group',
            label: 'Residents & Leases',
            items: [
              { label: 'Tenants & KYC', href: '/workspace/tenants' },
              { label: 'Bed Allocations', href: '/workspace/allocations' },
              { label: 'Rental Agreements', href: '/workspace/agreements' },
              { label: 'Roll Call Attendance', href: '/workspace/attendance' },
              { label: 'Visitor Passes', href: '/workspace/visitors' },
            ],
          },
          {
            type: 'group',
            label: 'Finances & Operations',
            items: [
              { label: 'Finances & Invoices', href: '/workspace/finance' },
              { label: 'Operations & Maintenance', href: '/workspace/operations' },
              { label: 'Notice Board', href: '/workspace/notices' },
              { label: 'Move-Out Requests', href: '/workspace/move-out' },
            ],
          },
          {
            type: 'group',
            label: 'Governance & Support',
            items: [
              { label: 'System Audit Logs', href: '/workspace/audit' },
              { label: 'Help & Support', href: '/workspace/support' },
            ],
          },
        ];
      case ROLE_KEYS.PROPERTY_MANAGER_WARDEN:
        return [
          { type: 'link', label: 'Warden Dashboard', href: '/workspace' },
          {
            type: 'group',
            label: 'Residents & Beds',
            items: [
              { label: 'Tenants & KYC', href: '/workspace/tenants' },
              { label: 'Bed Allocations', href: '/workspace/allocations' },
              { label: 'Daily Roll Call', href: '/workspace/attendance' },
              { label: 'Visitor Passes', href: '/workspace/visitors' },
            ],
          },
          {
            type: 'group',
            label: 'Agreements & Dues',
            items: [
              { label: 'Rental Agreements', href: '/workspace/agreements' },
              { label: 'Finances & Dues', href: '/workspace/finance' },
            ],
          },
          {
            type: 'group',
            label: 'Operations & Living',
            items: [
              { label: 'Operations & Complaints', href: '/workspace/operations' },
              { label: 'Notice Board', href: '/workspace/notices' },
              { label: 'Move-Out Inspections', href: '/workspace/move-out' },
            ],
          },
          { type: 'link', label: 'Help & Support', href: '/workspace/support' },
        ];
      case ROLE_KEYS.PLATFORM_MANAGER:
        return [
          { type: 'link', label: 'City Operations', href: '/workspace' },
          {
            type: 'group',
            label: 'Verifications & KYC',
            items: [
              { label: 'Property Verifications', href: '/workspace/verifications' },
              { label: 'Owner KYC Review', href: '/workspace/owner-kyc' },
            ],
          },
          {
            type: 'group',
            label: 'Marketplace & Audits',
            items: [
              { label: 'Marketplace Metrics', href: '/workspace/metrics' },
              { label: 'System Audit Logs', href: '/workspace/audit' },
            ],
          },
          { type: 'link', label: 'Support Tickets', href: '/workspace/support' },
        ];
      case ROLE_KEYS.SUPER_ADMIN:
        return [
          { type: 'link', label: 'Super Admin Overview', href: '/workspace' },
          {
            type: 'group',
            label: 'Users & Platform',
            items: [
              { label: 'User Directory', href: '/workspace/users' },
              { label: 'Platform Managers', href: '/workspace/platform-managers' },
              { label: 'Platform Settings', href: '/workspace/settings' },
            ],
          },
          {
            type: 'group',
            label: 'Verifications & Compliance',
            items: [
              { label: 'Property Verifications', href: '/workspace/verifications' },
              { label: 'Owner KYC Review', href: '/workspace/owner-kyc' },
            ],
          },
          {
            type: 'group',
            label: 'Analytics & Support',
            items: [
              { label: 'Marketplace Metrics', href: '/workspace/metrics' },
              { label: 'System Audit Logs', href: '/workspace/audit' },
              { label: 'Support Tickets', href: '/workspace/support' },
            ],
          },
        ];
      case ROLE_KEYS.STUDENT_TENANT:
      default:
        return [
          { type: 'link', label: 'My Resident Hub', href: '/workspace' },
          {
            type: 'group',
            label: 'Explore & Bookings',
            items: [
              { label: 'Explore Hostels', href: '/marketplace' },
              { label: 'Saved Favorites', href: '/workspace/saved' },
              { label: 'My Bookings', href: '/workspace/bookings' },
              { label: 'My Enquiries', href: '/workspace/enquiries' },
              { label: 'My Visits', href: '/workspace/visits' },
            ],
          },
          {
            type: 'group',
            label: 'Stay & Leases',
            items: [
              { label: 'My Stay & Bed', href: '/workspace/allocations' },
              { label: 'Rental Agreement', href: '/workspace/agreements' },
              { label: 'Resident Documents', href: '/workspace/documents' },
              { label: 'Rent & Invoices', href: '/workspace/finance' },
            ],
          },
          {
            type: 'group',
            label: 'Hostel Life & Services',
            items: [
              { label: 'Complaints & Requests', href: '/workspace/operations' },
              { label: 'Notice Board', href: '/workspace/notices' },
              { label: 'Visitor Passes', href: '/workspace/visitors' },
              { label: 'My Attendance', href: '/workspace/attendance' },
              { label: 'Move-Out Request', href: '/workspace/move-out' },
            ],
          },
          { type: 'link', label: 'Help & Support', href: '/workspace/support' },
        ];
    }
  };

  // If active role is SUPER_ADMIN, route dynamically into the dedicated AdminShell console
  if (mounted && activeRoleKey === ROLE_KEYS.SUPER_ADMIN) {
    return <AdminShell>{children}</AdminShell>;
  }

  const navEntries = mounted ? getNavEntries(activeRoleKey) : [];

  return (
    <div className="min-h-screen bg-[#F5F9FD] flex flex-col text-[#20344D]">
      {/* Role Selection Modal for multi-role users on first load */}
      <RoleSelectorModal />

      {/* Top Application Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#D8E3EF] shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand + Role Badge */}
          <div className="flex items-center gap-3 sm:gap-4">
            <Logo size="sm" showBadge={false} />
            <div className="hidden sm:block h-5 w-px bg-[#D8E3EF]" />
            <RoleBadge roleKey={mounted ? activeRoleKey : null} size="sm" />
          </div>

          {/* Right: Notification Bell + Workspace Switcher + Profile + UserButton */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Bell */}
            <Link
              href="/workspace/notifications"
              className={`relative p-2 rounded-lg transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
                pathname === '/workspace/notifications'
                  ? 'bg-[#1769AA] text-white'
                  : 'text-[#20344D] hover:text-[#1769AA] hover:bg-[#EAF3FB]'
              }`}
              title="Notifications"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute 1 top-1 right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#1769AA] text-[9px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <WorkspaceSwitcher />

            <Link
              href="/workspace/profile"
              className={`text-xs font-semibold px-3 py-2 rounded-lg transition-colors min-h-[44px] flex items-center ${
                pathname === '/workspace/profile'
                  ? 'bg-[#1769AA] text-white'
                  : 'bg-[#EAF3FB] text-[#0B1F3A] hover:bg-[#D8E3EF]'
              }`}
            >
              Profile
            </Link>

            <Link
              href="/"
              className="hidden md:inline-flex items-center text-xs font-medium text-[#5A7184] hover:text-[#1769AA] px-2.5 py-2 transition-colors min-h-[44px]"
            >
              Public Site ↗
            </Link>

            <div className="h-5 w-px bg-[#D8E3EF] hidden sm:block" />

            <div className="flex items-center gap-2">
              <UserButton />
              <SignOutButton>
                <button
                  className="hidden sm:inline-flex items-center text-xs font-semibold text-[#5A7184] hover:text-[#0B1F3A] border border-[#D8E3EF] px-3 py-1.5 rounded-lg hover:bg-[#F5F9FD] transition min-h-[36px]"
                  title="Sign out of current session"
                >
                  Sign Out
                </button>
              </SignOutButton>
            </div>
          </div>
        </div>

        {/* Sub-navigation Bar for Active Role Context with Grouped Domain Dropdowns */}
        <nav ref={navRef} className="bg-[#FFFFFF] border-t border-[#D8E3EF] relative z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1.5 sm:gap-2 h-12 overflow-x-auto sm:overflow-visible scrollbar-none">
            {navEntries.map((entry) => {
              if (entry.type === 'link') {
                const isActive =
                  entry.href === pathname ||
                  (entry.href === '/workspace' && pathname === '/workspace');
                return (
                  <Link
                    key={entry.label}
                    href={entry.href}
                    onClick={() => setOpenDropdown(null)}
                    className={`text-xs whitespace-nowrap px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                      isActive
                        ? 'bg-[#1769AA] text-white font-semibold shadow-xs'
                        : 'text-[#20344D] hover:text-[#0B1F3A] hover:bg-[#EAF3FB]'
                    }`}
                  >
                    {entry.label}
                  </Link>
                );
              }

              // Group dropdown entry
              const isGroupActive = entry.items.some(
                (item) => item.href === pathname
              );
              const isOpen = openDropdown === entry.label;

              return (
                <div className="relative" key={entry.label}>
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(isOpen ? null : entry.label)}
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    className={`text-xs whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                      isGroupActive
                        ? 'bg-[#1769AA] text-white font-semibold shadow-xs'
                        : isOpen
                        ? 'bg-[#EAF3FB] text-[#0B1F3A] font-semibold'
                        : 'text-[#20344D] hover:text-[#0B1F3A] hover:bg-[#EAF3FB]'
                    }`}
                  >
                    <span>{entry.label}</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-current' : 'text-current opacity-70'
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {isOpen && (
                    <div
                      className="absolute left-0 mt-1.5 w-60 bg-white rounded-xl shadow-xl border border-[#D8E3EF] py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
                      role="menu"
                    >
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5A7184] border-b border-[#F0F4F8] mb-1">
                        {entry.label}
                      </div>
                      {entry.items.map((subItem) => {
                        const isSubActive = subItem.href === pathname;
                        return (
                          <Link
                            key={subItem.label}
                            href={subItem.href}
                            onClick={() => setOpenDropdown(null)}
                            className={`flex items-center justify-between px-3.5 py-2 text-xs transition-colors ${
                              isSubActive
                                ? 'bg-[#EAF3FB] text-[#1769AA] font-semibold'
                                : 'text-[#20344D] hover:bg-[#F5F9FD] hover:text-[#0B1F3A]'
                            }`}
                            role="menuitem"
                          >
                            <span>{subItem.label}</span>
                            {isSubActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#1769AA]" />
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Global Error Banner */}
      {error && (
        <div className="bg-red-50 border-b border-red-200 text-red-800 px-4 py-2.5 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 max-w-5xl mx-auto w-full">
            <svg className="w-4 h-4 shrink-0 text-red-600" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <span>{error}</span>
          </div>
          <button
            onClick={clearError}
            className="text-red-700 hover:text-red-900 font-bold px-2 py-0.5 text-sm"
          >
            ×
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-3 border-[#1769AA]/20 border-t-[#1769AA] rounded-full animate-spin" />
              <span className="text-xs font-semibold text-[#0B1F3A] tracking-wide">
                Syncing workspace identity...
              </span>
            </div>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
};
