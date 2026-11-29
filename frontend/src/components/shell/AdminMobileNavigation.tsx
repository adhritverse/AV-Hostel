'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWorkspace } from '../../hooks/useWorkspace';
import {
  RoleNavItem,
  getNavigationForRole,
  isRouteActive,
  isGroupActive,
} from './AdminNavigation';

interface AdminMobileNavigationProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdminMobileNavigation: React.FC<AdminMobileNavigationProps> = ({
  isOpen,
  onClose,
}) => {
  const pathname = usePathname();
  const { activeWorkspace, activeRoleKey } = useWorkspace();
  const navigationItems = getNavigationForRole(activeRoleKey);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Auto-expand group if active
  useEffect(() => {
    navigationItems.forEach((item) => {
      if (item.children && isGroupActive(item, pathname)) {
        setExpandedGroups((prev) => ({ ...prev, [item.id]: true }));
      }
    });
  }, [pathname, navigationItems]);

  // Close mobile drawer on navigation change
  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile Navigation">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[#0B1528] text-slate-300 shadow-2xl flex flex-col z-50 animate-in slide-in-from-left duration-200">
        {/* Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-[#1B2A4A] bg-[#08101E]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1769AA] text-white flex items-center justify-center font-bold text-sm tracking-tight shrink-0 shadow-sm">
              AV
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                AV-Hostel
              </span>
              <span className="text-[10px] font-mono tracking-widest text-[#87BCE6] uppercase">
                {activeWorkspace?.roleName || 'Workspace'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2A4A] transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Links list */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navigationItems.map((item) => {
            const hasChildren = Boolean(item.children && item.children.length > 0);
            const active = isRouteActive(item.href, pathname);
            const groupActive = hasChildren && isGroupActive(item, pathname);
            const isExpanded = expandedGroups[item.id] ?? false;

            if (hasChildren) {
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(item.id)}
                    aria-expanded={isExpanded}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                      groupActive
                        ? 'bg-[#15233E] text-white font-semibold'
                        : 'text-slate-300 hover:bg-[#132038] hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    <svg
                      className={`w-4 h-4 text-slate-400 transition-transform ${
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
                    <div className="pl-4 pr-1 py-1 space-y-1">
                      {item.children!.map((child) => {
                        const childActive = isRouteActive(child.href, pathname);
                        return (
                          <Link
                            key={child.id}
                            href={child.href}
                            onClick={onClose}
                            className={`flex items-center justify-between px-3 py-2 text-xs rounded-md transition-colors ${
                              childActive
                                ? 'bg-[#1769AA] text-white font-semibold'
                                : 'text-slate-400 hover:bg-[#15233E] hover:text-slate-200'
                            }`}
                          >
                            <span>{child.label}</span>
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

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-[#1769AA] text-white font-semibold'
                    : 'text-slate-300 hover:bg-[#132038] hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {active && <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
              </Link>
            );
          })}
        </nav>

        {/* Footer info */}
        <div className="p-3 border-t border-[#1B2A4A] bg-[#08101E] text-[10px] text-slate-400">
          <div className="flex items-center justify-between">
            <span className="font-mono">Scope: {activeWorkspace?.scopeType || 'own_record'}</span>
            <span className="text-[#87BCE6]">{activeWorkspace?.roleName || 'Workspace'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
