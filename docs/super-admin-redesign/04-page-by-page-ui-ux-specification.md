# Page-by-Page UI/UX Specification: Super Admin Redesign

**Repository**: `adhritverse/AV-Hostel`  
**Design Standard**: Apple macOS Human Interface & Pure White Canvas (`#ffffff`)  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Global Shell & Layout System

### Shell Anatomy
- **Base Canvas**: Clean pure white background (`bg-white` / `#ffffff`) for primary workspace surfaces with high contrast borders (`border-slate-200/80`).
- **Sidebar**:
  - Expanded width: `w-64` (256px). Collapsible to `w-18` (72px) with keyboard shortcut `⌘+B` or hover toggle.
  - Active navigation state: `bg-slate-100 text-[#0B1F3A] font-semibold border-l-3 border-[#1769AA]`.
  - Inactive state: `text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors`.
  - Zero emojis: Clean geometric inline SVG icons (`stroke-width="1.75"`).
- **Header Band**:
  - Clean rectangular structural band with hairline border (`border-b border-slate-200/80`).
  - Breadcrumb navigation: `Command Center / [Section] / [Sub-page]` with fast click-back navigation.
  - Sticky Global Presentation Filters:
    - **City Filter**: Client-side dropdown (`All Cities`, `Bengaluru`, `Kota`, `Pune`, `Delhi`, `Mumbai`, `Hyderabad`). Modifies query parameters for presented data without mutating backend scope.
    - **Date Range Selector**: Predefined shortcuts (`Today`, `Last 7 Days`, `Last 30 Days`, `Year to Date`).
  - Notification Indicator: Interactive bell icon linked to `/workspace/notifications` with real-time unread badge count.
  - Active Identity & Role Switcher: `RoleBadge` displaying `Super Admin (platform_all)` + quick-action workspace switcher modal.

---

## 2. Page Specifications

### Page 1: Overview Command Center (`/admin`)
- **Header**: "Platform Command Center" with live uptime indicator and system health pill.
- **Top Metric Ribbon**:
  - Card 1: `Total Registered Users` (Count + 30-day net new).
  - Card 2: `Verified Properties` (Count + Occupancy %).
  - Card 3: `Active Bed Inventory` (Total live beds vs. reserved vs. vacant).
  - Card 4: `Gross Booking Pipeline` (Total GMV in INR with minor-unit precision).
- **Urgent Triage Board (Two-column layout)**:
  - Column 1: `Pending Property Verifications` (List of hostels awaiting review, city badge, days in queue, 1-click "Review" button).
  - Column 2: `Pending Owner KYC Applications` (List of business profiles pending document approval, 1-click "Inspect" button).
- **Platform Analytics Snapshot**:
  - Interactive chart showing weekly booking volume and city-wise distribution.

### Page 2: User & Role Directory (`/workspace/users`)
- **Header**: "User Directory & Access Governance"
- **Controls & Action Bar**:
  - Search input: Live search by Name, Email, or Clerk ID.
  - Role Filter: `All`, `Super Admin`, `Platform Manager`, `Hostel Owner`, `Warden`, `Student`.
  - Status Filter: `All`, `Active`, `Suspended`, `Pending`.
  - Action Button: `Sync Clerk Users` (Triggers `POST /api/v1/admin/users/sync-clerk` with spinning status).
- **Data Table**:
  - Columns: User (`Avatar`, `Name`, `Email`), Assigned Roles (`Badges`), Scope (`platform_all`, `assigned_city`, etc.), Status (`Active` / `Suspended`), Joined (`Date`), Actions.
  - Inline Actions:
    - `Manage Roles`: Opens Role Assignment Modal.
    - `Toggle Status`: Opens confirm dialog with mandatory reason text.
- **Role Assignment Modal**:
  - Target user summary.
  - Role dropdown (`Platform Manager`, `Hostel Owner`, etc.).
  - Scope Selector: Dynamically displays City multi-select for Platform Managers, or Property Picker for Wardens.
  - Validation: Prevents assigning empty scopes to scoped roles.

### Page 3: Platform Manager Delegation (`/workspace/platform-managers`)
- **Header**: "Platform Manager Delegations & Municipal Scopes"
- **Context Card**: Explains delegation rules (Platform Managers begin with zero baseline permissions and only receive explicit grants).
- **Action Button**: "Delegate New Platform Manager".
- **Manager Cards / Grid**:
  - Manager identity and contact info.
  - Delegated Cities: Pills indicating active municipal authority (e.g., `Bengaluru`, `Pune`).
  - Active Granted Permissions: Checkbox list of granted capabilities:
    - `property.verification.approve`
    - `property.verification.reject`
    - `owner.onboarding.manage`
    - `operations.complaint.manage`
    - `audit.log.view`
  - Inline edit: Immediate updating via `PATCH /api/v1/admin/platform-managers/:id`.

### Page 4: Owner Onboarding & KYC Desk (`/workspace/owner-kyc`)
- **Header**: "Hostel Owner KYC Verification Desk"
- **Status Tabs**: `Pending Queue` (with count badge), `Verified Owners`, `Rejected / Action Required`.
- **Review Queue Table**:
  - Columns: Business Entity Name, Owner Contact, City, Submitted Docs, Submitted Date, Actions.
- **Document Inspection Drawer (Slide-out panel)**:
  - Header: Business Name & Registered Owner Details.
  - Document Viewer: Side-by-side or tabbed view of uploaded verification assets (Trade License, Property Tax / Lease deed, Bank passbook).
  - Decision Form:
    - Option 1: `Verify & Approve Owner` (Marks status `verified`, grants property creation privileges).
    - Option 2: `Reject / Request Corrections` (Requires rejection reason notes dispatched directly to owner).

### Page 5: Property Verification Queue (`/workspace/verifications`)
- **Header**: "Property Listing Verification Queue"
- **Filter Bar**: City selector, Property Type (`Hostel`, `PG`, `Co-living`), Gender Category (`Boys`, `Girls`, `Co-ed`).
- **Listing Review Cards**:
  - Hostel Name & Complete Address.
  - Owner Business Profile Link.
  - Room & Bed inventory count.
  - Pricing brackets (Starting price per bed/month).
  - Photos & Amenity verification tags.
- **Decision Modal**:
  - Action: `Approve Listing` -> Publishes property to public marketplace.
  - Action: `Request Changes` -> Dispatches change request notes to owner workspace.
  - Action: `Reject Listing` -> Rejects property with mandatory justification stored in audit logs.

### Page 6: Bookings & Demand Monitor (`/workspace/bookings`)
- **Header**: "Global Bookings & Platform Pipeline"
- **KPI Summary**: Total Bookings, Active Stays, Pending Confirmations, Cancellation Rate.
- **Filter Suite**: Status (`Pending`, `Confirmed`, `Cancelled`, `Rejected`), Property Selector, Date Range.
- **Table**: Booking Ref, Student Name, Hostel Name, Room/Bed ID, Check-in Date, Monthly Rent, Status.
- **Action Modal**: Admin Force Cancellation:
  - Allows Super Admin to cancel invalid or fraudulent bookings.
  - Enforces mandatory reason input (`AuditLog` tracking).

### Page 7: Support & Dispute Desk (`/workspace/support`)
- **Header**: "Platform Support & Dispute Arbitration"
- **Categorization Tabs**: `All Tickets`, `Disputes`, `Verification Inquiries`, `Billing & Invoices`, `Technical`.
- **Ticket Master-Detail View**:
  - Left pane: Ticket queue with priority badges (`Urgent`, `High`, `Medium`, `Low`).
  - Right pane: Active ticket discussion timeline:
    - User message and contact details.
    - Internal Staff Notes (visible only to Super Admin and Platform Managers).
    - Status changer: `Open` -> `In Progress` -> `Resolved` -> `Closed`.
    - Staff Assignment dropdown.

### Page 8: Platform Monetization & Commissions (`/workspace/finance/monetization`)
- **Header**: "Monetization: Subscription Plans & Commission Ledger"
- **Tab 1: Subscription Tier Management**:
  - Cards displaying active plans (`Basic`, `Growth`, `Enterprise`).
  - Attributes: Monthly fee, max listed beds, priority search boost, featured badge flag.
  - Action: "Create New Plan" modal with input validation.
- **Tab 2: Owner Subscriptions**:
  - Table of enrolled hostel owners, active plan, billing period, status (`active`, `past_due`, `cancelled`).
- **Tab 3: Commission Settlement Ledger**:
  - Ledger of platform commissions generated from booking transactions.
  - Columns: Booking Ref, Hostel Name, Booking Value, Commission Rate, Fee Amount, Status (`pending`, `payable`, `paid`, `reversed`).
  - Action: Update commission status (`pending` -> `payable` -> `paid` or `reversed` with optional payoutRef / reversalReason).

### Page 9: Analytics & Reporting Center (`/workspace/metrics`)
- **Header**: "Executive Business Intelligence & Reporting"
- **Period Filter**: `Today`, `7 Days`, `30 Days`, `90 Days`, `All Time`.
- **Analytics Sections**:
  - Financial Velocity: Gross Booking Value, Platform Fee Revenue, Commission Accruals.
  - Capacity & Utilization: Bed Occupancy heatmap across cities.
  - Conversion Funnel: Inquiries -> Visits -> Bookings -> Confirmed Stays.
- **Export Toolbar**:
  - 1-click Download buttons for Financial Summary (CSV), Occupancy Audit (CSV), and Verification SLA report.

### Page 10: System Audit Logs (`/workspace/audit`)
- **Header**: "System Audit & Compliance Log"
- **Filter Toolbar**:
  - Action filter: (e.g., `user.status.update`, `property.verification.approve`, `role.assign`).
  - Entity Type: `user`, `property`, `booking`, `owner_profile`.
  - Date Range Picker.
- **Log Table**:
  - Timestamp, Actor (Display Name + Role), Action Key, Entity Type, Entity ID, IP Address.
  - Click row to open **State Diff Inspector**: Displays side-by-side JSON diff showing before/after mutations with sensitive PII automatically redacted.

### Page 11: System Health & Diagnostics (`/workspace/settings`)
- **Header**: "System Health & Platform Configuration"
- **Health Diagnostics Matrix**:
  - Live Database Connection: State (`connected`), Latency, Pool stats.
  - API Process: Uptime clock, Node.js memory footprint, Environment (`production` / `staging`).
  - Clerk Auth Status: API key validation and webhook listener status.
- **Configuration Overview**:
  - Read-only display of active runtime configuration to prevent unbacked mutation attempts.
