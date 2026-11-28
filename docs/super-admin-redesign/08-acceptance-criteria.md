# Acceptance Criteria & Quality Gate: Super Admin Redesign

**Repository**: `adhritverse/AV-Hostel`  
**Quality Benchmark**: Production Readiness & Strict RBAC Compliance  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Core Architectural Acceptance Criteria

1. **Strict Role-Based Scope Isolation**:
   - Super Admin operates under `platform_all` scope. City filters in the UI must remain presentation-only and must never alter the `platform_all` scope sent to the server.
   - Platform Managers cannot access Super Admin-only endpoints (`/api/v1/admin/*`).
   - The application must not perform client-side authorization bypassing. All permissions are verified on the backend via `requireSuperAdmin` or `requirePermission`.

2. **Zero "Mock" Settings or Unbacked Actions**:
   - Every button, dropdown, and form input in the Super Admin interface must map to a verified backend endpoint.
   - Unsupported actions (e.g. platform-wide notification broadcasting or arbitrary system setting modifications) must not be rendered as actionable controls.
   - Read-only diagnostics must be clearly identified.

3. **Mandatory Audit Logging for High-Impact Mutations**:
   - User status updates (`active` <-> `suspended`), role assignments, property verification decisions, and owner KYC approvals must require a reason input where applicable and log an immutable record to MongoDB `AuditLog`.

---

## 2. Page-by-Page Acceptance Checklist

### Overview (`/admin`)
- [ ] Returns 200 and loads authoritative metrics from `GET /api/v1/admin/dashboard`.
- [ ] Displays loading skeletons while fetching data.
- [ ] Renders pending verification and KYC queues with direct deep links.
- [ ] Gracefully renders empty states if no items are pending.

### User & Role Management (`/workspace/users`)
- [ ] Correctly paginates users from `GET /api/v1/admin/users`.
- [ ] Allows searching by email and filtering by role/status.
- [ ] "Sync Clerk Users" triggers `POST /api/v1/admin/users/sync-clerk` with visual feedback.
- [ ] Status toggle requires a reason input before calling `PATCH /api/v1/admin/users/:id/status`.
- [ ] Role assignment modal prevents empty scope submissions for scoped roles.

### Owner KYC Review (`/workspace/owner-kyc`)
- [ ] Lists pending owner submissions from `GET /api/v1/owner/onboarding/queue`.
- [ ] Document viewer displays uploaded trade licenses and ID proofs.
- [ ] Approving owner triggers `POST /api/v1/owner/onboarding/:id/review` with `{ status: 'verified' }`.
- [ ] Rejecting owner requires a rejection reason.

### Property Listing Verifications (`/workspace/verifications`)
- [ ] Lists pending listings from `GET /api/v1/operations/verifications`.
- [ ] Detail modal displays room breakdown, photos, and address.
- [ ] Decisions (`approve`, `reject`, `request_changes`) require confirmation and log audit events.

### Platform Monetization (`/workspace/finance/monetization`)
- [ ] Lists active plans from `GET /api/v1/monetization/plans`.
- [ ] Lists active owner subscriptions from `GET /api/v1/monetization/subscriptions`.
- [ ] Lists platform commissions from `GET /api/v1/monetization/commissions`.
- [ ] Commission status updates require `platform.settings.manage` permission.

### Audit Logs (`/workspace/audit`)
- [ ] Loads paginated logs from `GET /api/v1/audit-logs`.
- [ ] PII and sensitive data (passwords, tokens, bank account numbers) are redacted.
- [ ] Clicking a log entry displays a structured JSON diff of the mutation.

### System Diagnostics (`/workspace/settings`)
- [ ] Consumes real `/api/v1/health` endpoint.
- [ ] Displays database status (`connected`) and server uptime.
- [ ] Presents runtime environment variables as read-only.

---

## 3. UI/UX & Design System Acceptance Criteria

- [ ] **Base Canvas**: Pure white background (`#ffffff` / `bg-white`) across primary containers.
- [ ] **Zero Emojis in Navigation**: All icons are geometric inline SVGs (`stroke-width="1.75"`).
- [ ] **No Pill/Capsule Structural Containers**: Headers and cards must use rectangular or squircle radii (`rounded-xl` for cards, `rounded-lg` for buttons/inputs). No `rounded-full` cards.
- [ ] **Typography & Contrast**: Uses Apple system font stack with high contrast text (`text-slate-900` / `text-slate-600`).
- [ ] **Responsiveness**: Smooth transitions from desktop sidebar (`w-64`) to collapsed rail (`w-18`), with mobile drawer on small viewports.
- [ ] **Keyboard Accessibility**: Supports keyboard shortcuts (`⌘+B` for sidebar toggle, `Escape` to close drawers/modals).
