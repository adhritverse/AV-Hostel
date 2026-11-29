'use client';

import React from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/shell/AppShell';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { SuperAdminDashboardSection } from '../../components/dashboard/SuperAdminDashboardSection';
import { PlatformManagerDashboardSection } from '../../components/dashboard/PlatformManagerDashboardSection';
import { OwnerDashboardSection } from '../../components/dashboard/OwnerDashboardSection';
import { WardenDashboardSection } from '../../components/dashboard/WardenDashboardSection';
import { StudentDashboardSection } from '../../components/dashboard/StudentDashboardSection';

export default function WorkspacePage() {
  const { user, activeWorkspace, availableRoles, switchWorkspace, isSwitching } =
    useWorkspace();
  const { isOwner, isStudent, isWarden, isPlatformManager, isSuperAdmin } = usePermissions();

  const activeRoleKey = activeWorkspace?.roleKey;

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Workspace Identity Ribbon */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active Workspace
              </span>
              <span className="text-xs text-slate-500 font-mono bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                Scope: {activeWorkspace?.scopeType || 'own_record'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Welcome, {user?.displayName || 'Resident'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Operating in <strong className="text-[#1769AA] font-semibold">{activeWorkspace?.roleName}</strong> workspace context.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/workspace/profile"
              className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-2xs"
            >
              Edit Profile
            </Link>
            <a
              href="#quick-actions"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1769AA] text-white hover:bg-[#13568c] transition-colors shadow-2xs"
            >
              <span>Quick Actions</span>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </a>
          </div>
        </div>

        {/* Workspace Authority & Multi-Role Context */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Workspace Authority & Profile Context
              </h2>
              <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md font-semibold border border-emerald-200">
                Status: {user?.status === 'active' ? 'Active' : user?.status || 'Active'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80">
                <span className="block text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  Active Role
                </span>
                <span className="font-bold text-[#1769AA] text-sm mt-1 block">
                  {activeWorkspace?.roleName || 'Unassigned'}
                </span>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80">
                <span className="block text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  Authority Scope
                </span>
                <code className="font-mono text-xs text-slate-800 font-semibold mt-1 block">
                  {activeWorkspace?.scopeType || 'own_record'}
                </code>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80">
                <span className="block text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  Primary Email
                </span>
                <span className="font-medium text-slate-800 truncate block mt-1">
                  {user?.email}
                </span>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80">
                <span className="block text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  Phone Contact
                </span>
                <span className="font-medium text-slate-800 block mt-1">
                  {user?.phone || 'Not provided'}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-blue-50/40 rounded-xl border border-blue-100 text-xs text-slate-600 flex items-center justify-between">
              <span>
                Backend synchronization confirmed via Clerk authentication token.
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                ID: {user?.id.substring(0, 8)}...
              </span>
            </div>
          </div>

          {/* Assigned Workspaces / Switcher Card */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">Assigned Role Workspaces</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {availableRoles.length > 1
                  ? 'Switch between your assigned functional roles.'
                  : 'Your account is currently assigned 1 role.'}
              </p>
            </div>

            <div className="space-y-2">
              {availableRoles.map((role) => {
                const isActive = role.roleKey === activeRoleKey;
                return (
                  <div
                    key={role.assignmentId}
                    className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-blue-50/40 border-[#1769AA] shadow-2xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {role.roleName}
                        </span>
                        {isActive && (
                          <span className="text-[10px] bg-[#1769AA] text-white px-2 py-0.5 rounded-md font-semibold">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500">
                        {role.scopeType}
                      </span>
                    </div>

                    {!isActive && availableRoles.length > 1 && (
                      <button
                        onClick={() => switchWorkspace(role.roleKey)}
                        disabled={isSwitching}
                        className="text-xs font-semibold px-3 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
                      >
                        {isSwitching ? '...' : 'Switch'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Super Admin Dashboard View */}
        {isSuperAdmin && <SuperAdminDashboardSection />}

        {/* Platform Manager Dashboard View */}
        {isPlatformManager && <PlatformManagerDashboardSection />}

        {/* Owner Dashboard View */}
        {isOwner && <OwnerDashboardSection />}

        {/* Property Manager / Warden Dashboard View */}
        {isWarden && <WardenDashboardSection />}

        {/* Student / Tenant Dashboard View */}
        {isStudent && <StudentDashboardSection />}

        {/* Role-Specific Functional Panels */}
        <div id="quick-actions" className="space-y-4 pt-4 border-t border-slate-200/80">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Workspace Actions & Capabilities
          </h2>

          {isStudent && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">
                    Discovery
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Browse Hostels</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Filter properties by city, gender policy, and room sharing with transparent pricing.
                  </p>
                </div>
                <div className="pt-3 flex gap-2">
                  <Link
                    href="/marketplace"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1769AA] text-white hover:bg-[#13568c] transition-colors"
                  >
                    <span>Explore</span>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </Link>
                  <Link
                    href="/workspace/saved"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Saved
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">
                    Pipeline
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Enquiries & Visits</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Track responses to questions and manage scheduled physical or virtual property visits.
                  </p>
                </div>
                <div className="pt-3 flex gap-2">
                  <Link
                    href="/workspace/enquiries"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Enquiries
                  </Link>
                  <Link
                    href="/workspace/visits"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Visits
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">
                    Reservations
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Bookings & Bed Allocation</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Track accepted booking reservations and active room and bed assignments.
                  </p>
                </div>
                <div className="pt-3 flex gap-2">
                  <Link
                    href="/workspace/bookings"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Bookings
                  </Link>
                  <Link
                    href="/workspace/allocations"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    My Bed
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">
                    Finance & Leases
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Invoices & Agreements</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Review and settle monthly invoices, claim payments, and sign lease agreements.
                  </p>
                </div>
                <div className="pt-3 flex gap-2">
                  <Link
                    href="/workspace/finance"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Finances
                  </Link>
                  <Link
                    href="/workspace/agreements"
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Agreement
                  </Link>
                </div>
              </div>
            </div>
          )}

          {isWarden && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Roll Call</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Attendance Verification</h3>
                  <p className="text-xs text-slate-500 mt-1">Record daily night roll-call status for resident students.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/attendance" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1769AA] text-white hover:bg-[#13568c] transition-colors inline-block">
                    Roll Call
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Security</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Visitor Entry Passes</h3>
                  <p className="text-xs text-slate-500 mt-1">Authorize, check-in, and check-out guest visitors.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/visitors" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    Visitor Logs
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Maintenance</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Complaints & Requests</h3>
                  <p className="text-xs text-slate-500 mt-1">Triage and resolve resident maintenance issues.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/operations" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    Complaints
                  </Link>
                </div>
              </div>
            </div>
          )}

          {isOwner && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Inventory</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Properties & Beds</h3>
                  <p className="text-xs text-slate-500 mt-1">Configure buildings, floors, rooms, and bed allocations.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/properties" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1769AA] text-white hover:bg-[#13568c] transition-colors inline-block">
                    Properties
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Tenancy</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Tenants & KYC</h3>
                  <p className="text-xs text-slate-500 mt-1">Audit resident KYC dossiers and bed allocations.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/tenants" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    Tenants
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Finances</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Invoices & Collections</h3>
                  <p className="text-xs text-slate-500 mt-1">Generate invoices and verify student payments.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/finance" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    Finances
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Compliance</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Entity & Onboarding</h3>
                  <p className="text-xs text-slate-500 mt-1">Commercial KYC profile and business documents.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/owner/profile" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    KYC Profile
                  </Link>
                </div>
              </div>
            </div>
          )}

          {isPlatformManager && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Municipal Audits</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Property Queue</h3>
                  <p className="text-xs text-slate-500 mt-1">Audit hostel verification applications within assigned city.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/verifications" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1769AA] text-white hover:bg-[#13568c] transition-colors inline-block">
                    Audit Queue
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">KYC Compliance</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Owner Approvals</h3>
                  <p className="text-xs text-slate-500 mt-1">Inspect owner commercial registrations in municipal jurisdiction.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/owner-kyc" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    Review Owners
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#1769AA] uppercase tracking-wider">Marketplace</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">City Telemetry</h3>
                  <p className="text-xs text-slate-500 mt-1">Inspect booking velocity and occupancy rates across the city.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/metrics" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors inline-block">
                    City Metrics
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
