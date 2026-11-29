'use client';

import React, { useState } from 'react';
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

  const [showAccountDetails, setShowAccountDetails] = useState(false);
  const activeRoleKey = activeWorkspace?.roleKey;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Compact Workspace Authority & Profile Context */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-4 transition-all">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Identity & Status */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#102A43] text-white flex items-center justify-center font-bold text-xs tracking-tight shrink-0 shadow-2xs">
                {user?.displayName ? user.displayName.slice(0, 2).toUpperCase() : 'AV'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base font-bold text-[#102A43] truncate">
                    {user?.displayName || 'Authorized User'}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    {user?.status === 'active' ? 'Active Account' : user?.status || 'Active'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0]">
                    Scope: {activeWorkspace?.scopeType || 'platform_all'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-[#64748B] flex-wrap">
                  <span className="font-medium text-[#2563EB]">{activeWorkspace?.roleName}</span>
                  <span>•</span>
                  <span className="truncate">{user?.email}</span>
                  {user?.phone && (
                    <>
                      <span>•</span>
                      <span>{user?.phone}</span>
                    </>
                  )}
                  <span>•</span>
                  <span className="text-[#16A34A] flex items-center gap-1 text-[11px]">
                    <svg className="w-3 h-3 text-[#16A34A]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Synced via Clerk
                  </span>
                </div>
              </div>
            </div>

            {/* Actions & Role Switcher */}
            <div className="flex items-center gap-2 self-start lg:self-center shrink-0">
              <button
                type="button"
                onClick={() => setShowAccountDetails(!showAccountDetails)}
                className="px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#102A43] hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg transition-colors flex items-center gap-1.5"
                aria-expanded={showAccountDetails}
              >
                <span>{showAccountDetails ? 'Hide Details' : 'Account Details'}</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${showAccountDetails ? 'rotate-180' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <Link
                href="/workspace/profile"
                className="px-2.5 py-1.5 text-xs font-medium text-[#102A43] hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg transition-colors"
              >
                Edit Profile
              </Link>
              <a
                href="#quick-actions"
                className="px-3 py-1.5 text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors shadow-2xs inline-flex items-center gap-1"
              >
                <span>Quick Actions</span>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </a>
            </div>
          </div>

          {/* Collapsible Account Details */}
          {showAccountDetails && (
            <div className="mt-3 pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs animate-in fade-in slide-in-from-top-1">
              <div className="p-2.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">Active Role</span>
                <span className="font-semibold text-[#102A43] mt-0.5 block">{activeWorkspace?.roleName || 'Unassigned'}</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">Authority Scope</span>
                <span className="font-mono text-[11px] text-[#102A43] mt-0.5 block">{activeWorkspace?.scopeType || 'platform_all'}</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">Clerk Sync Token</span>
                <span className="font-mono text-[11px] text-[#16A34A] mt-0.5 block">Active & Verified ({user?.id ? user.id.slice(0, 10) + '...' : 'Live'})</span>
              </div>
              <div className="p-2.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
                <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">Assigned Roles</span>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  {availableRoles.map((r) => (
                    <span
                      key={r.assignmentId}
                      className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                        r.roleKey === activeRoleKey
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {r.roleName}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Roll Call</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Attendance Verification</h3>
                  <p className="text-xs text-slate-500 mt-1">Record daily night roll-call status for resident students.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/attendance" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors inline-block">
                    Roll Call
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Security</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Maintenance</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Inventory</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Properties & Beds</h3>
                  <p className="text-xs text-slate-500 mt-1">Configure buildings, floors, rooms, and bed allocations.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/properties" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors inline-block">
                    Properties
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Tenancy</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Finances</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Compliance</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Municipal Audits</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">Property Queue</h3>
                  <p className="text-xs text-slate-500 mt-1">Audit hostel verification applications within assigned city.</p>
                </div>
                <div className="pt-3">
                  <Link href="/workspace/verifications" className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors inline-block">
                    Audit Queue
                  </Link>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">KYC Compliance</span>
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
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Marketplace</span>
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
