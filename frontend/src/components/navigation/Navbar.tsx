'use client';

import React, { useState, useEffect, useCallback, useId } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, UserButton } from '@clerk/nextjs';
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
  const { activeRoleKey, isLoading: isWorkspaceLoading } = useWorkspace();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const mobileMenuId = useId();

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
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#D8E3EF]/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
        {/* LEFT: Brand Identity */}
        <div className="flex items-center shrink-0">
          <Logo size="md" showBadge={false} hideTaglineOnMobile={true} />
        </div>

        {/* CENTER: Public Navigation (Desktop >= 1024px & Tablet >= 768px) */}
        <nav
          className="hidden md:flex items-center gap-1 lg:gap-1.5"
          aria-label="Primary Navigation"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isRouteActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative px-3.5 py-2 rounded-lg text-sm font-medium transition-all duration-150 min-h-[44px] inline-flex items-center justify-center ${
                  active
                    ? 'text-[#1769AA] font-semibold bg-[#EAF3FB]/80'
                    : 'text-[#20344D] hover:text-[#0B1F3A] hover:bg-[#F5F9FD]'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA] focus-visible:ring-offset-1`}
              >
                <span>{item.label}</span>
                {active && (
                  <span
                    className="absolute bottom-1.5 left-3.5 right-3.5 h-[2px] bg-[#1769AA] rounded-full"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* RIGHT: Authentication & Actions (Desktop & Tablet) */}
        <div className="hidden sm:flex items-center gap-2.5 lg:gap-3">
          {!isLoaded ? (
            <div
              className="w-28 h-9 bg-[#F5F9FD] animate-pulse rounded-lg border border-[#D8E3EF]"
              aria-label="Loading authentication..."
            />
          ) : !isSignedIn ? (
            <>
              <Link
                href="/sign-in"
                className="text-sm font-medium text-[#20344D] hover:text-[#0B1F3A] px-3.5 py-2 rounded-lg hover:bg-[#F5F9FD] transition-colors min-h-[44px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA]"
              >
                Sign In
              </Link>
              <Link
                href="/marketplace"
                className="text-sm font-medium text-white bg-[#1769AA] hover:bg-[#13568C] active:bg-[#0E426D] px-4 py-2 rounded-lg transition-colors min-h-[44px] inline-flex items-center justify-center shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA] focus-visible:ring-offset-1"
              >
                Explore Hostels
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                href={workspaceHref}
                className={`text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors border min-h-[44px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA] ${
                  isSuperAdmin
                    ? 'bg-[#0B1F3A] text-white hover:bg-[#1769AA] border-[#0B1F3A]'
                    : 'bg-[#EAF3FB] text-[#1769AA] hover:bg-[#D8E3EF] border-[#D8E3EF]'
                }`}
              >
                {isWorkspaceLoading ? 'Loading...' : workspaceLabel}
              </Link>
              <div className="flex items-center pl-1">
                <UserButton
                  appearance={{
                    elements: {
                      userButtonAvatarBox: 'w-8 h-8 rounded-full border border-[#D8E3EF]',
                    },
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Mobile View Controls (< 768px) */}
        <div className="flex items-center gap-2 sm:hidden">
          {isLoaded && isSignedIn && (
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: 'w-8 h-8 rounded-full border border-[#D8E3EF]',
                },
              }}
            />
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuId}
            className="p-2.5 rounded-lg border border-[#D8E3EF] bg-white text-[#0B1F3A] hover:bg-[#F5F9FD] hover:text-[#1769AA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769AA] min-h-[44px] min-w-[44px] flex items-center justify-center"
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
          className="md:hidden border-t border-[#D8E3EF] bg-white px-4 py-4 space-y-1 shadow-[0_8px_30px_rgb(0,0,0,0.04)] animate-in fade-in-50 slide-in-from-top-1 duration-150"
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
                className={`flex items-center px-4 py-3 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                  active
                    ? 'text-[#1769AA] bg-[#EAF3FB] font-semibold'
                    : 'text-[#20344D] hover:text-[#0B1F3A] hover:bg-[#F5F9FD]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div className="pt-3 mt-2 border-t border-[#D8E3EF] flex flex-col gap-2">
            {!isLoaded ? (
              <div className="w-full h-11 bg-[#F5F9FD] animate-pulse rounded-lg border border-[#D8E3EF]" />
            ) : !isSignedIn ? (
              <>
                <Link
                  href="/sign-in"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-[#0B1F3A] bg-[#F5F9FD] hover:bg-[#EAF3FB] border border-[#D8E3EF] transition-colors min-h-[44px] flex items-center justify-center"
                >
                  Sign In
                </Link>
                <Link
                  href="/marketplace"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-white bg-[#1769AA] hover:bg-[#13568C] active:bg-[#0E426D] transition-colors min-h-[44px] flex items-center justify-center shadow-xs"
                >
                  Explore Hostels
                </Link>
              </>
            ) : (
              <Link
                href={workspaceHref}
                onClick={() => setMobileMenuOpen(false)}
                className={`w-full text-center py-2.5 rounded-lg text-sm font-semibold min-h-[44px] flex items-center justify-center transition-colors ${
                  isSuperAdmin
                    ? 'text-white bg-[#0B1F3A] hover:bg-[#1769AA]'
                    : 'text-white bg-[#1769AA] hover:bg-[#13568C]'
                }`}
              >
                Go to {workspaceLabel}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
