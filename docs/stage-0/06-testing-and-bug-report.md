# AV Hostel — Stage 0: Testing & Bug Report (Part 0.5)

**Document Reference**: `docs/stage-0/06-testing-and-bug-report.md`  
**System**: AV Hostel Test Infrastructure & Quality Report  
**Auditor**: Senior QA Engineer & System Auditor  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Test Execution Commands & Verified Results

Both the backend and frontend test suites and build checks were executed from clean processes during this audit:

### 1.1 Backend Test Suite
- **Command Executed**: `cd backend && npm test` (`node --import tsx --test "tests/**/*.test.ts"`)
- **Total Test Suites**: 128 suites across 26 test files (including new `rate-limiter.test.ts` and `concurrency-transactions.test.ts`)
- **Total Tests**: **413 tests**
- **Passed Tests**: **413 passed (100%)**
- **Failed Tests**: **0**
- **Skipped / Todo**: **0**
- **Execution Duration**: 4,959 ms (~4.9 seconds)
- **Key Modules Verified in Suite**:
  - `admin.test.ts`: Super Admin RBAC, platform manager creation, user suspension, self-lockout guard.
  - `agreements-documents.test.ts`: Legal agreement lifecycle, Cloudinary presigned uploads, secure download URLs.
  - `authorization.test.ts` & `permission-system.test.ts`: Evaluation engine, 5 scopes, explicit grants.
  - `bookings.test.ts`: Booking request creation, date overlap conflict rejection, idempotency key uniqueness.
  - `enquiries.test.ts`: Enquiry creation, in-person/virtual visit scheduling, rescheduling.
  - `finance.test.ts`: Invoice issuance, manual offline payment claim verification, reversals, security deposit refunds.
  - `inventory.test.ts`: Building -> Floor -> Room -> Bed physical hierarchy CRUD and bed availability states.
  - `property.test.ts` & `listing.test.ts`: Property readiness checklist, verification submission, publishing guards.
  - `marketplace.test.ts` & `saved-properties.test.ts`: Public discovery search, filters, favorites list.
  - `tenants.test.ts`: Tenant profile creation, bed allocation, bed transfer, checkout bed release.
  - `notices-visitors-attendance-moveout.test.ts`: Community notices, visitor passes, roll-call attendance sheet, move-out settlement.
  - `notifications-support-audit.test.ts`: In-app notification creation, unread counts, support ticketing, immutable audit logs.
  - `cors.test.ts` & `validation.test.ts`: Origin whitelisting, preflight cache, Zod validation schema coercion.

### 1.2 Frontend Test Suite & Typecheck
- **Command Executed**: `cd frontend && npm run typecheck ; npm test`
- **Typecheck Result**: Clean, 0 TypeScript errors.
- **Total Test Suites**: 55 suites across 9 test files
- **Total Tests**: **141 tests**
- **Passed Tests**: **141 passed (100%)**
- **Failed Tests**: **0**
- **Execution Duration**: 415 ms
- **Key Modules Verified in Frontend Suite**:
  - `auth-workspace.test.ts`: 5 authoritative roles, scope definitions, workspace switching contract, stale role eviction.
  - `owner-inventory.test.ts`: Property creation, submission guards, inventory CRUD, minor-units currency calculations.
  - `tenants-allocations-agreements.test.ts`: Tenant lifecycle, allocation transitions, agreement document attachments.
  - `marketplace-discovery.test.ts`: Marketplace queries, filter mappings, saved property toggle.
  - `finance.test.ts`: Invoice listing, manual payment claims, deposit summaries.
  - `community-operations.test.ts`: Notices, visitors, attendance roll call, move-out requests.
  - `notifications-support-audit.test.ts`: Notification badges, support ticket submission, audit trail viewing.

### 1.3 Production Builds
- **Backend Build (`cd backend && npm run build`)**: `tsc` completed with exit code 0; clean output.
- **Frontend Build (`cd frontend && npm run build`)**: Next.js 16.4.6 compiled 34/34 routes successfully in 6.5s; all static pages generated without error.

---

## 2. Verified Business Scenarios Trace

| Scenario | Trace Path (FE -> BE -> DB) | Verified Result |
|---|---|---|
| **1. User Authentication** | Clerk Frontend -> `requireAuth` -> `UserModel` | Verified: JIT provisioning reconciles identity and assigns default tenant role. |
| **2. Role-Based Access** | `WorkspaceContext` (`X-Active-Role`) -> `loadUserContextMiddleware` -> `evaluateAuthorization` | Verified: Rejects ambiguous multi-role requests; denies out-of-scope actions. |
| **3. Property Ownership Access** | `propertyRouter` -> `requirePermission` (`owned_property`) -> `PropertyModel` | Verified: Owners cannot view or mutate properties owned by other accounts (anti-probing 404). |
| **4. Property Verification** | `/properties/:id/submit` -> `operationsRouter` -> `PropertyModel.verificationStatus` | Verified: Only unverified properties can be submitted; only Platform Manager/Super Admin can approve. |
| **5. Room & Bed Inventory** | Building -> Floor -> Room -> Bed API -> `BedModel` | Verified: Bed codes unique within room; rent and deposit stored as integer minor units. |
| **6. Enquiry Creation** | Marketplace -> `enquiryRouter` -> `EnquiryModel` | Verified: Student submits inquiry; property owner receives scoped notification. |
| **7. Booking Creation** | Bed Detail -> `bookingRouter` -> `BookingModel` | Verified: Creates booking with `requested` status; emits timeline event to `BookingEventModel`. |
| **8. Overlapping Bed Reservation Prevention** | `BookingService.createBooking` -> date range conflict query | Verified: Overlapping reservation dates for same bed rejected with HTTP 409 `BOOKING_CONFLICT`. |
| **9. Payment Verification** | Tenant claims payment -> Owner reviews receipt -> `PaymentController.verifyPayment` | Verified: Verifying payment updates `Invoice.balanceMinor` and emits `PaymentEventModel`. |
| **10. Tenant Allocation** | Owner converts booking -> `TenantModel` -> `AllocationModel` -> `BedModel` | Verified: Bed marked `occupied`; previous allocations safely ended upon transfer. |
| **11. Invoice Generation** | `/invoices` -> `InvoiceModel` | Verified: Generates invoice with cycle dates, minor unit amounts, and unique invoice numbers. |
| **12. Unauthorized Data Access** | Foreign user ID or foreign property ID requested | Verified: Returns HTTP 404 (hides record existence per SRS §5.3 anti-probing rule). |

---

## 3. Verified Bugs & Defects (Stage 0 Findings)

| Bug ID | Component | Defect Summary | Priority | Status & Resolution (Nov 29, 2026) |
|---|---|---|---|---|
| **BUG-01** | `AdminDashboardService` | Periodic MongoDB aggregation timeout in isolated unit test | **P2** | **RESOLVED**: Aggregation timeout was resolved during connection pool optimization; clean 413/413 passes. |
| **BUG-02** | `frontend/src/middleware.ts` | Next.js 16 Deprecated Middleware Warning | **P3** | **OPEN**: Next.js 16 logs deprecation warning favoring `proxy` file convention. Safe for current dev/prod execution. |
| **BUG-03** | `frontend/src/app/workspace/page.tsx` | Excessive Component Bundle Size (39KB) | **P3** | **OPEN**: Monolithic page containing inline sub-dashboards for all 5 roles. Scheduled for modularization. |

---

## 4. Final Validation Test Execution Addendum (November 29, 2026)

- **Backend Test Run**: `cd backend && npm test` -> **413 passed, 0 failed** (added `rate-limiter.test.ts` & `concurrency-transactions.test.ts`).
- **Frontend Test Run**: `cd frontend && npm test` -> **141 passed, 0 failed**.
- **Frontend Typecheck**: `cd frontend && npm run typecheck` -> **0 errors**.
- **Frontend Build**: `cd frontend && npm run build` -> **34/34 pages compiled successfully**.
- **Combined Test Verification**: **554 tests passing across full stack with zero failures**.
