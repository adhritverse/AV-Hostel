# AV-Hostel: Current Frontend Audit Report (Phase A)

**Document Version:** 1.0.0  
**Generated On:** 2026-11-29  
**Git Baseline Commit:** `81ada1681f302054e56a17b95128d7f5ace53255`  
**Scope:** Complete frontend architecture, Next.js App Router, routes, components, API clients, and multi-role UX coverage.

---

## 1. Executive Summary

AV-Hostel operates a role-scoped multi-tenant hostel management platform. While Phase 1 & 2 implemented the dedicated `AdminShell` and backend API contracts for the Super Admin Command Center, other roles (`platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`) shared a legacy top-navigation shell (`AppShell`) or were missing dedicated dashboard views in `/workspace`.

This audit catalogs all existing routes, navigation structures, API clients, and components across all five authoritative roles to prepare the foundation for a unified enterprise-grade redesign.

---

## 2. Inventory of Existing Routes by Role

### 2.1 Public & Authentication Routes
- `/` — Landing page with Hero, Properties, Services, and Footer sections.
- `/about` — Platform about and mission statement.
- `/marketplace` & `/marketplace/[slug]` — Student/public hostel search, discovery, and property listings.
- `/sign-in/[[...sign-in]]` & `/sign-up/[[...sign-up]]` — Clerk-managed authentication flows.
- `/protected` — Auth guard landing route.

### 2.2 Super Admin (`super_admin`)
*Integrated into dedicated `AdminShell` via `/admin` and `/workspace/*` routes with `platform_all` scope.*
- `/admin` — Super Admin Global Command Center & Executive Overview.
- `/workspace/users` — User directory, status management (active/suspended/pending), and role delegation.
- `/workspace/platform-managers` — Platform Manager city assignment and delegation.
- `/workspace/owner-kyc` — Hostel Owner verification queue, profile audits, and document inspections.
- `/workspace/verifications` — Property verification queue and audit actions.
- `/workspace/properties` — Property listing and global oversight.
- `/workspace/bookings` — Demand monitoring and booking approvals/cancellations.
- `/workspace/support` — Platform support tickets and dispute resolution.
- `/workspace/finance/monetization` — Monetization ledger, subscription plans, platform fees.
- `/workspace/metrics` — Platform-wide analytics, occupancy telemetry, and reporting exports.
- `/workspace/audit` — System audit trails and immutable event logs.
- `/workspace/settings` — Read-only platform health diagnostics and service telemetry.
- `/workspace/profile` — Super admin profile settings.

### 2.3 Platform Manager (`platform_manager`)
*Scoped strictly to `assigned_city` jurisdiction.*
- `/workspace` — Platform manager municipal dashboard (rendered via `PlatformManagerDashboardSection`).
- `/workspace/verifications` — Municipal property verification review queue.
- `/workspace/owner-kyc` — Assigned-city owner compliance and KYC audits.
- `/workspace/metrics` — City-level occupancy, analytics, and operational reports.
- `/workspace/audit` — City-scoped audit events.
- `/workspace/support` — Municipal resident/owner support tickets.
- `/workspace/profile` — Platform manager profile.

### 2.4 Hostel Owner (`hostel_owner`)
*Scoped strictly to `owned_property` resources.*
- `/workspace` — Hostel owner portfolio overview (rendered via `OwnerDashboardSection`).
- `/workspace/properties` & `/workspace/properties/new` — Property portfolio, creation, building/floor/room/bed inventory.
- `/workspace/properties/[propertyId]/inventory` — Bed-level hierarchy and status management.
- `/workspace/owner/profile` — Commercial entity KYC profile and registration documents.
- `/workspace/bookings` — Inflow booking requests and status transitions.
- `/workspace/enquiries` & `/workspace/visits` — Student enquiries and scheduled visitations.
- `/workspace/tenants` & `/workspace/tenants/[tenantId]` — Tenant directory and resident KYC files.
- `/workspace/allocations` — Bed allocations, check-ins, transfers, and checkouts.
- `/workspace/agreements` — Lease agreements, legal drafts, and attached signed documents.
- `/workspace/attendance` — Roll call attendance tracking.
- `/workspace/visitors` — Visitor logs and passes.
- `/workspace/finance` — Invoices, payments, and commercial ledger.
- `/workspace/finance/expenses` — Operational expenses tracking.
- `/workspace/operations` — Complaints and maintenance work orders.
- `/workspace/operations/services` — Housekeeping and laundry service tracking.
- `/workspace/notices` — Notice board broadcasting.
- `/workspace/move-out` — Move-out requests and settlement inspections.
- `/workspace/notifications` — Notification inbox.

### 2.5 Property Manager / Warden (`property_manager_warden`)
*Scoped strictly to `assigned_property` day-to-day operations.*
- `/workspace` — Dedicated operational overview for day-to-day hostel running.
- `/workspace/tenants` — Resident roster for assigned hostel.
- `/workspace/allocations` — Room and bed allocations, check-in, check-out.
- `/workspace/attendance` — Roll call attendance logging.
- `/workspace/visitors` — Visitor verification, logging, and passes.
- `/workspace/operations` — Resident complaints triage and maintenance workflows.
- `/workspace/operations/services` — Housekeeping checklists and laundry dispatch.
- `/workspace/notices` — Property notice broadcasts.
- `/workspace/move-out` — Move-out inspections.
- `/workspace/finance` — Rent and dues visibility (read-only / permitted dues).
- `/workspace/support` — Help & support ticketing.
- `/workspace/profile` — Warden profile.

### 2.6 Student / Tenant (`student_tenant`)
*Scoped strictly to `own_record` (individual resident).*
- `/workspace` — Student Resident Hub and active tenancy summary.
- `/marketplace` — Browse and search verified hostels.
- `/workspace/saved` — Bookmarked favorite hostels.
- `/workspace/bookings` — Personal booking requests, confirmations, and history.
- `/workspace/enquiries` & `/workspace/visits` — Enquiries and physical visit bookings.
- `/workspace/allocations` — Allocated room and bed details.
- `/workspace/agreements` — Active rental agreement and contract download.
- `/workspace/documents` — Identity documents and KYC uploads.
- `/workspace/finance` — Invoices and payment receipts.
- `/workspace/operations` — Lodge personal maintenance requests/complaints.
- `/workspace/visitors` — Request visitor passes.
- `/workspace/attendance` — Personal attendance history.
- `/workspace/move-out` — Submit move-out notice.
- `/workspace/notifications` — Resident notifications.
- `/workspace/profile` — Student profile and emergency contacts.

---

## 3. Existing API Connections and Frontend Clients

The application features comprehensive typed API clients in `frontend/src/lib/`:
1. `admin-api.ts`: `/api/v1/admin/dashboard`, users list/status, PMs, owner KYC review, metrics.
2. `operations-api.ts`: Verifications queue and review, complaints, maintenance, service logs, operational telemetry.
3. `owner-api.ts`: Owner profile, KYC status, onboarding workflow.
4. `property-api.ts`: Property CRUD, submission, publishing, inventory setup.
5. `inventory-api.ts`: Hierarchy (Building -> Floor -> Room -> Bed) CRUD and status transitions.
6. `booking-api.ts`: Booking requests, lifecycle transitions (confirm, cancel, complete).
7. `tenant-api.ts`: Tenant lifecycle, documents, status.
8. `allocation-api.ts`: Bed allocations, transfers, checkouts.
9. `agreement-api.ts`: Lease generation, document attachment, termination.
10. `attendance-api.ts`: Daily roll call logs and attendance status.
11. `visitor-api.ts`: Visitor entry/exit passes and approvals.
12. `finance-api.ts` & `expense-api.ts`: Invoicing, payments, operational expenses.
13. `monetization-api.ts`: Platform fees, subscriptions, and commission ledger.
14. `analytics-api.ts`: Multi-role analytics telemetry and reporting downloads.
15. `notification-api.ts`: Notifications and unread counts.
16. `audit-api.ts`: System audit log streaming and filtering.
17. `support-api.ts`: Ticket management and resolution.

---

## 4. UX and Navigation Gaps Identified

1. **Dashboard Overview Fragmentation:**
   - In `/workspace/page.tsx`, only Super Admin, Platform Manager, and Owner had dedicated dashboard sections. Property Manager / Warden and Student / Tenant fell back to generic placeholders or lacked dedicated KPI dashboards in the main workspace view.
2. **Design Language Discrepancy:**
   - The Super Admin command center utilizes the modern macOS-inspired dark slate navigation with clean white content canvas (`AdminShell`), whereas `AppShell` used an older top navigation bar with dropdown menus.
3. **Role-Aware Sidebar Navigation:**
   - A cohesive sidebar architecture matching `AdminSidebar` provides a vastly superior operational experience across desktop, tablet, and mobile, replacing cluttered top drop-down bars with distinct role-scoped navigation hierarchies.
4. **Shared Component Maturity:**
   - Missing unified components for reusable DataTables, FilterBars, EmptyStates, LoadingSkeletons, and DetailDrawers across roles.

---

## 5. Architectural Preservation Directives

1. **Strict Scopes & RBAC**: Never expose cross-city data to Platform Managers or cross-property data to Wardens.
2. **Bed-Level Inventory Integrity**: Bed availability must only be updated through verified backend checkout and release workflows.
3. **Zero Fabricated Endpoints**: Inoperative actions must display transparent unavailable/disabled states.
4. **Existing Test Suite**: Maintain 100% pass rate across the 155 frontend unit and integration tests.
