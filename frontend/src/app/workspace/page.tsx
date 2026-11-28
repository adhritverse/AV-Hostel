'use client';

import React from 'react';
import { AppShell } from '../../components/shell/AppShell';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { Card } from '../../design-system/Card';
import { Badge } from '../../design-system/Badge';
import { Button } from '../../design-system/Button';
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
        {/* Welcome Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Active Workspace
              </Badge>
              <span className="text-xs text-[#5A7184] font-mono">
                Scope: {activeWorkspace?.scopeType || 'unassigned'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] tracking-tight">
              Welcome, {user?.displayName || 'Resident'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#20344D]">
              Operating in <strong className="text-[#1769AA]">{activeWorkspace?.roleName}</strong> workspace context.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button href="/workspace/profile" variant="secondary" size="sm">
              Edit Profile
            </Button>
            <Button href="#quick-actions" variant="primary" size="sm" arrowIcon>
              Quick Actions
            </Button>
          </div>
        </div>

        {/* Current Active Context Card */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card
            variant="base"
            padding="lg"
            rounded="card"
            className="lg:col-span-2 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1F3A]">
                Workspace Authority & Profile Context
              </h2>
              <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-semibold border border-emerald-200">
                Status: {user?.status === 'active' ? 'Active' : user?.status}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-3.5 bg-[#F5F9FD] rounded-2xl border border-[#D8E3EF]">
                <span className="block text-[11px] font-semibold uppercase text-[#5A7184] tracking-wider">
                  Active Role
                </span>
                <span className="font-bold text-[#1769AA] text-sm mt-0.5 block">
                  {activeWorkspace?.roleName || 'Unassigned'}
                </span>
              </div>

              <div className="p-3.5 bg-[#F5F9FD] rounded-2xl border border-[#D8E3EF]">
                <span className="block text-[11px] font-semibold uppercase text-[#5A7184] tracking-wider">
                  Authority Scope
                </span>
                <code className="font-mono text-xs text-[#0B1F3A] font-semibold mt-0.5 block">
                  {activeWorkspace?.scopeType}
                </code>
              </div>

              <div className="p-3.5 bg-[#F5F9FD] rounded-2xl border border-[#D8E3EF]">
                <span className="block text-[11px] font-semibold uppercase text-[#5A7184] tracking-wider">
                  Primary Email
                </span>
                <span className="font-medium text-[#0B1F3A] truncate block mt-0.5">
                  {user?.email}
                </span>
              </div>

              <div className="p-3.5 bg-[#F5F9FD] rounded-2xl border border-[#D8E3EF]">
                <span className="block text-[11px] font-semibold uppercase text-[#5A7184] tracking-wider">
                  Phone Contact
                </span>
                <span className="font-medium text-[#0B1F3A] block mt-0.5">
                  {user?.phone || 'Not provided'}
                </span>
              </div>
            </div>

            <div className="p-3 bg-[#EAF3FB] rounded-xl text-xs text-[#20344D] flex items-center justify-between">
              <span>
                Backend synchronization confirmed via Clerk authentication token.
              </span>
              <span className="font-mono text-[11px] text-[#5A7184]">
                ID: {user?.id.substring(0, 8)}...
              </span>
            </div>
          </Card>

          {/* Assigned Workspaces / Switcher Card */}
          <Card variant="soft" padding="lg" rounded="card" className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A]">Assigned Role Workspaces</h3>
              <p className="text-xs text-[#5A7184] mt-0.5">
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
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-white border-[#1769AA] shadow-xs'
                        : 'bg-white/60 border-[#D8E3EF] hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#0B1F3A] truncate">
                          {role.roleName}
                        </span>
                        {isActive && (
                          <span className="text-[10px] bg-[#1769AA] text-[#1769AA] px-1.5 py-0.2 rounded-full font-medium">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-[#5A7184]">
                        {role.scopeType}
                      </span>
                    </div>

                    {!isActive && availableRoles.length > 1 && (
                      <button
                        onClick={() => switchWorkspace(role.roleKey)}
                        disabled={isSwitching}
                        className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EAF3FB] text-[#1769AA] hover:bg-[#1769AA] hover:text-white transition-colors shrink-0"
                      >
                        {isSwitching ? '...' : 'Switch'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Super Admin Dashboard View (SRS §4.2, §6.2, §7.3) */}
        {isSuperAdmin && <SuperAdminDashboardSection />}

        {/* Platform Manager Dashboard View (SRS §4.3, §7.3) */}
        {isPlatformManager && <PlatformManagerDashboardSection />}

        {/* Owner Dashboard View (SRS §4.4, §7.4) */}
        {isOwner && <OwnerDashboardSection />}

        {/* Property Manager / Warden Dashboard View (SRS §4.6, §7.5) */}
        {isWarden && <WardenDashboardSection />}

        {/* Student / Tenant Dashboard View (SRS §4.5, §7.6) */}
        {isStudent && <StudentDashboardSection />}

        {/* Role-Specific Functional Panels (Permission-Aware UI Foundation) */}
        <div id="quick-actions" className="space-y-4">
          <h2 className="text-lg font-bold text-[#0B1F3A]">
            Workspace Actions & Capabilities
          </h2>

          {isStudent && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Discovery
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Browse Accommodations</h3>
                <p className="text-xs text-[#5A7184]">
                  Filter properties by city, gender policy, and room sharing with transparent pricing.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/marketplace" variant="secondary" size="sm" arrowIcon>
                    Explore
                  </Button>
                  <Button href="/workspace/saved" variant="secondary" size="sm">
                    Saved
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Pipeline
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Enquiries & Visits</h3>
                <p className="text-xs text-[#5A7184]">
                  Track responses to questions and manage scheduled physical or virtual property visits.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/enquiries" variant="secondary" size="sm">
                    Enquiries
                  </Button>
                  <Button href="/workspace/visits" variant="secondary" size="sm">
                    Visits
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Reservations & Stay
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Bookings & Bed Allocation</h3>
                <p className="text-xs text-[#5A7184]">
                  Track accepted booking reservations and active room and bed assignments.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/bookings" variant="secondary" size="sm">
                    Bookings
                  </Button>
                  <Button href="/workspace/allocations" variant="secondary" size="sm">
                    My Bed
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Compliance & Legal
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Agreement & KYC Documents</h3>
                <p className="text-xs text-[#5A7184]">
                  View signed rental agreement contracts and manage mandatory resident KYC files.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/agreements" variant="secondary" size="sm">
                    Agreement
                  </Button>
                  <Button href="/workspace/documents" variant="secondary" size="sm">
                    Documents
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Payments & Dues
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Rent Invoices & Receipts</h3>
                <p className="text-xs text-[#5A7184]">
                  View monthly rent invoices, submit manual payment claims, and check deposit balance.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/finance" variant="secondary" size="sm" arrowIcon>
                    View Invoices & Dues
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Help & Care
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Complaints & Requests</h3>
                <p className="text-xs text-[#5A7184]">
                  Log hostel room or facility issues, track repair timelines, and verify resolution.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/operations" variant="secondary" size="sm" arrowIcon>
                    Report Issue
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Community & Notices
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Notice Board & Visitors</h3>
                <p className="text-xs text-[#5A7184]">
                  Check hostel announcements, emergency alerts, and register visitor gate-passes.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/notices" variant="secondary" size="sm">
                    Notices
                  </Button>
                  <Button href="/workspace/visitors" variant="secondary" size="sm">
                    Visitors
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Departure & Exit
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Move-out & Deposit Refund</h3>
                <p className="text-xs text-[#5A7184]">
                  Submit move-out notice, provide bank details for deposit refund, and track settlement.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/move-out" variant="secondary" size="sm" arrowIcon>
                    Move-out Request
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Assistance
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Support & Notifications</h3>
                <p className="text-xs text-[#5A7184]">
                  Submit official support tickets, check responses, and view your activity alerts.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/support" variant="secondary" size="sm">
                    Support Desk
                  </Button>
                  <Button href="/workspace/notifications" variant="secondary" size="sm">
                    Alerts
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {isOwner && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Inventory
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Hostel Properties & Rooms</h3>
                  <p className="text-xs text-[#5A7184]">
                    Manage buildings, floors, rooms, bed counts, and submit listings for verification.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/properties" variant="secondary" size="sm" arrowIcon>
                      Manage Properties
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Reservations
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Booking Requests</h3>
                  <p className="text-xs text-[#5A7184]">
                    Review, accept, or reject student reservation requests with bed-level checks.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/bookings" variant="secondary" size="sm">
                      Manage Bookings
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Inquiries & Leads
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Enquiries & Visits</h3>
                  <p className="text-xs text-[#5A7184]">
                    Answer tenant inquiries and schedule property visits with outcome logs.
                  </p>
                  <div className="pt-2 flex gap-2">
                    <Button href="/workspace/enquiries" variant="secondary" size="sm">
                      Enquiries
                    </Button>
                    <Button href="/workspace/visits" variant="secondary" size="sm">
                      Visits
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Onboarding & KYC
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Business Profile & Compliance</h3>
                  <p className="text-xs text-[#5A7184]">
                    Configure commercial entity details and attach business KYC documents.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/owner/profile" variant="secondary" size="sm">
                      Owner Profile
                    </Button>
                  </div>
                </Card>
              </div>

              {/* F4 Operational Resident Hub for Owners */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Residents
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Tenants & Onboarding</h3>
                  <p className="text-xs text-[#5A7184]">
                    Register resident tenants, verify student IDs, and manage emergency contacts.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/tenants" variant="secondary" size="sm" arrowIcon>
                      Manage Tenants
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Occupancy
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Bed Allocations</h3>
                  <p className="text-xs text-[#5A7184]">
                    Allocate available beds to onboarded residents, manage room transfers and check-outs.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/allocations" variant="secondary" size="sm" arrowIcon>
                      Allocations Hub
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Contracts
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Rental Agreements</h3>
                  <p className="text-xs text-[#5A7184]">
                    Draft rental contracts, attach signed documents, and track expiration & terminations.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/agreements" variant="secondary" size="sm" arrowIcon>
                      Manage Agreements
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Finances
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Invoices, Payments & Deposits</h3>
                  <p className="text-xs text-[#5A7184]">
                    Generate rent invoices, verify offline payment claims, and process deposit settlements.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/finance" variant="secondary" size="sm" arrowIcon>
                      Financial Hub
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Operations
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Complaints & Maintenance</h3>
                  <p className="text-xs text-[#5A7184]">
                    Resolve resident complaints, assign work orders, and track facility maintenance expenses.
                  </p>
                  <div className="pt-2">
                    <Button href="/workspace/operations" variant="secondary" size="sm" arrowIcon>
                      Operations Hub
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Community & Security
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Notices & Visitors</h3>
                  <p className="text-xs text-[#5A7184]">
                    Publish resident announcements and monitor visitor entries and gate-passes.
                  </p>
                  <div className="pt-2 flex gap-2">
                    <Button href="/workspace/notices" variant="secondary" size="sm">
                      Notices
                    </Button>
                    <Button href="/workspace/visitors" variant="secondary" size="sm">
                      Visitors
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Roll Call & Exit
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Attendance & Move-Out</h3>
                  <p className="text-xs text-[#5A7184]">
                    Monitor daily roll call sheets and review move-out requests and deposit refunds.
                  </p>
                  <div className="pt-2 flex gap-2">
                    <Button href="/workspace/attendance" variant="secondary" size="sm">
                      Attendance
                    </Button>
                    <Button href="/workspace/move-out" variant="secondary" size="sm">
                      Move-Out
                    </Button>
                  </div>
                </Card>

                <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                  <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                    Governance & Help
                  </span>
                  <h3 className="font-bold text-sm text-[#0B1F3A]">Audit Trail & Support</h3>
                  <p className="text-xs text-[#5A7184]">
                    Inspect property audit events and submit platform assistance tickets.
                  </p>
                  <div className="pt-2 flex gap-2">
                    <Button href="/workspace/audit" variant="secondary" size="sm">
                      Audit Logs
                    </Button>
                    <Button href="/workspace/support" variant="secondary" size="sm">
                      Support
                    </Button>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {isWarden && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Residents & Beds
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Tenants & Allocations</h3>
                <p className="text-xs text-[#5A7184]">
                  View resident profiles, manage bed allocations, room transfers, and checkout inspections.
                </p>
                <div className="pt-2 flex gap-2">
                  <Button href="/workspace/tenants" variant="secondary" size="sm">
                    Tenants
                  </Button>
                  <Button href="/workspace/allocations" variant="secondary" size="sm">
                    Allocations
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Agreements
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Rental Contracts</h3>
                <p className="text-xs text-[#5A7184]">
                  Verify signed student rental agreements and track validity periods across assigned properties.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/agreements" variant="secondary" size="sm">
                    Agreements
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Daily Roll Call
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Night Attendance</h3>
                <p className="text-xs text-[#5A7184]">
                  Record nightly attendance roll calls with idempotent daily record checks.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/attendance" variant="secondary" size="sm" arrowIcon>
                    Record Roll Call
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Security
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Visitor Gate-Passes</h3>
                <p className="text-xs text-[#5A7184]">
                  Approve visitor entry passes and check in guests for resident visits.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/visitors" variant="secondary" size="sm">
                    Visitor Logs
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Community & Notices
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Notice Board</h3>
                <p className="text-xs text-[#5A7184]">
                  Post announcements, maintenance schedules, and important hostel updates.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/notices" variant="secondary" size="sm">
                    Notice Board
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Departure & Exit
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Move-Out Inspections</h3>
                <p className="text-xs text-[#5A7184]">
                  Review student move-out requests, verify room conditions, and process clearances.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/move-out" variant="secondary" size="sm">
                    Move-Out Requests
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Operations
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Complaints & Maintenance</h3>
                <p className="text-xs text-[#5A7184]">
                  Resolve resident complaints, monitor work orders, and conduct move-out room inspections.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/operations" variant="secondary" size="sm" arrowIcon>
                    Operations Hub
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Finance
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Rent Dues & Payments</h3>
                <p className="text-xs text-[#5A7184]">
                  Track resident rent dues and record offline payment collections on assigned hostels.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/finance" variant="secondary" size="sm" arrowIcon>
                    View Dues
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {isPlatformManager && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  City Scope
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Property Verifications</h3>
                <p className="text-xs text-[#5A7184]">
                  Review newly submitted hostel listings in your assigned city scope.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/verifications" variant="secondary" size="sm" arrowIcon>
                    Review Queue
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Compliance
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Owner KYC Audits</h3>
                <p className="text-xs text-[#5A7184]">
                  Inspect submitted government IDs and ownership deeds.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/owner-kyc" variant="secondary" size="sm" arrowIcon>
                    Audit KYC
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Support & Audit
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Support Desk</h3>
                <p className="text-xs text-[#5A7184]">
                  Resolve city-level resident and owner support tickets and queries.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/support" variant="secondary" size="sm">
                    Manage Tickets
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Analytics
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Marketplace Metrics</h3>
                <p className="text-xs text-[#5A7184]">
                  Track occupancy rates, inventory, and listings telemetry in assigned cities.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/metrics" variant="secondary" size="sm" arrowIcon>
                    View Metrics
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {isSuperAdmin && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Directory
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">User Directory</h3>
                <p className="text-xs text-[#5A7184]">
                  Search, filter, and manage account statuses across all platform actors.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/users" variant="secondary" size="sm" arrowIcon>
                    Open Directory
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Governance
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Platform Managers</h3>
                <p className="text-xs text-[#5A7184]">
                  Delegate municipal city scopes and grant localized permissions.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/platform-managers" variant="secondary" size="sm" arrowIcon>
                    Manage Managers
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Security
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">System Audit Logs</h3>
                <p className="text-xs text-[#5A7184]">
                  Inspect immutable append-only platform event trail with PII masking.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/audit" variant="secondary" size="sm">
                    View Logs
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Help Desk
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Platform Support</h3>
                <p className="text-xs text-[#5A7184]">
                  Review, assign, and resolve cross-platform user support tickets.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/support" variant="secondary" size="sm">
                    Support Tickets
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  Alerts
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Notifications</h3>
                <p className="text-xs text-[#5A7184]">
                  Monitor system broadcasts and critical operational event notices.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/notifications" variant="secondary" size="sm">
                    Notifications
                  </Button>
                </div>
              </Card>

              <Card variant="base" padding="md" rounded="cardSm" className="space-y-2">
                <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
                  System
                </span>
                <h3 className="font-bold text-sm text-[#0B1F3A]">Platform Settings</h3>
                <p className="text-xs text-[#5A7184]">
                  Inspect telemetry, database health, environment variables and policy locks.
                </p>
                <div className="pt-2">
                  <Button href="/workspace/settings" variant="secondary" size="sm" arrowIcon>
                    Open Settings
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
