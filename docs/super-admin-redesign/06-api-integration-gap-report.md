# API Integration Gap Report: Super Admin Redesign

**Repository**: `adhritverse/AV-Hostel`  
**Audit Target**: Backend Endpoints vs. Frontend Administrative Requirements  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Executive Summary

This report analyzes technical gaps, incomplete endpoints, and security considerations identified during the audit of the AV-Hostel Super Admin interface.

---

## 2. Detailed Audit of Key Unresolved Questions

### Question 1: Can Super Admin See Global Support Tickets?
- **Backend Inspection**: Verified in `backend/src/modules/support/services/support.service.ts` (`lines 97-104`).
- **Verdict**: **YES**. The query logic explicitly checks:
  ```typescript
  if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
    // Global platform visibility: filter is not constrained by createdBy or city scope
  } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
    // Constrained to assigned cities
  }
  ```
- **UI Requirement**: Super Admin support screen can query all tickets globally. A city filter can be applied as a client-side presentation filter.

### Question 2: Do Notification Routes Deliver Platform-Wide Broadcasts?
- **Backend Inspection**: Verified in `backend/src/modules/notifications/services/notification.service.ts` (`lines 73-82`).
- **Verdict**: **NO**. The endpoint `GET /api/v1/notifications` strictly filters by `recipientUserId: userObjId`.
- **Gap & Guardrail**: There is currently no backend endpoint for broadcasting platform-wide administrative announcements to all users. Super Admin notifications are user-specific alerts (e.g. assigned tickets or verification alerts). A platform broadcast mechanism must not be faked on the frontend.

### Question 3: Do Subscription & Commission Screens Need Dedicated Frontend Routes?
- **Frontend Inspection**: Currently, monetization is located at `/workspace/finance/monetization/page.tsx`.
- **Verdict**: **YES**. Monetization is a platform-wide governance capability managed by Super Admin (`requirePermission('platform.settings.manage')`). It should have its own top-level sidebar link in the Super Admin Command Center, linking directly to `/workspace/finance/monetization` or `/admin/monetization`.

### Question 4: Do Audit Logs Include All Administrative Decisions?
- **Backend Inspection**:
  - `AdminUserService.updateStatus` writes `user.status.update`.
  - `AdminUserService.assignRole` writes `role.assign`.
  - `OperationsController.makeVerificationDecision` writes `property.verification.[approve|reject]`.
  - `OwnerProfileService.reviewOwnerKyc` writes `owner.kyc.[verified|rejected]`.
  - `MonetizationController.updateCommissionStatus` writes `commission.status.update`.
- **Verdict**: **YES**. Core administrative mutations write structured audit events with before/after state snapshots.

### Question 5: Does the Health Endpoint Provide Sufficient Diagnostics?
- **Backend Inspection**: Verified in `backend/src/app.ts` (`lines 67-91`).
- **Verdict**: **PARTIAL**. The health endpoint reports:
  - Process uptime & status (`operational` / `degraded`).
  - Database readyState and MongoDB connection status.
  - Timestamp & environment.
- **Limitation**: It does **not** expose detailed Redis cache stats, worker queue status, or background job metrics. The UI should display the available database and process health, and must not mock unavailable server metrics.

### Question 6: Are Property Verification and Owner KYC Separate Workflows?
- **Backend Inspection**:
  - Property Verification is managed in `backend/src/modules/operations/` (`/api/v1/operations/verifications`).
  - Owner KYC Onboarding is managed in `backend/src/modules/owners/` (`/api/v1/owner/onboarding/queue`).
- **Verdict**: **COMPLETELY SEPARATE**.
  - Owner KYC verifies the commercial entity (Trade License, Tax ID, Bank Details).
  - Property Verification inspects the physical hostel listing (Amenities, Photos, Safety, Bed Count).
  - The UI must keep these as distinct queues.

### Question 7: Does Platform Finance Need Additional Business-Rule Decisions?
- **Backend Inspection**: Verified in `backend/src/modules/finance/routes/monetization.routes.ts`.
- **Verdict**: Monetization models are partially implemented:
  - Supported: Creation of fixed plans, assignment of subscriptions, and commission calculation.
  - Unsupported: Automated payment gateway reconciliation and automated owner bank payouts. Commission status updates (`pending`, `payable`, `paid`, `reversed`) are staff operations executed by Super Admin via `PATCH /api/v1/monetization/commissions/:id/status`. The redesign UI must represent these as manual settlement records.

### Question 8: Do Proposed Platform Settings Have Real Read/Write APIs?
- **Backend Inspection**: A grep across `backend/src/` confirms there are **zero** CRUD endpoints for global application config (e.g., fee percentages, feature flags, maintenance mode).
- **Verdict**: **NO EDITABLE API**. The current `/workspace/settings` page displays read-only runtime environment variables.
- **Guardrail**: The redesigned Command Center must not display editable mock input fields for settings that cannot be saved to the backend. It should be presented as "System Diagnostics & Runtime Configuration" with read-only badges.

---

## 3. Summary of API Gaps & Recommendations

| Item | Current State | Required Architecture / Workaround | Risk Level |
| :--- | :--- | :--- | :--- |
| **System Settings Mutation** | No backend routes exist for modifying system config | Display read-only diagnostics; avoid mock forms | Low |
| **Platform-Wide Notifications** | Notifications are strictly 1:1 user inbox items | Do not build a fake "broadcast" UI | Medium |
| **Automated Payouts** | Manual commission status updates only | Surface explicit manual status dropdowns with audit logging | Low |
| **City-Scoped Presentation Filter** | Backend enforces `platform_all` for Super Admin | Implement client-side presentation filter without altering server scope | Low |

---

## 4. Phase 2 API Contract Corrections & Validated Schema Reference

The following table summarizes the verified schema and endpoint contracts verified during Phase 2 audit:

| Domain | Parameter / Action | Documented vs. Verified Schema | Authority & Enforcement Rule |
| :--- | :--- | :--- | :--- |
| **Analytics Export** | Endpoint & Report Types | Mounted at `GET /api/v1/analytics/export` (also aliased at `/api/v1/reports/export`). Requires `reports.metric.view`.<br>Valid `reportType`: `occupancy_inventory`, `tenants_allocations`, `rent_collection`, `expenses_operating`, `deposits_settlements`, `visitors_attendance`, `service_operations`, `subscriptions_commissions`.<br>Valid formats: `csv`, `json`. Limit max 5000 (default 1000). Max date span: 366 days. | Enforced by `exportReportQuerySchema` zod refinement in `analytics.validation.ts`. |
| **Bookings** | Status Values & Cancellation | Query status enum: `requested`, `accepted`, `rejected`, `confirmed`, `cancelled`, `checked_in`, `completed`.<br>Cancel mutation: `POST /api/v1/bookings/:id/cancel` with `{ reason: string }` (3-1000 chars).<br>State transition: only non-terminal states (`requested`, `accepted`, `confirmed`) may be cancelled. | Scoped in `BookingService`: Super Admin has global cancellation authority with mandatory audit log. |
| **Platform Monetization** | Commission Status & Plan Update | Commission status enum: `pending`, `payable`, `paid`, `reversed`.<br>Update mutation: `PATCH /api/v1/monetization/commissions/:id/status` with `{ status, payoutRef?, reversalReason? }`.<br>Subscription plan update: `PATCH /api/v1/monetization/plans/:id` with optional `{ name, description, priceMinor, maxProperties, maxBeds, features, isActive }`. | Enforced by `updateCommissionStatusSchema` and `updateSubscriptionPlanSchema`. Only Super Admin can mutate commission status. |
| **Support & Disputes** | Status, Priority & Assignment | Query & update status enum: `open`, `in_progress`, `resolved`, `closed`, `cancelled`.<br>Category enum: `booking`, `payment`, `onboarding`, `verification`, `technical`, `general`.<br>Priority enum: `low`, `medium`, `high`, `urgent`.<br>Update mutation: `PATCH /api/v1/support-tickets/:id` with `{ status?, priority?, assignedTo?: ObjectId, resolutionNotes?, internalNotes? }`. | Super Admin and Platform Manager can update status, reassign `assignedTo`, and add internal/resolution notes. |
| **Health Probe** | Payload Structure | `GET /api/v1/health` returns `{ appName, environment, status: 'operational' \| 'degraded', uptimeSeconds, timestamp, services: { process: { status: 'up' }, database: { status, readyState } } }`. | DB and process health only; no mock stats for unconfigured Redis/queues. |
| **System Settings** | Mutation API Absence | No backend routes or DB models exist for mutating platform runtime configuration. | `/workspace/settings` is strictly read-only diagnostics. |
