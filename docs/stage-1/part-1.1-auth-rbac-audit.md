# AV Hostel — Stage 1, Part 1.1: Authentication & RBAC Foundation Review

**Document Reference**: `docs/stage-1/part-1.1-auth-rbac-audit.md`  
**System**: AV Hostel Identity & Access Management  
**Branch**: `feature/stage-1-part-1.1-auth-rbac`  
**Auditor**: Senior Software Architect & Application Security Engineer  
**Date**: November 29, 2026  
**Status**: Part 1.1 Complete — Validated & Hardened  

---

## 1. Executive Summary

As part of Stage 1, Part 1.1, the complete Authentication and Role-Based Access Control (RBAC) foundation of **AV Hostel** was audited, validated, and strengthened against the official functional blueprint (`AV_Hostel_Complete_User_Journeys_and_Role_Mapping.docx` / `USER_OVERVIEW.pdf`).

The foundational architecture has been verified as **exceptionally robust and secure**:
- Clerk JWT authentication is strictly enforced on all private API endpoints.
- The 5 authoritative roles (`super_admin`, `platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`) operate with strict scope isolation (`platform_all`, `assigned_city`, `owned_property`, `assigned_property`, `own_record`).
- Explicit active role selection via `X-Active-Role` prevents silent permission merging across multi-role accounts.
- Anti-probing HTTP 404 mitigations prevent ID enumeration attacks across properties, tenants, and allocations.
- A minor defect regarding `property_manager_warden` access to property read endpoints was identified, safely resolved, and verified with dedicated regression tests.

---

## 2. Authentication Architecture & Lifecycle

### 2.1 Identity Provider & Token Verification
- **Clerk Identity Layer**: Backend uses `@clerk/express` v2.1.96. Requests pass through `requireAuth` (`backend/src/middleware/auth.ts`).
- **Token Verification**:
  - Missing Authorization header -> HTTP 401 `UNAUTHORIZED`.
  - Malformed scheme (not `Bearer <token>`) -> HTTP 401 `MALFORMED_AUTHORIZATION_HEADER`.
  - Expired / forged JWT -> HTTP 401 `UNAUTHORIZED`.
- **Public Probes**: Public routes (`/api/v1/health` and `/api/v1/marketplace/properties*`) bypass authentication cleanly.

### 2.2 User Provisioning & JIT Reconciliation
- **First-Time Sign-in**: When a user registers with Clerk and makes their first API request, `UserService.reconcileOrCreateUser` automatically provisions an internal `UserModel` record populated with claims (`email`, `displayName`, `phone`).
- **Default Role Assignment**: The system assigns a baseline `student_tenant` role assignment with `own_record` scope upon first sign-in.
- **Account Status Guard**: If a user's status is `suspended`, all subsequent requests are immediately blocked with HTTP 403 `USER_INACTIVE`.

### 2.3 Multi-Role Account Handling & Workspace Switching
- **Explicit Context Resolution**:
  - If a user has a single role assignment, `loadUserContextMiddleware` automatically selects it.
  - If a user has multiple active roles and sends no `X-Active-Role` header, the backend rejects with HTTP 403 `ACTIVE_ROLE_REQUIRED` and provides the list of available roles.
  - If a user supplies an `X-Active-Role` header for a role they do not possess, the backend returns HTTP 403 `ROLE_NOT_ASSIGNED`.
- **Frontend Contract**:
  - Handled in `frontend/src/context/WorkspaceContext.tsx`.
  - User can switch workspaces via `/api/v1/me/active-workspace`.
  - Stored in `localStorage` (`av_hostel_active_role`) and passed on every subsequent fetch.
  - Stale role self-healing: If the backend returns `ROLE_NOT_ASSIGNED`, the frontend clears local storage and re-fetches `/api/v1/me`.

---

## 3. Five-Role Permission & Scope Enforcement Matrix

| Role | Authoritative Scope | Allowed Modules & Actions | Prohibited Actions & Boundaries |
|---|---|---|---|
| **`super_admin`** | `platform_all` | Full platform control; view/suspend any user, manage Platform Managers, approve/override property verification, view all properties and financial records. | Cannot suspend own account (`CANNOT_SUSPEND_SELF`). |
| **`platform_manager`** | `assigned_city` | View and verify properties within assigned city; review city owner onboarding queue; handle city support tickets. | Cannot view/modify properties in unassigned cities; cannot change subscription plans or global settings. |
| **`hostel_owner`** | `owned_property`, `own_record` | Create and edit owned properties; manage buildings/floors/rooms/beds; accept/reject bookings; allocate beds; manage rent invoices and offline payments. | Cannot access other owners' properties (anti-probing 404); cannot publish unverified properties; cannot access admin routes. |
| **`property_manager_warden`** | `assigned_property` | View assigned property details and inventory; mark roll call attendance; register visitors; manage complaints; execute check-in bed allocations. | Cannot access unassigned properties (anti-probing 404); cannot access owner financial records or subscription settings. |
| **`student_tenant`** | `own_record` | Browse verified public marketplace; submit enquiries and visit requests; create bed booking requests; view personal rent invoices, agreements, and complaints. | Cannot access another student's booking/stay records (anti-probing 404); cannot create properties or manage inventory (HTTP 403). |

---

## 4. Confirmed Defects & Minimal Safe Fixes

### Defect DEF-1.1-01: Property Manager / Warden Excluded from Property Read Endpoints
- **Reproduction**: When a user authenticated with active role `property_manager_warden` attempted to call `GET /api/v1/properties/:propertyId` or `GET /api/v1/properties/:propertyId/buildings|floors|rooms|beds`, the router rejected the request with HTTP 403 because `propertyRouter` routes only permitted `[HOSTEL_OWNER, SUPER_ADMIN, PLATFORM_MANAGER]`.
- **Security & Functional Impact**: Wardens assigned to operate a property could not fetch property details or inventory hierarchy on-site.
- **Root Cause**: `propertyRouter.get` and `PropertyService.getPropertyById` / `InventoryService.verifyPropertyAccess` lacked role checking for `ROLE_KEYS.PROPERTY_MANAGER_WARDEN` and `assigned_property` scope verification.
- **Minimal Safe Fix**:
  1. Updated `propertyRouter.get('/', ...)` and `propertyRouter.get('/:propertyId', ...)` to include `ROLE_KEYS.PROPERTY_MANAGER_WARDEN`.
  2. Updated `propertyRouter.get` for buildings, floors, rooms, and beds to include `ROLE_KEYS.PROPERTY_MANAGER_WARDEN`.
  3. Added `assigned_property` scope filtering in `PropertyService.listProperties`, `PropertyService.getPropertyById`, and `InventoryService.verifyPropertyAccess`.
  4. Added regression tests in `backend/tests/rbac-security-edge-cases.test.ts`.

---

## 5. Security Edge Cases Tested

| Scenario | Expected Behavior | Tested Status |
|---|---|---|
| User sends `X-Active-Role` for a role not assigned | HTTP 403 `ROLE_NOT_ASSIGNED` | **Verified** (`me.test.ts`) |
| Multi-role user omits `X-Active-Role` | HTTP 403 `ACTIVE_ROLE_REQUIRED` | **Verified** (`authorization.test.ts`) |
| Suspended user calls protected API | HTTP 403 `USER_INACTIVE` | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Student attempts to create a property | HTTP 403 `FORBIDDEN` | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Owner attempts to query another owner's property ID | HTTP 404 `NOT_FOUND` (anti-probing) | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Warden attempts to query an unassigned property ID | HTTP 404 `NOT_FOUND` (anti-probing) | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Warden queries an assigned property ID | HTTP 200 (permitted) | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Platform Manager queries property outside assigned city | HTTP 404 `NOT_FOUND` (anti-probing) | **Verified** (`rbac-security-edge-cases.test.ts`) |
| Unauthenticated request to private API | HTTP 401 `UNAUTHORIZED` | **Verified** (`auth.test.ts`) |
| Malformed Bearer header | HTTP 401 `MALFORMED_AUTHORIZATION_HEADER` | **Verified** (`auth.test.ts`) |

---

## 6. Readiness Decision

**Decision**: **APPROVED (Part 1.1 Complete)**

The authentication and RBAC foundation is verified as fully functional, hardened against IDOR and role-spoofing vectors, and compliant with the AV Hostel functional blueprint.
