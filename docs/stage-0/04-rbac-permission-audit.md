# AV Hostel — Stage 0: Authentication, Roles & RBAC Permission Audit (Part 0.3)

**Document Reference**: `docs/stage-0/04-rbac-permission-audit.md`  
**System**: AV Hostel Access Control System  
**Auditor**: Application Security Auditor & Identity Architect  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Authentication Architecture & Identity Lifecycle

### 1.1 Authentication Provider: Clerk Identity Layer
- **Clerk Integration**: Handled via `@clerk/express` v2.1.96 on the backend and `@clerk/nextjs` v7.10.7 on the frontend.
- **Identity Verification**:
  - All protected API routes pass through `requireAuth` middleware (`backend/src/middleware/auth.ts`).
  - Verifies incoming `Authorization: Bearer <clerk_jwt_token>`.
  - Rejects missing headers, malformed Bearer schemes, expired tokens, or invalid cryptographic signatures with HTTP 401 `UNAUTHORIZED`.
  - Attaches `req.auth = { userId, sessionId, claims }`.

### 1.2 User Provisioning & Reconcile Pipeline
- **JIT User Reconciliation**:
  - Implemented in `backend/src/modules/users/services/user.service.ts` (`reconcileOrCreateUser`).
  - If a user authenticates with Clerk but does not have a corresponding MongoDB `User` document, the backend automatically provisions their local `UserModel` record using Clerk claims (`email`, `displayName`, `phone`).
  - Automatically creates a default `student_tenant` role assignment with `own_record` scope upon first sign-in.

---

## 2. Authorization Engine & Authority Scopes

### 2.1 The 5 Authoritative Roles
Strictly matching the functional blueprint (Section 2):

| Role Key | Role Name | Allowed Authority Scope | Description |
|---|---|---|---|
| `super_admin` | AV Platform Super Admin | `platform_all` | Highest platform authority; full governance, verification override, user management, and security controls. |
| `platform_manager` | Platform Manager / Sub-Super Admin | `assigned_city` | Scoped platform operations; property verification review, owner onboarding, and dispute support within assigned cities. |
| `hostel_owner` | Hostel Owner | `owned_property`, `own_record` | Controls property inventory, staff invitations, tenant allocations, rent collection, and property finances. |
| `property_manager_warden`| Property Manager / Warden | `assigned_property` | On-the-ground property operations, roll call attendance, visitor passes, complaint dispatch, and check-in/out. |
| `student_tenant` | Student / Tenant | `own_record` | Marketplace discovery, enquiries, booking submissions, rent payments, personal complaints, and notice viewing. |

### 2.2 Scope Isolation Engine
Authorization is evaluated dynamically by `evaluateAuthorization` in `backend/src/authorization/evaluator.ts`:
- **`platform_all`**: Grants platform-wide bypass. Only permitted for `super_admin`.
- **`assigned_city`**: Checks if the target property's `city` matches the `scopeIds` assigned to the `platform_manager`.
- **`owned_property`**: Checks if the caller is the registered `ownerId` of the property or has explicit owner grants.
- **`assigned_property`**: Verifies that the staff member's `scopeIds` include the specific `propertyId`.
- **`own_record`**: Checks that the document's `studentId` or `userId` strictly matches the caller's `internalUserId`.

### 2.3 Explicit Workspace Selection (`X-Active-Role`)
- **No Silent Role Merging**:
  - Blueprint Rule: *A multi-role user must explicitly select an active workspace; permissions from multiple roles are NEVER silently merged.*
  - The frontend attaches `X-Active-Role: <roleKey>` to all API requests.
  - If a user has multiple assigned roles and fails to supply `X-Active-Role`, the backend returns HTTP 403 `ACTIVE_ROLE_REQUIRED` along with the list of assigned roles.
  - If a user attempts to send an `X-Active-Role` for a role they do not possess, the backend returns HTTP 403 `ROLE_NOT_ASSIGNED`.

---

## 3. Comprehensive Role-to-Module Permission Matrix

| Module | Allowed Actions | `super_admin` | `platform_manager` | `hostel_owner` | `property_manager_warden` | `student_tenant` | Implementation Status |
|---|---|---|---|---|---|---|---|
| **Platform Config & Users** | View, suspend, reactivate, assign roles | `platform_all` | Denied | Denied | Denied | Denied | **Verified / Enforced** |
| **Platform Managers** | Create, edit scopes, suspend | `platform_all` | Denied | Denied | Denied | Denied | **Verified / Enforced** |
| **Owner Onboarding & KYC** | View queue, verify, reject | `platform_all` | `assigned_city` | `own_record` (submit) | Denied | Denied | **Verified / Enforced** |
| **Property Profile** | Create, edit, submit, suspend | `platform_all` | `assigned_city` (moderate) | `owned_property` | `assigned_property` (view) | Public (verified only) | **Verified / Enforced** |
| **Property Verification** | Review queue, approve, reject, override | `platform_all` (override) | `assigned_city` (delegated) | Denied | Denied | Denied | **Verified / Enforced** |
| **Inventory (Building/Floor/Room/Bed)**| Add, edit, block, view | `platform_all` | `assigned_city` (view) | `owned_property` | `assigned_property` | Public (available beds) | **Verified / Enforced** |
| **Marketplace & Listings** | Search, filter, view details | Full View | Moderation | Own listings | Assigned listings | Full View | **Verified / Enforced** |
| **Saved Properties (Favorites)** | Save, list, remove | Denied | Denied | Denied | Denied | `own_record` | **Verified / Enforced** |
| **Enquiries & Visits** | Submit, respond, schedule, cancel | `platform_all` | `assigned_city` | `owned_property` | `assigned_property` | `own_record` | **Verified / Enforced** |
| **Bookings** | Create, accept, reject, confirm, cancel | `platform_all` | `assigned_city` (support)| `owned_property` (decide) | `assigned_property` (view) | `own_record` (create/cancel)| **Verified / Enforced** |
| **Tenants & Allocations** | Create profile, allocate, transfer, end | `platform_all` | `assigned_city` | `owned_property` | `assigned_property` | `own_record` (view stay) | **Verified / Enforced** |
| **Agreements & Legal Docs** | Draft, upload signed, terminate | `platform_all` | Denied | `owned_property` | `assigned_property` (view) | `own_record` (view/sign) | **Verified / Enforced** |
| **Invoices & Rent** | Generate, view, issue, cancel | `platform_all` | Denied | `owned_property` | `assigned_property` (view) | `own_record` (view/pay) | **Verified / Enforced** |
| **Payments (Offline Claims)** | Claim, verify, reject, reverse | `platform_all` | Denied | `owned_property` (verify) | Denied | `own_record` (submit claim) | **Verified / Enforced** |
| **Security Deposits** | Hold, deduct, refund, forfeit | `platform_all` | Denied | `owned_property` | Denied | `own_record` (view status)| **Verified / Enforced** |
| **Complaints & Maintenance** | Create, assign, update, resolve, reopen | `platform_all` | `assigned_city` (disputes)| `owned_property` | `assigned_property` (manage)| `own_record` (create/rate) | **Verified / Enforced** |
| **Notices & Bulletins** | Create, publish, view | `platform_all` | Denied | `owned_property` | `assigned_property` | `own_record` (view) | **Verified / Enforced** |
| **Visitors & Gate Passes** | Register, approve, check-in/out | `platform_all` | Denied | `owned_property` | `assigned_property` | `own_record` (invite) | **Verified / Enforced** |
| **Roll Call Attendance** | Mark single/bulk, export | `platform_all` | Denied | `owned_property` | `assigned_property` | `own_record` (view self) | **Verified / Enforced** |
| **Move-Out Requests** | Submit, inspect, settle dues, checkout | `platform_all` | Denied | `owned_property` | `assigned_property` | `own_record` (submit) | **Verified / Enforced** |
| **Audit Logs** | View immutable trail | `platform_all` | `assigned_city` (filtered)| `owned_property` | Denied | Denied | **Verified / Enforced** |
| **SaaS Subscriptions** | Create plans, subscribe, renew | Full Control | Denied | Manage Own | Denied | Denied | **Missing / Planned Stage 1** |
| **Platform Commissions** | Configure rate, view platform fees | Full Control | Denied | View Incurred | Denied | Denied | **Missing / Planned Stage 1** |

---

## 4. Anti-ID Guessing & Object-Level Protection (IDOR Prevention)

1. **Anti-Probing 404 Behavior**:
   - As required by SRS §5.3, endpoints that query individual resources by `:id` return HTTP 404 `NOT_FOUND` rather than HTTP 403 `FORBIDDEN` when a resource exists outside the caller's allowed scope. This completely prevents malicious actors from enumerating valid entity IDs.
2. **Account Suspension Lockdown**:
   - `loadUserContextMiddleware` inspects `user.status`. If status is `suspended`, it halts execution immediately with HTTP 403 `USER_INACTIVE`, terminating all active session capabilities without delay.
3. **Self-Lockout Safeguard**:
   - `PATCH /api/v1/admin/users/:id/status` explicitly prohibits a Super Admin from suspending their own account (HTTP 400 `CANNOT_SUSPEND_SELF`).
