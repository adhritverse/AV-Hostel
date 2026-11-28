'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AdminNavItem,
  ADMIN_NAVIGATION,
  isRouteActive,
  isGroupActive,
} from './AdminNavigation';

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  className?: string;
}

// Geometric SVG icons (stroke-width="1.75")
function NavIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'overview':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'users':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      );
    case 'platform-managers':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      );
    case 'owner-kyc':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      );
    case 'properties':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      );
    case 'bookings':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'support':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case 'monetization':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'metrics':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
    case 'audit':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'settings':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      );
    case 'profile':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      );
    default:
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  className = '',
}) => {
  const pathname = usePathname();
  // Expanded group states: keyed by item id
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Auto-expand parent group if active route is inside it
  useEffect(() => {
    ADMIN_NAVIGATION.forEach((item) => {
      if (item.children && isGroupActive(item, pathname)) {
        setExpandedGroups((prev) => ({ ...prev, [item.id]: true }));
      }
    });
  }, [pathname]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside
      aria-label="Super Admin Sidebar Navigation"
      className={`relative flex flex-col bg-[#0B1528] text-slate-300 transition-all duration-300 ease-in-out border-r border-[#1B2A4A] shrink-0 select-none ${
        collapsed ? 'w-[72px]' : 'w-64'
      } ${className}`}
    >
      {/* Top Header / Branding */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-[#1B2A4A] bg-[#08101E]">
        {!collapsed ? (
          <Link
            href="/admin"
            className="flex items-center gap-2.5 overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80C3] rounded-md"
          >
            <div className="w-8 h-8 rounded-lg bg-[#1769AA] text-white flex items-center justify-center font-bold text-sm tracking-tight shrink-0 shadow-sm">
              AV
            </div>
            <div className="flex flex-col truncate">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                Super Admin
              </span>
              <span className="text-[10px] font-mono tracking-widest text-[#87BCE6] uppercase truncate">
                Command Center
              </span>
            </div>
          </Link>
        ) : (
          <Link
            href="/admin"
            className="w-full flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80C3] rounded-md"
            title="Super Admin Command Center"
          >
            <div className="w-9 h-9 rounded-lg bg-[#1769AA] text-white flex items-center justify-center font-bold text-sm tracking-tight shadow-sm">
              AV
            </div>
          </Link>
        )}

        {/* Desktop Collapse Toggle Button */}
        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2A4A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80C3]"
            title="Collapse sidebar (⌘+B or Ctrl+B)"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2 py-4 space-y-1 focus:outline-none" aria-label="Admin Navigation">
        {ADMIN_NAVIGATION.map((item) => {
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const active = isRouteActive(item.href, pathname);
          const groupActive = hasChildren && isGroupActive(item, pathname);
          const isExpanded = expandedGroups[item.id] ?? false;

          if (hasChildren && !collapsed) {
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  aria-expanded={isExpanded}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
                    groupActive
                      ? 'bg-[#15233E] text-white font-semibold'
                      : 'text-slate-300 hover:bg-[#132038] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <NavIcon
                      name={item.iconName}
                      className={`w-4 h-4 shrink-0 ${
                        groupActive ? 'text-[#87BCE6]' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <svg
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                      isExpanded ? 'rotate-180 text-white' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isExpanded && (
                  <div className="pl-8 pr-1 py-1 space-y-1">
                    {item.children!.map((child) => {
                      const childActive = isRouteActive(child.href, pathname);
                      return (
                        <Link
                          key={child.id}
                          href={child.href}
                          className={`flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md transition-colors ${
                            childActive
                              ? 'bg-[#1769AA] text-white font-semibold'
                              : 'text-slate-400 hover:bg-[#15233E] hover:text-slate-200'
                          }`}
                        >
                          <span className="truncate">{child.label}</span>
                          {childActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          // Single Link or Collapsed item
          const isItemActive = hasChildren ? groupActive : active;

          return (
            <Link
              key={item.id}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-all ${
                collapsed ? 'justify-center' : 'justify-between'
              } ${
                isItemActive
                  ? 'bg-[#1769AA] text-white font-semibold shadow-xs'
                  : 'text-slate-300 hover:bg-[#132038] hover:text-white'
              }`}
            >
              <div className={`flex items-center gap-2.5 ${collapsed ? '' : 'truncate'}`}>
                <NavIcon
                  name={item.iconName}
                  className={`w-4 h-4 shrink-0 ${
                    isItemActive ? 'text-white' : 'text-slate-400'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </div>
              {!collapsed && item.badge && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-[#1B2A4A] text-[#87BCE6]">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer / Shortcut info & expand button if collapsed */}
      <div className="p-3 border-t border-[#1B2A4A] bg-[#08101E]">
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="w-full flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2A4A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80C3]"
            title="Expand sidebar"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="font-mono">Scope: platform_all</span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#1B2A4A] text-slate-300 font-mono text-[9px]">
              ⌘B
            </kbd>
          </div>
        )}
      </div>
    </aside>
  );
};
