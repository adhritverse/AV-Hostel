# User Journey and Navigation Flows: Super Admin Command Center

**Repository**: `adhritverse/AV-Hostel`  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Primary User Personas & Intent

The Super Admin Persona (`super_admin`) is the primary steward of the entire AV-Hostel ecosystem. Their tasks span four operational categories:
1. **Security & Access Governance**: Onboarding and delegating platform managers, assigning roles, and freezing fraudulent user accounts.
2. **Quality & Marketplace Compliance**: Verifying hostel listings and owner KYC documents to ensure high platform standards.
3. **Financial & Commercial Oversight**: Managing subscription plans, tracking commission settlements, and reviewing business intelligence metrics.
4. **Dispute Resolution & Audit**: Arbitrating cross-role complaints, monitoring system audit logs, and inspecting platform health.

---

## 2. Core Interactive User Journeys

### Journey 1: Morning Platform Health & Triage Flow
1. **Entry**: Super Admin navigates to `/admin`.
2. **Authentication Verification**:
   - Clerk checks session validity.
   - Backend `loadUserContextMiddleware` validates `X-Active-Role: super_admin` and `platform_all` scope.
3. **Cockpit Inspection**:
   - Super Admin reviews the 4 top KPI metrics (Users, Hostels, Beds, Revenue).
   - Inspects the Urgent Action Items list:
     - 3 pending property verifications.
     - 2 pending owner KYC applications.
4. **1-Click Triage**:
   - Clicks "Review Listing" on a hostel card -> Instant deep link to `/workspace/verifications` with the target property pre-selected in a review modal.

---

### Journey 2: Delegating a City Platform Manager Flow
1. **Entry**: Super Admin opens the sidebar and clicks `Platform Managers` (`/workspace/platform-managers`).
2. **Initiate Delegation**: Clicks "Delegate New Platform Manager".
3. **User Selection**:
   - Super Admin searches registered users by email or selects an existing user from the dropdown.
4. **City & Permission Assignment**:
   - Assigns municipal scope: selects `Pune` and `Bengaluru`.
   - Checks granted permissions:
     - `[x] property.verification.approve`
     - `[x] property.verification.reject`
     - `[x] owner.onboarding.manage`
     - `[ ] audit.log.view` (left unchecked)
5. **Confirmation & Dispatch**:
   - Clicks "Save Delegation".
   - Frontend calls `POST /api/v1/admin/platform-managers`.
   - Backend creates `UserRoleAssignment` with `assigned_city` scope and creates explicit `PermissionGrant` records.
   - System writes an immutable record to `AuditLog`.
   - UI reflects the newly delegated manager with live badges for their assigned cities.

---

### Journey 3: Owner KYC Review & Verification Flow
1. **Entry**: Clicks `Owner KYC` (`/workspace/owner-kyc`).
2. **Queue Filtering**: Defaults to `Pending Review` tab.
3. **Document Audit**:
   - Super Admin clicks "Inspect Documents" on an owner submission card.
   - Slide-out drawer opens with owner's trade license and tax registration documents.
4. **Decision Execution**:
   - **Scenario A (Approval)**:
     - Clicks "Verify Owner".
     - Dispatches `POST /api/v1/owner/onboarding/:id/review` with `{ status: 'verified' }`.
     - Owner is immediately permitted to publish hostel inventory.
   - **Scenario B (Rejection)**:
     - Clicks "Reject Submission".
     - Dialog opens requiring a mandatory reason (e.g. "Trade license certificate is expired").
     - Dispatches review payload with rejection notes.
     - Backend notifies owner and records decision in audit logs.

---

### Journey 4: Auditing High-Risk Mutations Flow
1. **Entry**: Super Admin clicks `Audit Logs` (`/workspace/audit`).
2. **Filtering by Entity**:
   - Super Admin filters by `entityType: user` and `action: user.status.update`.
3. **Diff Inspection**:
   - Clicks on a specific log row (`Action: user.status.update`, `Target: user_673fa9`).
   - Modal opens with before/after state diff:
     - `before: { status: 'active' }`
     - `after: { status: 'suspended', reason: 'Suspected payment fraud' }`
   - Super Admin verifies actor ID, IP address, and correlation ID.

---

## 3. Navigation State & Session Persistence

1. **Active Route Indication**:
   - Current Next.js pathname is highlighted in the sidebar navigation band with high-contrast styling (`#0B1F3A` on `#F1F5F9` with a `#1769AA` indicator).
2. **Filter State in Query String**:
   - All table filters (city, status, page, search) are stored in URL query parameters (e.g., `/workspace/users?status=suspended&page=2`).
   - Refreshing the page or using browser Back/Forward restores the exact filtered view.
3. **Workspace Switching Isolation**:
   - When a user switches from `super_admin` to another role via `WorkspaceSwitcher`, the application redirects to `/workspace` and resets the active navigation shell to the selected role's domain.
