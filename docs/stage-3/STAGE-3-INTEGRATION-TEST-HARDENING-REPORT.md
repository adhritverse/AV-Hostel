# Stage 3 Integration Test Hardening Report

## Overview

The previous version of `backend/tests/stage-3-cross-module-integration.test.ts` contained 6 test cases that only performed local arithmetic, array operations, and in-memory Map lookups. No controllers, API routes, authentication/permission middleware, or application services were invoked.

This file was replaced with 29 real HTTP-dispatch integration tests that mount the production `apiRouter`, dispatch requests via Node's native `fetch` against a live local server port (`server.listen(0)`), and assert the full HTTP lifecycle.

---

## Hardened Integration Test Matrix

All 29 tests execute against `app.use('/api/v1', apiRouter)` and verify:

### 1. Tenant Move-Out & Departure Lifecycle (`/api/v1/move-out-requests`)
1. **Submission**: `POST /move-out-requests` by `STUDENT_TENANT` with ISO datetime and refund bank details → HTTP 201 with `{ status: 'submitted' }`.
2. **Review & Approval**: `PATCH /move-out-requests/:id/review` by `HOSTEL_OWNER` with action `approve` → HTTP 200 with `{ status: 'approved' }`.
3. **Terminal State Guard**: Review on an already-completed move-out request throws `InvalidMoveOutStateError` → HTTP 400 (`INVALID_STATE`).
4. **Unauthorized Review Guard**: Service-level assertion rejecting unauthorized roles throws `UnauthorizedMoveOutActionError` → HTTP 403.

### 2. Financial Expenses & Net Operating Income (`/api/v1/expenses`)
5. **Expense Recording**: `POST /expenses` by `HOSTEL_OWNER` with minor paise unit integer amounts (`amountMinor: 1250000`, ₹12,500.00) → HTTP 201.
6. **Expense Verification**: `PATCH /expenses/:id/verify` by `HOSTEL_OWNER` → HTTP 200 with `{ status: 'verified' }`.
7. **Expense Reversal**: `POST /expenses/:id/reverse` with structured `reversalReason` → HTTP 200 with `{ status: 'reversed' }`.
8. **Invalid Reversal State**: Reversing a pending (unverified) expense throws `InvalidExpenseStateError` → HTTP 400 (`INVALID_STATE`).
9. **Financial Summary**: `GET /expenses/summary?propertyId=...` → HTTP 200 with verified integer paise totals (`totalExpensesMinor: 1600000`).
10. **RBAC Guard**: `STUDENT_TENANT` (lacking `FINANCE_INVOICE_MANAGE`) attempting `PATCH /expenses/:id/verify` is blocked by route permission middleware → HTTP 403.

### 3. Property Services (`/api/v1/services`)
11. **Housekeeping Scheduling**: `POST /services/housekeeping` by `HOSTEL_OWNER` → HTTP 201 with `{ status: 'scheduled' }`.
12. **Housekeeping In-Progress**: `PATCH /services/housekeeping/:id` → HTTP 200 with `{ status: 'in_progress' }`.
13. **Housekeeping Completion**: `PATCH /services/housekeeping/:id` → HTTP 200 with `{ status: 'completed' }`.
14. **Food Configuration**: `PUT /services/food-config/:propertyId` by `HOSTEL_OWNER` with integer minor units (`monthlyPlanCostMinor: 450000`, ₹4,500.00) → HTTP 200.
15. **Laundry Request Creation**: `POST /services/laundry` by `STUDENT_TENANT` with `totalClothCount: 5` → HTTP 201 with `{ status: 'received' }`.
16. **Laundry Status Update**: `PATCH /services/laundry/:id` by `HOSTEL_OWNER` → HTTP 200 with `{ status: 'delivered' }` (validates fixed route).
17. **Regression Guard**: `PATCH /services/laundry/:id/status` (old frontend route) returns HTTP 404.

### 4. Visitor Management & Attendance (`/api/v1/visitors`, `/api/v1/attendance`)
18. **Visitor Check-In**: `POST /visitors` by `STUDENT_TENANT` → HTTP 201 with `inAt` timestamp and `{ status: 'checked_in' }`.
19. **Visitor Check-Out**: `PATCH /visitors/:id` by `HOSTEL_OWNER` → HTTP 200 with `outAt` timestamp and `{ status: 'checked_out' }`.
20. **Duplicate Attendance Conflict**: `POST /attendance` encountering a MongoDB unique index collision (code 11000) → HTTP 409/400.

### 5. Monetization, Commissions & Subscriptions (`/api/v1/monetization`)
21. **Commission Calculation**: `POST /commissions/calculate` by `SUPER_ADMIN` with integer basis points (`rateBps: 750`) → HTTP 201 with exact integer paise output (`112500` paise = ₹1,125.00).
22. **Duplicate Commission Prevention**: Duplicate commission for the same `bookingId` throws `MonetizationError(409)` → HTTP 409.
23. **Commission Status Permission Guard**: `HOSTEL_OWNER` lacking `PLATFORM_SETTINGS_MANAGE` attempting `PATCH /commissions/:id/status` → HTTP 403.
24. **Subscription Plan Change**: `PATCH /subscriptions/:id/plan` by `HOSTEL_OWNER` → HTTP 200 (validates fixed HTTP method).
25. **Regression Guard**: `PUT /subscriptions/:id/plan` (old frontend method) returns HTTP 404.

### 6. Cross-Property RBAC & Security Boundaries
26. **Unauthenticated Reject**: Request without `req.auth` → HTTP 401.
27. **Expense Verification Block**: `STUDENT_TENANT` → HTTP 403.
28. **Commission Status Block**: `STUDENT_TENANT` → HTTP 403.
29. **Commission Calculation Block**: `STUDENT_TENANT` → HTTP 403.

---

## Architectural Limitation Note

The test environment does not bundle `mongodb-memory-server` or an ephemeral MongoDB container. Consequently:
- All integration tests stub at the application service boundary (`Service.method = async (...) => ...`) and restore original handlers in `finally` blocks.
- Database schema constraints, index uniqueness (`bookingId`, `attendance` compound index), and ACID multi-document transactions are verified by module unit tests that connect to a configured database instance when available.
