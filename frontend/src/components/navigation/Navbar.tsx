'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, UserButton } from '@clerk/nextjs';
import { Logo } from '../../design-system/Logo';
import { Button } from '../../design-system/Button';

export const Navbar: React.FC = () => {
  const { isLoaded, isSignedIn } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const navLinks = [
    { label: 'Marketplace', href: '/marketplace' },
    { label: 'Featured Spaces', href: '/#properties' },
    { label: 'Services', href: '/#services' },
    { label: 'About', href: '/about' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-xs border-b border-[#D8E3EF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 sm:h-20 flex items-center justify-between gap-4">
        {/* Brand / Logo */}
        <div className="flex items-center shrink-0">
          <Logo size="md" showBadge={false} />
        </div>

        {/* Editorial Navigation (Desktop >= 768px) */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2">
          {navLinks.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150 min-h-[44px] flex items-center ${
                  isActive
                    ? 'text-[#1769AA] bg-[#EAF3FB] font-semibold'
                    : 'text-[#0B1F3A] hover:text-[#1769AA] hover:bg-[#F5F9FD]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Action / Auth CTA */}
        <div className="hidden sm:flex items-center gap-3">
          {!isLoaded ? (
            <div className="w-24 h-10 bg-[#F5F9FD] animate-pulse rounded-lg border border-[#D8E3EF]" />
          ) : !isSignedIn ? (
            <>
              <Link
                href="/sign-in"
                className="text-sm font-semibold text-[#0B1F3A] hover:text-[#1769AA] px-4 py-2.5 rounded-lg hover:bg-[#F5F9FB] transition-colors min-h-[44px] flex items-center"
              >
                Sign In
              </Link>
              <Button href="/marketplace" variant="primary" size="sm">
                Explore Spaces
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                href="/workspace"
                className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-[#EAF3FB] text-[#1769AA] hover:bg-[#D8E3EF] transition-colors border border-[#D8E3EF] min-h-[44px] flex items-center"
              >
                Workspace
              </Link>
              <UserButton />
            </div>
          )}
        </div>

        {/* Mobile Hamburger Toggle (< 768px) */}
        <div className="flex items-center gap-2 md:hidden">
          {isSignedIn && <UserButton />}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2.5 rounded-lg border border-[#D8E3EF] bg-[#F5F9FD] text-[#0B1F3A] hover:bg-[#EAF3FB] hover:text-[#1769AA] transition-colors focus-visible:outline-2 focus-visible:outline-[#1769AA] min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Toggle Navigation"
            aria-expanded={mobileMenuOpen}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              {mobileMenuOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#D8E3EF] bg-white px-4 pt-3 pb-6 space-y-2 shadow-md">
          {navLinks.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-4 py-3 rounded-lg text-sm font-medium text-[#0B1F3A] hover:bg-[#F5F9FD] hover:text-[#1769AA] transition-colors min-h-[44px]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-[#D8E3EF] flex flex-col gap-2">
            {!isSignedIn ? (
              <>
                <Link
                  href="/sign-in"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-[#0B1F3A] bg-[#F5F9FD] border border-[#D8E3EF] min-h-[44px] flex items-center justify-center"
                >
                  Sign In
                </Link>
                <Button
                  href="/marketplace"
                  variant="primary"
                  className="w-full justify-center"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Explore Spaces
                </Button>
              </>
            ) : (
              <Link
                href="/workspace"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-lg text-sm font-semibold text-white bg-[#1769AA] min-h-[44px] flex items-center justify-center"
              >
                Go to Workspace
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
