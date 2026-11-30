'use client';

import React, { useState, useEffect, useCallback, useId } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, useUser, UserButton } from '@clerk/nextjs';
import { Logo } from '../../design-system/Logo';
import { useWorkspace } from '../../hooks/useWorkspace';
import { ROLE_KEYS } from '../../types/auth';

interface NavItem {
  label: string;
  href: string;
  isAnchor?: boolean;
}

const PUBLIC_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Marketplace', href: '/marketplace' },
  { label: 'Featured Spaces', href: '/#properties', isAnchor: true },
  { label: 'Services', href: '/#services', isAnchor: true },
  { label: 'About', href: '/about' },
];

export const Navbar: React.FC = () => {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { activeRoleKey, isLoading: isWorkspaceLoading } = useWorkspace();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const mobileMenuId = useId();

  // User display initial
  const userInitial = (
    user?.firstName?.[0] ||
    user?.username?.[0] ||
    user?.emailAddresses?.[0]?.emailAddress?.[0] ||
    'A'
  ).toUpperCase();

  // Route target for authenticated users based on role
  const isSuperAdmin = activeRoleKey === ROLE_KEYS.SUPER_ADMIN;
  const workspaceHref = isSuperAdmin ? '/admin' : '/workspace';
  const workspaceLabel = isSuperAdmin ? 'Admin Panel' : 'Workspace';

  // Automatically close mobile menu when pathname changes without an effect setState warning
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
  }

  // Handle escape key to close mobile menu
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };

    if (mobileMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  // Helper to accurately identify active routes (including nested marketplace routes like /marketplace/property-123)
  const isRouteActive = useCallback(
    (item: NavItem): boolean => {
      if (!pathname) return false;
      if (item.isAnchor) {
        return false; // Anchors are sections within the page rather than separate routes
      }
      if (item.href === '/marketplace') {
        return pathname === '/marketplace' || pathname.startsWith('/marketplace/');
      }
      return pathname === item.href;
    },
    [pathname]
  );

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-[#E2E8F0] transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-[88px] sm:h-[92px] flex items-center justify-between gap-4">
        {/* LEFT: Brand Identity */}
        <div className="flex items-center shrink-0">
          <Logo size="md" showBadge={false} hideTaglineOnMobile={false} />
        </div>

        {/* CENTER: Public Navigation in one horizontal row */}
        <nav
          className="hidden md:flex items-center gap-7 lg:gap-10"
          aria-label="Primary Navigation"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isRouteActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`text-[15px] lg:text-[16px] font-medium transition-colors ${
                  active
                    ? 'text-[#2563EB] font-semibold'
                    : 'text-[#1E293B] hover:text-[#2563EB]'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 rounded-md`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* RIGHT: User Actions & Admin Access */}
        <div className="hidden sm:flex items-center gap-4 lg:gap-5">
          {!isLoaded ? (
            <div
              className="w-32 h-11 bg-[#F8FAFC] animate-pulse rounded-xl border border-[#E2E8F0]"
              aria-label="Loading authentication..."
            />
          ) : !isSignedIn ? (
            <div className="flex items-center gap-3">
              <Link
                href="/sign-in"
                className="text-sm font-medium text-[#1E293B] hover:text-[#2563EB] px-4 py-2.5 rounded-lg hover:bg-[#F8FAFC] transition-colors min-h-[44px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                Sign In
              </Link>
              <Link
                href="/marketplace"
                className="h-[44px] px-5 rounded-xl text-sm font-semibold text-white bg-[#0A192F] hover:bg-[#1E293B] transition-all inline-flex items-center justify-center shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                Explore Hostels
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-3.5">
              {/* Admin Panel button matching reference: Navy #0A192F, rounded-xl, height 44px, external-link icon */}
              <Link
                href={workspaceHref}
                className="h-[44px] px-5 rounded-xl bg-[#0A192F] hover:bg-[#1E293B] text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                <span>{isWorkspaceLoading ? 'Loading...' : workspaceLabel}</span>
                <svg
                  className="w-4 h-4 stroke-[2] opacity-80"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </Link>

              {/* Circular user avatar: light blue background, navy text (#0A192F), 42-46px */}
              <div className="relative flex items-center justify-center">
                <UserButton
                  appearance={{
                    elements: {
                      rootBox: 'flex items-center justify-center',
                      userButtonAvatarBox: 'w-[44px] h-[44px] rounded-full border border-[#E2E8F0] shadow-2xs',
                      userButtonTrigger: 'rounded-full focus:shadow-none focus:outline-none',
                    },
                  }}
                  fallback={
                    <div className="w-[44px] h-[44px] rounded-full bg-[#E0F2FE] border border-[#BAE6FD] text-[#0A192F] font-bold text-base flex items-center justify-center select-none shadow-2xs">
                      {userInitial}
                    </div>
                  }
                />
              </div>
            </div>
          )}
        </div>

        {/* Mobile View Controls (< 768px) */}
        <div className="flex items-center gap-3 sm:hidden">
          {isLoaded && isSignedIn && (
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: 'w-9 h-9 rounded-full border border-[#E2E8F0]',
                },
              }}
              fallback={
                <div className="w-9 h-9 rounded-full bg-[#E0F2FE] text-[#0A192F] font-bold text-sm flex items-center justify-center select-none">
                  {userInitial}
                </div>
              }
            />
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuId}
            className="p-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#0A192F] hover:bg-[#F8FAFC] hover:text-[#2563EB] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <svg
              className="w-5 h-5 transition-transform duration-150"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              {mobileMenuOpen ? (
                <path d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Dropdown (< 768px) */}
      {mobileMenuOpen && (
        <div
          id={mobileMenuId}
          className="md:hidden border-t border-[#E2E8F0] bg-white px-5 py-5 space-y-1 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-in fade-in-50 slide-in-from-top-1 duration-150"
          role="region"
          aria-label="Mobile Navigation Menu"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isRouteActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center px-4 py-3 rounded-lg text-[15px] font-medium transition-colors min-h-[44px] ${
                  active
                    ? 'text-[#2563EB] bg-[#EFF6FF] font-semibold'
                    : 'text-[#1E293B] hover:text-[#2563EB] hover:bg-[#F8FAFC]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div className="pt-4 mt-3 border-t border-[#E2E8F0] flex flex-col gap-2.5">
            {!isLoaded ? (
              <div className="w-full h-11 bg-[#F8FAFC] animate-pulse rounded-lg border border-[#E2E8F0]" />
            ) : !isSignedIn ? (
              <>
                <Link
                  href="/sign-in"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-[#0A192F] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] transition-colors min-h-[44px] flex items-center justify-center"
                >
                  Sign In
                </Link>
                <Link
                  href="/marketplace"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-white bg-[#0A192F] hover:bg-[#1E293B] transition-colors min-h-[44px] flex items-center justify-center shadow-xs"
                >
                  Explore Hostels
                </Link>
              </>
            ) : (
              <Link
                href={workspaceHref}
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-3 rounded-xl text-sm font-semibold text-white bg-[#0A192F] hover:bg-[#1E293B] min-h-[44px] flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <span>{workspaceLabel}</span>
                <svg
                  className="w-4 h-4 stroke-[2] opacity-80"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
