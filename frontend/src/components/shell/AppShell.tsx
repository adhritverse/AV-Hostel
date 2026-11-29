'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../hooks/useWorkspace';
import { notificationApi } from '../../lib/notification-api';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { AdminMobileNavigation } from './AdminMobileNavigation';
import { RoleSelectorModal } from './RoleSelectorModal';

interface AppShellProps {
  children: React.ReactNode;
}

const SIDEBAR_COLLAPSED_KEY = 'av_sidebar_collapsed';

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { getToken, isSignedIn } = useAuth();
  const { activeRoleKey, isLoading, error, clearError } = useWorkspace();

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // Restore collapsed state from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (stored !== null) {
        setCollapsed(stored === 'true');
      }
    } catch {
      // Local storage unbacked in test / SSR
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  // Global keyboard shortcut for collapsing sidebar: ⌘+B (Mac) or Ctrl+B (Windows/Linux)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCollapse();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Poll / fetch unread notifications count using existing notification API
  useEffect(() => {
    let isMounted = true;
    async function fetchUnread() {
      if (!isSignedIn) return;
      try {
        const token = await getToken();
        if (!token) return;
        const res = await notificationApi.getUnreadCount(token, activeRoleKey || undefined);
        if (isMounted && res && typeof res.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // Silently catch background polling errors
      }
    }
    fetchUnread();
    return () => {
      isMounted = false;
    };
  }, [getToken, isSignedIn, activeRoleKey]);

  return (
    <div className="h-screen h-[100dvh] flex overflow-hidden bg-[#F8FAFC] text-[#172B4D] antialiased">
      {/* Role Selection Modal for multi-role accounts */}
      <RoleSelectorModal />

      {/* Desktop & Tablet Sidebar (Role-Aware) */}
      <AdminSidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        className="hidden lg:flex"
      />

      {/* Mobile Drawer (Role-Aware) */}
      <AdminMobileNavigation
        isOpen={isMobileNavOpen}
        onClose={() => setIsMobileNavOpen(false)}
      />

      {/* Main Layout Area - Independently Scrollable Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen h-[100dvh] overflow-x-hidden overflow-y-auto">
        {/* Header */}
        <AdminHeader
          unreadNotificationsCount={unreadCount}
          onOpenMobileNav={() => setIsMobileNavOpen(true)}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />

        {/* Global Error Banner */}
        {error && (
          <div className="shrink-0 bg-[#FEF2F2] border-b border-[#FEE2E2] text-[#DC2626] px-4 py-2.5 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
              <svg className="w-4 h-4 shrink-0 text-[#DC2626]" fill="currentColor" viewBox="0 0 20 20">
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
              aria-label="Dismiss error"
              className="text-[#DC2626] hover:text-[#991B1B] font-bold px-2 py-0.5 text-sm"
            >
              ×
            </button>
          </div>
        )}

        {/* Content Body: pure white canvas with subtle border */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {isLoading ? (
            <div className="flex items-center justify-center min-h-[400px]">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-3 border-[#2563EB]/20 border-t-[#2563EB] rounded-full animate-spin" />
                <span className="text-xs font-semibold text-[#102A43] tracking-wide">
                  Syncing workspace environment...
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.03)] p-4 sm:p-6 lg:p-8">
              {children}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
