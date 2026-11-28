# AV Hostel — Stage 0: Architecture Audit (Part 0.1)

**Document Reference**: `docs/stage-0/01-architecture-audit.md`  
**System**: AV Hostel SaaS & Discovery Marketplace  
**Auditor**: Senior Software Architect & Full-Stack Security Engineer  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Executive Architecture Summary

AV Hostel is architected as a modular TypeScript full-stack platform consisting of:
1. **Frontend**: Next.js 16.4.6 (App Router, React 19.3.0, Tailwind CSS v4, Clerk Next.js SDK v7.10.7, Webpack build mode).
2. **Backend**: Express v5.3.0 REST API service running on Node.js with TypeScript (`tsx`/`tsc`), Mongoose 9.12.3 (MongoDB ODM), `@clerk/express` v2.1.96 for identity authentication, Helmet 8.3.0, CORS, and Cloudinary SDK 2.11.0 for digital asset delivery.
3. **Database**: MongoDB (Mongoose ODM layer) with 35 operational schemas, soft-deletion paradigms, integer minor-units currency tracking, and granular scope assignment tables.

---

## 2. Frontend Architecture Audit

### 2.1 Application Structure & Routing
- **Framework & Directory Model**: Next.js App Router (`frontend/src/app`).
- **Total Registered Pages**: 39 distinct pages compiled successfully in Next.js production build.
- **Routing Topologies**:
  - **Public Landing & Marketing**: `/` (Root landing page with HeroSection, ServicesSection, PropertiesSection, Footer).
  - **Public Marketplace**: `/marketplace` (City/budget/sharing filter discovery) and `/marketplace/[slug]` (Hostel listing detail, room types, bed selector, pricing breakdown, photo gallery).
  - **Auth Shells**: `/sign-in/[[...sign-in]]` and `/sign-up/[[...sign-up]]` powered by Clerk components.
  - **Universal Workspace**: `/workspace` (Single multi-tenant operational portal with role-dependent screen rendering and navigation).
  - **Workspace Feature Modules**:
    - Property Setup & Edit: `/workspace/properties`, `/workspace/properties/new`, `/workspace/properties/[propertyId]/edit`, `/workspace/properties/[propertyId]/inventory`.
    - Tenancy & Allocation: `/workspace/tenants`, `/workspace/tenants/[tenantId]`, `/workspace/allocations`, `/workspace/agreements`, `/workspace/documents`.
    - Operational Daily Tools: `/workspace/attendance`, `/workspace/visitors`, `/workspace/notices`, `/workspace/operations`, `/workspace/operations/complaints/[complaintId]`, `/workspace/move-out`.
    - Commercial & Billing: `/workspace/finance`, `/workspace/finance/invoices/[invoiceId]`.
    - Enquiries & Leads: `/workspace/enquiries`, `/workspace/visits`, `/workspace/bookings`, `/workspace/saved`.
    - Platform Governance & Administration: `/workspace/users`, `/workspace/platform-managers`, `/workspace/verifications`, `/workspace/metrics`, `/workspace/audit`, `/workspace/support`, `/workspace/notifications`, `/workspace/owner-kyc`, `/workspace/owner/profile`, `/workspace/profile`, `/workspace/settings`.

### 2.2 Client State Management & Workspace Isolation
- **`WorkspaceContext.tsx`**:
  - Manages authenticated user snapshot, `activeWorkspace`, `availableRoles`, and switching logic.
  - Utilizes `localStorage` (`av_hostel_active_role`) to preserve role across reloads without SSR hydration mismatches.
  - Integrates `usePermissions()` hook and `<Can I="action" a="resource">` UI conditional rendering guard.
  - Intercepts API requests through `frontend/src/lib/api-client.ts`, dynamically appending `Authorization: Bearer <token>` and `X-Active-Role: <roleKey>`.
  - Self-healing evictions: When receiving HTTP 403 `ROLE_NOT_ASSIGNED`, evicts the local cache and re-syncs `/api/v1/me`.

### 2.3 Frontend Strengths & Verified Implementations
1. Complete TypeScript type coverage across 20+ domain type files (`frontend/src/types/*`).
2. Robust API client layer (`frontend/src/lib/*-api.ts`) abstracting backend communication and normalizing error envelopes (`ApiError`).
3. Clean design system tokens (`Card`, `Button`, `Badge`, `Logo`) adhering to standard design principles.
4. Fully functional Next.js build (`34/34` static pages + dynamic routes, 0 build errors).

### 2.4 Frontend Technical Debt & Gaps
1. **Monolithic Workspace Dashboard Page**: `frontend/src/app/workspace/page.tsx` is 39,211 bytes, containing heavy in-line dashboard tabs for multiple roles rather than decomposing into modular sub-components.
2. **Deprecated Next.js Middleware**: Build logs show warning: *The "middleware" file convention is deprecated. Please use "proxy" instead*.
3. **Missing Automated End-to-End Tests**: Tests exist for API client mocking and workspace switching (`frontend/tests/`), but no Playwright or Cypress tests for user interaction flows.
4. **Offline Payment Gateway UI Only**: Checkout screens support offline manual payment claims and receipts; live Razorpay checkout widget is not yet embedded.

---

## 3. Backend Architecture Audit

### 3.1 Server Architecture & Entry Points
- **Entry Points**:
  - `backend/src/server.ts`: Connects to MongoDB, initializes Cloudinary, handles graceful shutdown signals (`SIGINT`, `SIGTERM`), and listens on HTTP port.
  - `backend/src/app.ts`: Express 5 application setup with CORS, Helmet, correlation IDs (`requestIdMiddleware`), request logging, Clerk middleware, API router (`/api/v1`), 404 handler, and centralized error handler (`errorHandler.ts`).
  - `backend/api/index.ts`: Vercel serverless function export wrapper.

### 3.2 Modular Backend Structure
The backend follows a domain-driven modular structure in `backend/src/modules/`:
1. `users`: Identity reconciliation, user profile updates, workspace switching (`/api/v1/me`).
2. `admin`: Global user suspension, platform manager creation/scoping, platform KPIs (`/api/v1/admin`).
3. `owners`: Owner KYC submissions, onboarding queue, profile approval (`/api/v1/owner`).
4. `properties`: Property CRUD, photo upload, readiness check, submission, publishing (`/api/v1/properties`).
5. `inventory`: Building, Floor, Room, Bed hierarchical inventory management.
6. `marketplace`: Public listing discovery, slug lookup, saved properties/favorites (`/api/v1/marketplace`).
7. `enquiries`: Student enquiries and property visits scheduling (`/api/v1/enquiries`, `/api/v1/visits`).
8. `bookings`: Reservation lifecycle, date overlap checks, acceptance, rejection, cancellation (`/api/v1/bookings`).
9. `tenants`: Tenant onboarding snapshot, bed allocation, transfers, checkout (`/api/v1/tenants`, `/api/v1/allocations`).
10. `finance`: Invoices, offline payment verification, security deposit holds/refunds (`/api/v1/invoices`, `/api/v1/payments`, `/api/v1/deposits`).
11. `operations`: Complaints, maintenance tasks, notices, visitor passes, roll-call attendance, move-out requests.
12. `notifications`: In-app notification creation, unread count, batch mark-as-read (`/api/v1/notifications`).
13. `support`: Support ticket ticketing and status updates (`/api/v1/support-tickets`).
14. `audit`: Comprehensive immutable audit trail querying (`/api/v1/audit-logs`).

### 3.3 Middleware Pipeline
```
Incoming HTTP Request
  │
  ├──► cors(corsOptions)               [Origin whitelist, credentials, maxAge: 86400]
  ├──► helmet()                        [Security headers & crossOriginResourcePolicy]
  ├──► requestIdMiddleware             [Generates/preserves X-Request-Id UUID]
  ├──► requestLogger                   [Structured logging with duration and status]
  ├──► express.json({ limit: '1mb' })  [JSON body parser]
  ├──► /api/v1/health                  [Public health probe bypasses Clerk]
  ├──► clerkMiddleware()               [Clerk JWT validation & session claims]
  ├──► requireAuth                     [Rejects unauthenticated Bearer tokens (401)]
  ├──► loadUserContextMiddleware       [Resolves MongoDB User + active role + scope]
  ├──► requirePermission / requireRole [Evaluates RBAC matrix & scope isolation (403/404)]
  ├──► validate(zodSchema)             [Validates params, query, body with Zod]
  ├──► Controller & Service Logic      [Business logic & database mutations]
  └──► errorHandler                    [Translates domain errors to standardized JSON envelope]
```

---

## 4. Existing Integrations

| Integration | Implementation | Status | Usage |
|---|---|---|---|
| **Clerk** | `@clerk/express` + `@clerk/nextjs` | Active / Verified | User authentication, session tokens, multi-factor, social logins |
| **Cloudinary** | `cloudinary` v2.11.0 SDK | Active / Verified | Presigned upload signatures, private document download URLs, image delivery |
| **MongoDB** | Mongoose v9.12.3 | Active / Verified | Multi-collection persistence, compound indexing |
| **Payment Gateway** | Manual / Offline claims | Incomplete | Live Razorpay / Cashfree webhook integration not yet implemented |
| **Background Jobs** | In-process execution | Incomplete | Redis / BullMQ queue is not present; jobs run synchronously |
| **SMS / Email** | Clerk + In-app Notification | Partial | External transactional email/SMS gateway (e.g. Sendgrid/Twilio) not wired |

---

## 5. Technical Debt & Architectural Gaps

1. **Lack of a Distributed Job Queue (Redis/BullMQ)**:
   - Asynchronous operations (such as automatic invoice generation on billing cycles, bed hold expiration after 15 minutes, overdue reminders, and bulk email notifications) currently have no scheduler or worker queue.
2. **Payment Gateway Integration**:
   - Financial workflows currently support manual payment claims (`/api/v1/manual-payments`) with staff verification. Automated payment gateway checkout (Razorpay) and webhook reconciliation are missing.
3. **SaaS Subscriptions & Platform Commissions**:
   - Models and endpoints for Owner subscription tiers (Free trial, Pro, Enterprise) and booking commissions do not exist.
4. **Monolithic Next.js Dashboard**:
   - `workspace/page.tsx` should be refactored into modular sub-views per domain to improve bundle splitting and maintainability.

---

## 6. Recommended Improvements

1. **Deploy Redis & BullMQ**: Add worker infrastructure for background processing (bed reservation timeout, automated invoice generation, notification dispatches).
2. **Integrate Payment Gateway (Razorpay/Cashfree)**: Implement order creation, client checkout SDK, and secure HMAC webhook verification.
3. **Implement Subscriptions & Commission Engine**: Introduce `SubscriptionPlan`, `OwnerSubscription`, and `PlatformCommission` schemas and services.
4. **Component Modularization**: Split the large `workspace/page.tsx` file into domain-specific view components (`<SuperAdminView />`, `<OwnerView />`, `<TenantView />`, etc.).
