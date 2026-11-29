# Current State Audit: AV-Hostel User Management & Authentication

**Date:** 2026-11-29  
**Baseline Git Commit:** `6543d08b02fae782db902eaba2c4b7624a137d45` (up to date with `origin/main`)  
**Scope:** Full-stack User Management, Clerk Authentication, Identity Security, Single-Session Enforcement & Super Admin Redesign

---

## 1. Architecture Overview

- **Backend:** Node.js (v20+), Express 5.3, Mongoose 9.12 (MongoDB), TypeScript, `@clerk/express` 2.1.96, Zod 3.24.
- **Frontend:** Next.js 16.4.6 (App Router), React 19.3.0, TypeScript, `@clerk/nextjs` 7.10.7, Tailwind CSS 4.
- **Test Suite Status:** 
  - Backend: 492 tests passing across 161 suites.
  - Frontend: 159 tests passing across 66 suites.
  - Typecheck: Zero TypeScript errors in both backend and frontend.

---

## 2. Existing Authentication Flow

1. **Client Sign-In & Sign-Up:**
   - Public pages at `/sign-in/[[...sign-in]]` and `/sign-up/[[...sign-up]]` render standard Clerk components.
   - Client requests are forwarded to Clerk Identity Service.
2. **Backend Authentication Verification (`backend/src/middleware/auth.ts`):**
   - Extracts Bearer token from the `Authorization` header.
   - Calls `@clerk/express` `getAuth(req)`.
   - Attaches `req.auth = { userId, sessionId, claims }`.
3. **Authorization & Context Loading (`backend/src/authorization/middleware.ts`):**
   - `loadUserContextMiddleware`: Resolves user authorization context from MongoDB via `AuthorizationService.resolveUserAuthorizationContext()`.
   - If user is not found in MongoDB, it automatically triggers `UserService.reconcileOrCreateUser(clerkUserId, claims)`.
   - Reads optional `X-Active-Role` header for multi-role users.

---

## 3. Existing User Management & Database Schema

1. **User Schema (`backend/src/database/models/users/User.ts`):**
   - Fields: `clerkUserId` (unique, indexed), `email` (indexed, lowercase, trim), `phone`, `displayName`, `avatarAssetId`, `status` ('active' | 'suspended' | 'pending'), `lastSeenAt`, `createdAt`, `updatedAt`.
   - **Weakness:** `email` index is non-unique (`unique: false`), creating a risk for duplicate local accounts if multiple Clerk records share an email address or case differences arise.
   - **Missing Field:** `normalizedEmail` field with a strict unique MongoDB index.
2. **Role Model & Assignments (`backend/src/database/models/access-control/`):**
   - Roles: `super_admin`, `platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`.
   - `UserRoleAssignmentModel` tracks `userId`, `roleId`, `scopeType`, `scopeIds`, `isActive`.
   - On initial user provisioning in `UserService.reconcileOrCreateUser()`, users default to `student_tenant` with `own_record` scope.
3. **Admin User Management Endpoints (`backend/src/modules/admin/`):**
   - `GET /api/v1/admin/users`: Search, filter by role/status, pagination.
   - `POST /api/v1/admin/users/sync-clerk`: Manual/auto sync from Clerk list.
   - `PATCH /api/v1/admin/users/:id/status`: Suspend/reactivate with self-suspension guard.
   - `POST /api/v1/admin/users/:id/roles`: Assign role.
   - `DELETE /api/v1/admin/users/:id/roles/:roleKey`: Revoke role with self-lockout guard.
   - **Missing Endpoints:**
     - User detail lookup (`GET /api/v1/admin/users/:id`).
     - Admin user provisioning (`POST /api/v1/admin/users`).
     - Admin user profile edit (`PATCH /api/v1/admin/users/:id`).
     - Safe deactivation/deletion (`DELETE /api/v1/admin/users/:id`).
     - Session inspection and revocation (`GET/POST /api/v1/admin/users/:id/sessions*`).
     - Account recovery helper (`POST /api/v1/admin/users/:id/recovery`).

---

## 4. Current Session Management

- **Status:** Currently, backend requests only verify whether the Clerk JWT is valid via `getAuth(req)`.
- **Deficiency:** There is no server-side single-session policy or session registry. If a user logs in from Device A and subsequently logs in from Device B, both Clerk session tokens remain accepted by the backend until natural expiry.
- **Requirement:** Need an explicit `UserSession` model, atomic session replacement on new authentication, session verification middleware, and revocation endpoints.

---

## 5. Super Admin Dashboard & User Management UI

1. **Dashboard Route (`frontend/src/app/admin/page.tsx`):**
   - Integrates with `SuperAdminDashboardSection` and `AdminShell`.
   - Uses real backend KPIs from `GET /api/v1/admin/dashboard`.
2. **User Management Route (`frontend/src/app/workspace/users/page.tsx`):**
   - Currently uses `AppShell` instead of dedicated `AdminShell`.
   - Missing comprehensive user detail drawer, session management drawer, create user modal, edit user dialog, and audit timeline.
   - Needs full redesign following the enterprise AdminShell design system with responsive cards, inline drawers, and zero page reloads.

---

## 6. Frontend State Update Behavior

- Review of `frontend/src` shows zero instances of `window.location.reload()`, `location.reload()`, or `router.refresh()`.
- However, state updates in `workspace/users/page.tsx` currently trigger manual `fetchUsers()` calls which re-fetch the entire page of users instead of targeted localized optimistic or row-level updates.
- The redesign will ensure localized row/drawer state updates with smooth feedback.

---

## 7. Action Plan & Files to Modify/Create

1. **Email Normalization & Uniqueness:**
   - Create `backend/src/shared/email-normalization.utils.ts`.
   - Update `UserModel` to include `normalizedEmail` with unique index.
   - Update `UserService`, `AdminUserService`, and write safe migration script `backend/scripts/migrate-normalized-emails.ts`.
2. **Student-Only Public Registration:**
   - Verify and harden backend provisioning in `UserService.reconcileOrCreateUser()`.
   - Add explicit public signup validation guards.
3. **Single Session Enforcement:**
   - Create `backend/src/database/models/sessions/UserSession.ts`.
   - Create session service, routes, and middleware in `backend/src/modules/sessions/`.
   - Hook session check into `auth.ts` / `loadUserContextMiddleware`.
4. **Backend Super Admin User Management:**
   - Enhance `AdminUserController` and `AdminUserService` with GET user by ID, user update, user deletion/deactivation (with financial/booking guards), password recovery initiation, and session revocation.
5. **Super Admin Dashboard & UI Redesign:**
   - Redesign `frontend/src/app/workspace/users/page.tsx` using `AdminShell`.
   - Implement drawers for detail, creation, editing, role assignment, and session management.
   - Refactor state updates to be strictly localized with no page reloads.
6. **Automated Security Tests:**
   - Backend tests for duplicate email prevention, role escalation prevention, single active session replacement, and admin CRUD.
   - Frontend tests for User Management components and state updates.
