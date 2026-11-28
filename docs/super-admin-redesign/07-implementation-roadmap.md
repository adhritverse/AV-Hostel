# Implementation Roadmap: Super Admin Redesign

**Repository**: `adhritverse/AV-Hostel`  
**Execution Horizon**: Phase 2 -> Phase 5  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Roadmap Overview

This roadmap defines the implementation sequence following the completion and approval of the Phase 1 audit and specification.

---

## 2. Phased Rollout Plan

### Phase 2: Administrative Command Center Shell & Design System
- **Objective**: Establish the dedicated Super Admin layout foundation without altering business logic.
- **Deliverables**:
  1. Create `frontend/src/components/shell/AdminShell.tsx`:
     - Dedicated desktop sidebar with 12 distinct domain sections.
     - Collapsible navigation rail (`w-64` to `w-18`) with keyboard shortcut support (`⌘+B`).
     - Pure white aesthetic (`#ffffff`) with hairline borders (`border-slate-200/80`).
     - Structured header band with breadcrumbs and presentation-only City & Date filters.
  2. Apple macOS-Grade Primitives:
     - Update design system elements (Squircle cards `rounded-xl`, hairline borders, geometric SVG icons, zero emojis).
  3. Responsive Drawer & Dialog Architecture:
     - Standardize slide-out inspection drawers for verification documents and support tickets.

### Phase 3: High-Priority Queue Consolidation (Verification & Governance)
- **Objective**: Unify the primary Super Admin queues with deep-link navigation.
- **Deliverables**:
  1. Revamp `/admin` Command Cockpit:
     - Live KPI cards consuming `GET /api/v1/admin/dashboard`.
     - Urgent action lists for pending verifications and KYC reviews.
  2. Refine Property Verification Queue (`/workspace/verifications`):
     - Batch review table with inline status filters.
     - Decision modal with required reason inputs.
  3. Refine Owner KYC Desk (`/workspace/owner-kyc`):
     - Side-by-side document preview drawer.
     - Verified/rejected review actions calling `POST /api/v1/owner/onboarding/:id/review`.
  4. Platform Manager Delegation Consolidation (`/workspace/platform-managers`):
     - Modal for granting explicit permissions and municipal city scopes.

### Phase 4: Operational & Commercial Overhauls
- **Objective**: Standardize bookings, monetization, and support arbitration.
- **Deliverables**:
  1. Platform Monetization Console (`/workspace/finance/monetization`):
     - Integrated 3-tab layout: Plans, Subscriptions, Commission Settlements.
     - Manual settlement status controls.
  2. Global Bookings Monitor (`/workspace/bookings`):
     - Read-only table with platform-wide search.
     - Administrative force-cancel modal with audit logging.
  3. Dispute & Support Arbitration (`/workspace/support`):
     - Master-detail ticket viewer with internal notes tab and staff reassignment.

### Phase 5: Analytics, Audit & Quality Assurance
- **Objective**: Complete compliance, diagnostics, and test coverage.
- **Deliverables**:
  1. Enhanced Business Intelligence (`/workspace/metrics`):
     - Integration of `SuperAdminAnalyticsView` with 1-click CSV export links.
  2. Audit Log State Inspector (`/workspace/audit`):
     - Side-by-side JSON before/after state diff modal with PII redaction.
  3. System Health Dashboard (`/workspace/settings`):
     - Real-time diagnostic indicators for process, memory, and database connection.
  4. End-to-End Verification:
     - Comprehensive Cypress/Playwright integration tests for Super Admin user journeys.
