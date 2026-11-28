# Super Admin Command Center: Information Architecture Specification

**Repository**: `adhritverse/AV-Hostel`  
**Document**: Architecture & Navigation Hierarchy  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Architectural Strategy & Design Principles

The redesigned Super Admin Command Center consolidates all platform administrative capabilities into a unified, high-density executive console.

### Key Architectural Tenets
1. **Dedicated Super Admin Sidebar Navigation**:
   - Replaces the top horizontal dropdown with an Apple macOS-grade desktop sidebar.
   - Clean rectangular layout with hairline borders (`border-r border-slate-200/80`), pure white surface (`#ffffff`), and squircle icon containers.
2. **Strict Authority Scope Enforcement**:
   - Global presentation filters (such as City or Date Range) modify UI view filters only. They do **not** mutate the server-side `platform_all` authorization scope.
3. **No Phantom Settings**:
   - Only backend-supported endpoints and actions are surfaced as actionable controls. Read-only or unbacked fields are clearly marked or omitted to prevent operational errors.

---

## 2. Information Architecture Tree

```
Super Admin Command Center
│
├── 1. Overview (/admin)
│   ├── KPI Metric Ribbon (Users, Hostels, Beds, Occupancy, Revenue, Pending Queues)
│   ├── Urgent Action Items (Pending Verifications, Unassigned Tickets, High-Severity Alerts)
│   └── City Growth & Velocity Quick Chart
│
├── 2. User & Role Management (/workspace/users)
│   ├── Tab: All Users Directory
│   ├── Tab: Role Assignment Matrix
│   ├── Drawer: User Profile & Security Details
│   └── Actions: Sync Clerk Users, Suspend/Activate User, Add/Revoke Role Assignment
│
├── 3. Platform Manager Delegation (/workspace/platform-managers)
│   ├── List: Delegated City Managers
│   ├── Modal: Grant/Revoke Explicit Permissions
│   └── Scope Assignment: City Mapping (Bengaluru, Pune, Kota, Delhi, Mumbai, Hyderabad)
│
├── 4. Owner Onboarding & KYC (/workspace/owner-kyc)
│   ├── Tab: Pending Review Queue
│   ├── Tab: Verified Owners
│   ├── Tab: Rejected Submissions
│   └── Drawer: Document Verification Inspector (Gov ID, Trade License, Bank Passbook)
│
├── 5. Properties & Verifications
│   ├── Sub-route: Listing Verifications (/workspace/verifications)
│   │   ├── Status Filter: Pending, Changes Requested, Approved, Rejected
│   │   └── Modal: Verification Decision (Approve / Request Changes / Reject with Reason)
│   └── Sub-route: Property Inventory (/workspace/properties)
│       ├── Global Listings Table
│       └── Detail Page: Room/Bed Breakdown & Media Audit (/workspace/properties/[id])
│
├── 6. Bookings & Demand (/workspace/bookings)
│   ├── Global Booking Log
│   ├── Status Tabs: All, Confirmed, Pending Owner Decision, Cancelled
│   └── Action: Super Admin Override Cancellation (with mandatory audit reason)
│
├── 7. Support & Dispute Desk (/workspace/support)
│   ├── Category Tabs: General, Booking Disputes, Payments, Verification, Technical Bugs
│   ├── Priority Matrix: Urgent, High, Medium, Low
│   └── Ticket Drawer: Timeline, Staff Reassignment, Internal Notes, Resolution Dispatch
│
├── 8. Platform Monetization (/workspace/finance/monetization)
│   ├── Tab 1: Subscription Tier Plans (Read/Create Plans)
│   ├── Tab 2: Owner Subscriptions (Active, Grace Period, Expired)
│   └── Tab 3: Platform Commission Ledger (Pending, Invoiced, Paid, Waived)
│
├── 9. Analytics & Business Intelligence (/workspace/metrics)
│   ├── Time Range Filter: Today, 7D, 30D, 90D, All Time
│   ├── Metric Clusters: Financial Velocity, Occupancy Heatmap, Conversion Pipeline
│   └── Report Generation: CSV / JSON Data Exports
│
├── 10. Audit & Compliance (/workspace/audit)
│   ├── Filter Suite: Actor, Action, Entity Type, Entity ID, Date Range
│   ├── Audit Stream Table (Redacted PII, Severity Indicators)
│   └── Modal: Before vs. After JSON Mutation Diff
│
├── 11. System Health & Diagnostics (/workspace/settings)
│   ├── Health Probe Card (MongoDB Connection State, Uptime, Memory/Process Status)
│   └── Environment & Infrastructure Matrix (Node Env, Clerk Auth State, API Version)
│
└── 12. Account Profile & Workspace Switcher (/workspace/profile)
    ├── Active Identity Card & Clerk Security Management
    └── Fast Switcher to other assigned roles (e.g. Owner, Platform Manager)
```

---

## 3. Section Specifications & Endpoint Mappings

### Section 1: Overview
- **Sidebar Label**: Overview
- **Icon**: Grid 2x2 Layout (`M4 4h7v7H4z...`)
- **Route**: `/admin`
- **Data Source**: `GET /api/v1/admin/dashboard`
- **Widgets**:
  - `Total Users` & 30-day trend.
  - `Active Hostels` & `Pending Verifications` count badge.
  - `Total Beds` & Live Occupancy percentage gauge.
  - `Pending Owner KYC` alerts.
- **States**: Loading skeleton cards; error card with retry button; empty banner if platform has no data.

### Section 2: User & Role Management
- **Sidebar Label**: User Management
- **Icon**: Users Outline (`M17 20h5v-2a3 3 0 00-5.356-1.857...`)
- **Route**: `/workspace/users`
- **Data Source**: `GET /api/v1/admin/users`, `POST /api/v1/admin/users/sync-clerk`, `PATCH /api/v1/admin/users/:id/status`, `POST /api/v1/admin/users/:id/roles`, `DELETE /api/v1/admin/users/:id/roles/:roleKey`
- **Filters**: Search by email/display name; Role filter (`all`, `super_admin`, `platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`); Status filter (`active`, `suspended`, `pending`).
- **Table Columns**: User (Avatar + Name + Email), Current Roles, Scope Type, Account Status, Registered Date, Actions menu.
- **Modals**:
  - *Assign Role*: Role Selector + Scope Selector (e.g. City dropdown or Property ID input).
  - *Status Toggle*: Suspend / Activate confirm modal with mandatory reason input.

### Section 3: Owner Verification
- **Sidebar Label**: Owner KYC
- **Icon**: Badge Check (`M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z`)
- **Route**: `/workspace/owner-kyc`
- **Data Source**: `GET /api/v1/owner/onboarding/queue`, `POST /api/v1/owner/onboarding/:id/review`
- **Filters**: Status (`pending`, `verified`, `rejected`), Search by Business Name or Owner Email.
- **Table Columns**: Business Name, Contact Person, Phone, City, Submitted Documents count, Verification Status, Submitted Date, Review Action.
- **Drawer**: Split-pane view with document image/PDF previewer and decision form (Approval vs. Rejection Reason).

### Section 4: Properties & Verifications
- **Sidebar Label**: Properties
- **Icon**: Building Office 2 (`M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16...`)
- **Child Routes**:
  - `/workspace/verifications` (Verification Queue)
  - `/workspace/properties` (Inventory Directory)
  - `/workspace/properties/[propertyId]` (Property Detail)
- **Data Source**: `GET /api/v1/operations/verifications`, `POST /api/v1/operations/verifications/:id/decision`, `GET /api/v1/properties`, `PATCH /api/v1/properties/:id`
- **Features**: Batch review queue, room/bed configuration inspector, image gallery audit, price-per-bed validation.

### Section 5: Bookings & Demand
- **Sidebar Label**: Bookings & Pipeline
- **Icon**: Calendar Days (`M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z`)
- **Route**: `/workspace/bookings`
- **Data Source**: `GET /api/v1/bookings`, `POST /api/v1/bookings/:id/cancel`
- **Filters**: Status (`all`, `pending_owner`, `confirmed`, `rejected`, `cancelled`, `completed`), Property ID, Date Range.
- **Table Columns**: Booking Reference, Student Name, Property & Bed, Check-in Date, Monthly Rent, Status, Actions.

### Section 6: Support & Disputes
- **Sidebar Label**: Support & Disputes
- **Icon**: Lifebuoy / Ticket (`M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536...`)
- **Route**: `/workspace/support`
- **Data Source**: `GET /api/v1/support-tickets`, `PATCH /api/v1/support-tickets/:id`
- **Features**: Global ticket view across all platform users; status updates (`in_progress`, `resolved`, `closed`); internal audit remarks.

### Section 7: Platform Monetization
- **Sidebar Label**: Monetization
- **Icon**: Currency Rupee / Banknotes (`M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z`)
- **Route**: `/workspace/finance/monetization`
- **Data Source**: `GET /api/v1/monetization/plans`, `POST /api/v1/monetization/plans`, `GET /api/v1/monetization/subscriptions`, `GET /api/v1/monetization/commissions`, `PATCH /api/v1/monetization/commissions/:id/status`
- **Tabs**:
  1. *Subscription Plans*: Plan name, monthly cost, listing quota, priority ranking.
  2. *Owner Subscriptions*: Active owner subscriptions, renewal dates, auto-billing status.
  3. *Commission Ledger*: Booking commissions, fee rate, settlement status (`pending`, `payable`, `paid`, `reversed`).

### Section 8: Analytics & Reports
- **Sidebar Label**: Analytics & BI
- **Icon**: Chart Bar (`M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z`)
- **Route**: `/workspace/metrics`
- **Data Source**: `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/export` (also aliased at `/api/v1/reports/export`)
- **Exports**: Supported backend report types: `occupancy_inventory`, `tenants_allocations`, `rent_collection`, `expenses_operating`, `deposits_settlements`, `visitors_attendance`, `service_operations`, `subscriptions_commissions` (formats: `csv`, `json`). Triggered via `analyticsApi.downloadReport`.

### Section 9: Audit & Activity
- **Sidebar Label**: Audit Logs
- **Icon**: Document Text / Shield (`M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z`)
- **Route**: `/workspace/audit`
- **Data Source**: `GET /api/v1/audit-logs`, `GET /api/v1/audit-logs/:id`
- **Features**: Cryptographically indexed audit entries, user IP tracking, automated redaction of sensitive bank/auth parameters.

### Section 10: System Health
- **Sidebar Label**: System Health
- **Icon**: Cpu Chip / Server (`M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2`)
- **Route**: `/workspace/settings`
- **Data Source**: `GET /api/v1/health`
- **Metrics**: MongoDB connection state, Process uptime, Environment, Memory indicators.
