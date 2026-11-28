'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../components/shell/AppShell';
import { SuperAdminDashboardSection } from '../../components/dashboard/SuperAdminDashboardSection';
import { usePermissions } from '../../hooks/usePermissions';
import { useWorkspace } from '../../hooks/useWorkspace';
import { Card } from '../../design-system/Card';
import { Button } from '../../design-system/Button';
import { Badge } from '../../design-system/Badge';

export default function AdminPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { isSuperAdmin } = usePermissions();
  const { activeRoleKey, availableRoles, switchWorkspace } = useWorkspace();

  return (
    <AppShell>
      <div className="space-y-6">
        {!isLoaded ? (
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-slate-200 rounded w-1/3" />
            <div className="h-64 bg-slate-100 rounded-xl" />
          </div>
        ) : !isSignedIn ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 max-w-lg mx-auto">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-blue-50 text-[#1769AA] flex items-center justify-center mx-auto">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0B1F3A]">Super Admin Authentication Required</h2>
                <p className="text-sm text-[#5A7184] mt-1">
                  Please sign in with authorized Super Administrator credentials to access the administrative control panel.
                </p>
              </div>
              <div className="pt-2">
                <Button href="/sign-in?redirect_url=/admin" variant="primary" size="md">
                  Sign In to Admin
                </Button>
              </div>
            </div>
          </Card>
        ) : isSuperAdmin ? (
          <div className="space-y-8">
            {/* Quick Navigation Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Admin Navigation:
                </span>
                <Link
                  href="/workspace/users"
                  className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-[#0B1F3A] hover:bg-slate-200 transition-colors"
                >
                  User Management & Roles
                </Link>
                <Link
                  href="/workspace/platform-managers"
                  className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-[#0B1F3A] hover:bg-slate-200 transition-colors"
                >
                  Platform Managers
                </Link>
                <Link
                  href="/workspace/properties"
                  className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-[#0B1F3A] hover:bg-slate-200 transition-colors"
                >
                  Hostel Inventory
                </Link>
                <Link
                  href="/workspace/verifications"
                  className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-[#0B1F3A] hover:bg-slate-200 transition-colors"
                >
                  Verifications
                </Link>
              </div>
              <Button href="/workspace" variant="secondary" size="sm">
                View Full Workspace
              </Button>
            </div>

            {/* Super Admin Dashboard Telemetry & Controls */}
            <SuperAdminDashboardSection />
          </div>
        ) : (
          <Card variant="base" padding="lg" rounded="card" className="max-w-xl mx-auto py-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="space-y-2">
              <Badge variant="neutral">Access Restricted</Badge>
              <h2 className="text-xl font-bold text-[#0B1F3A]">Super Admin Privileges Required</h2>
              <p className="text-sm text-[#5A7184] mt-2">
                Your current active role is <strong className="text-[#0B1F3A]">{activeRoleKey || 'unassigned'}</strong>. Access to this global telemetry console is restricted to platform Super Administrators.
              </p>
            </div>

            {/* If user has super_admin role available, allow switching */}
            {availableRoles.some((r) => r.roleKey === 'super_admin') ? (
              <div className="pt-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => switchWorkspace('super_admin')}
                >
                  Switch to Super Admin Role
                </Button>
              </div>
            ) : (
              <div className="pt-2 flex justify-center gap-3">
                <Button href="/workspace" variant="primary" size="sm">
                  Go to Your Workspace
                </Button>
                <Button href="/marketplace" variant="secondary" size="sm">
                  Go to Marketplace
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
