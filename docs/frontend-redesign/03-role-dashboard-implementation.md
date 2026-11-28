# AV-Hostel: Role Dashboard Implementation & Architecture (Phase L)

**Document Version:** 1.0.0  
**Implementation Date:** 2026-11-29  
**Git Baseline Commit:** `81ada1681f302054e56a17b95128d7f5ace53255`  
**Framework:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS

---

## 1. Overview of Multi-Role Architecture

The AV-Hostel frontend delivers distinct, isolated operational environments for all five authoritative system roles:
1. **Super Admin (`super_admin`)**: Platform-wide command center with 12 core administrative sections, dedicated `AdminShell`, real-time system diagnostics, and user governance.
2. **Platform Manager (`platform_manager`)**: Municipal operations hub scoped to `assigned_city`, managing hostel verification review queues, owner compliance, and localized marketplace metrics.
3. **Hostel Owner (`hostel_owner`)**: Portfolio oversight command with commercial KYC tracking, bed-level inventory hierarchy, enquiry/booking pipeline, and tenant stay management.
4. **Property Manager / Warden (`property_manager_warden`)**: Day-to-day residence operations dashboard prioritizing resident roll-call attendance, visitor passes, check-in arrivals, and maintenance dispatch.
5. **Student / Tenant (`student_tenant`)**: Mobile-first resident dashboard showing active stay details, rent outstanding/invoicing, payment verification receipts, attendance history, and maintenance request logging.

---

## 2. Implemented Components & Dashboard Sections

### 2.1 Shared Design System Components
- `DashboardStatCard`: High-impact metric card with label, formatted value, subtitle, trend badge, and footer metrics.
- `EmptyState`: Clean dashed container with geometric SVG icon, explanatory title, copy, and call-to-action button.
- `LoadingState`: Multi-card pulsing skeleton reflecting exact card geometry.
- `PageHeader`: Standardized header ribbon with title, descriptive subtitle, breadcrumbs, status badge, and action buttons.
- `DataTable`: Generic, type-safe data table with sticky column headers, hover transitions, and integrated empty states.
- `ConfirmationDialog`: Accessible modal dialog for sensitive/destructive operations with loading spinner and alert styling.

### 2.2 Dashboard Section Modules
- `SuperAdminDashboardSection.tsx`: Platform-wide KPI telemetry (`/api/v1/admin/dashboard`) and priority queues.
- `PlatformManagerDashboardSection.tsx`: Municipal jurisdiction telemetry (`/api/v1/operations/dashboard` and verification queue).
- `OwnerDashboardSection.tsx`: Commercial entity KYC progress, portfolio listing pipeline, and publication readiness.
- `WardenDashboardSection.tsx`: Operational roll-call attendance, active occupancy, security visitor passes, and maintenance orders.
- `StudentDashboardSection.tsx`: Resident tenancy status, dues outstanding, lifetime billed/paid amounts, and service activity.

---

## 3. Role-Wise Implementation & Route Mapping Matrix

| Role | Primary Dashboard View | Authority Scope | Key Routes Connected | API Service Clients |
|---|---|---|---|---|
| **Super Admin** | Dedicated `AdminShell` + `SuperAdminDashboardSection` | `platform_all` | `/admin`, `/workspace/users`, `/workspace/platform-managers`, `/workspace/owner-kyc`, `/workspace/verifications`, `/workspace/bookings`, `/workspace/support`, `/workspace/finance/monetization`, `/workspace/metrics`, `/workspace/audit`, `/workspace/settings` | `admin-api.ts`, `monetization-api.ts`, `analytics-api.ts`, `audit-api.ts` |
| **Platform Manager** | `AppShell` + `PlatformManagerDashboardSection` | `assigned_city` | `/workspace`, `/workspace/verifications`, `/workspace/owner-kyc`, `/workspace/metrics`, `/workspace/audit`, `/workspace/support` | `operations-api.ts`, `analytics-api.ts`, `audit-api.ts` |
| **Hostel Owner** | `AppShell` + `OwnerDashboardSection` | `owned_property` | `/workspace`, `/workspace/properties`, `/workspace/properties/new`, `/workspace/owner/profile`, `/workspace/bookings`, `/workspace/enquiries`, `/workspace/tenants`, `/workspace/allocations`, `/workspace/agreements`, `/workspace/attendance`, `/workspace/visitors`, `/workspace/finance` | `owner-api.ts`, `property-api.ts`, `inventory-api.ts`, `booking-api.ts`, `tenant-api.ts`, `allocation-api.ts`, `finance-api.ts` |
| **Property Manager / Warden** | `AppShell` + `WardenDashboardSection` | `assigned_property` | `/workspace`, `/workspace/tenants`, `/workspace/allocations`, `/workspace/attendance`, `/workspace/visitors`, `/workspace/operations`, `/workspace/operations/services`, `/workspace/notices`, `/workspace/move-out`, `/workspace/finance` | `operations-api.ts`, `attendance-api.ts`, `visitor-api.ts`, `services-api.ts`, `allocation-api.ts`, `tenant-api.ts` |
| **Student / Tenant** | `AppShell` + `StudentDashboardSection` | `own_record` | `/workspace`, `/marketplace`, `/workspace/saved`, `/workspace/bookings`, `/workspace/enquiries`, `/workspace/visits`, `/workspace/allocations`, `/workspace/agreements`, `/workspace/documents`, `/workspace/finance`, `/workspace/operations`, `/workspace/visitors`, `/workspace/attendance` | `analytics-api.ts`, `marketplace-api.ts`, `booking-api.ts`, `allocation-api.ts`, `agreement-api.ts`, `document-api.ts`, `finance-api.ts` |
