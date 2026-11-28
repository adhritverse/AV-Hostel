# AV Hostel — Stage 0: API, Validation & Security Audit (Part 0.4)

**Document Reference**: `docs/stage-0/05-api-security-audit.md`  
**System**: AV Hostel API Security Architecture  
**Auditor**: Application Security Auditor & Senior Penetration Tester  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. API Inventory & Surface Area Overview

The backend exposes over 85 distinct REST API endpoints composed under the `/api/v1` namespace.

### Route Breakdown by Domain:
1. `/api/v1/health`: Public system & database health probe.
2. `/api/v1/auth/protected`: Verification endpoint for authenticated JWT tokens.
3. `/api/v1/me`: Current user profile, workspace listing, role switching, push token registration.
4. `/api/v1/admin`: Super Admin user directory, account suspension/reactivation, Platform Manager delegation, platform KPIs.
5. `/api/v1/operations`: Property verification review queue, approve, reject, changes requested.
6. `/api/v1/owner`: Owner profile creation, KYC document submission, owner onboarding queue.
7. `/api/v1/properties`: Property CRUD, slug lookup, media attachment, verification submission, publishing.
8. `/api/v1/properties/:id/buildings|floors|rooms|beds`: Hierarchical inventory management.
9. `/api/v1/marketplace`: Public discovery search, filters (city, locality, gender, sharing, amenities, budget), property detail.
10. `/api/v1/saved-properties`: Student favorites list, add, remove.
11. `/api/v1/enquiries`: Student lead submissions, property enquiries, status updates.
12. `/api/v1/visits`: Schedule in-person or virtual property visits, reschedule, mark completed/cancelled.
13. `/api/v1/bookings`: Booking request submission, owner acceptance/rejection, cancellation, confirmation.
14. `/api/v1/tenants`: Tenant profile creation, status updates, document attachments.
15. `/api/v1/allocations`: Bed allocation assignment, bed transfers, checkout bed release.
16. `/api/v1/agreements`: Tenancy agreement generation, digital document attachment, termination.
17. `/api/v1/uploads`: Presigned Cloudinary upload signatures for tamper-proof direct uploads.
18. `/api/v1/files`: Secure presigned download URLs for private tenant documents and KYC records.
19. `/api/v1/invoices`: Monthly rent invoice generation, issuance, overdue tracking, cancellation.
20. `/api/v1/payments`: Offline payment claim submission, owner verification, reversal.
21. `/api/v1/deposits`: Security deposit tracking, deductions, partial/full refunds, forfeiture.
22. `/api/v1/complaints`: Resident complaint creation, priority assignment, status transitions, satisfaction ratings.
23. `/api/v1/maintenance-tasks`: Maintenance dispatch, contractor assignment, repair cost recording.
24. `/api/v1/notices`: Property notices and community bulletins.
25. `/api/v1/visitors`: Visitor pass requests, gate check-in, checkout timestamp recording.
26. `/api/v1/attendance`: Roll call attendance marking (single and bulk date sheet).
27. `/api/v1/move-out-requests`: Move-out notice submission, room inspection, settlement calculation, checkout.
28. `/api/v1/notifications`: In-app notification feeds, mark-as-read, unread badge counter.
29. `/api/v1/support-tickets`: Platform escalation ticketing system.
30. `/api/v1/audit-logs`: Immutable historical audit logs query API.

---

## 2. Security Controls & Defensive Measures Audit

### 2.1 Input Validation with Zod
- **Validation Middleware**: `validate({ body, query, params })` in `backend/src/middleware/validate.ts`.
- **Enforcement**: Every single endpoint validates route parameters (e.g. `z.string().regex(/^[0-9a-fA-F]{24}$/)` for MongoDB ObjectIds), query string filters, and JSON request bodies.
- **Type Coercion & Trimming**: Trims string inputs, strips unwhitelisted fields, and coerces numeric filters (`limit`, `page`).

### 2.2 Security Headers & CORS
- **Helmet**: Configured in `app.ts` with cross-origin resource policy.
- **CORS Configuration**: Dynamic origin evaluation with whitelist support (`http://localhost:3000`, `config.allowedOrigins`), credentials support, and explicit preflight cache (`maxAge: 86400`).

### 2.3 File Upload Security & Presigned Signatures
- **Cloudinary Architecture**: Backend does not accept raw multipart file payloads into server memory, eliminating buffer overflow, zip-bomb, and malicious script execution vectors.
- **Presigned Upload Signature**: `POST /api/v1/uploads/signature` computes HMAC-SHA1 signatures using private API secrets on the server. Clients upload directly to Cloudinary.
- **Authenticated Private Asset Delivery**: Private KYC and tenant agreements are stored with private Cloudinary access modes. Clients must query `/api/v1/files/:assetId/access` or `/api/v1/agreements/:id/document-access` where ownership and permissions are verified before generating a short-lived signed download URL.

---

## 3. Vulnerability & Security Findings Matrix

| Finding ID | Title | Severity | Impact | Status / Evidence | Recommended Remediation |
|---|---|---|---|---|---|
| **SEC-01** | **Missing API Rate Limiting** | **Medium** | Brute force or API resource exhaustion on public endpoints (`/api/v1/marketplace`, `/api/v1/enquiries`, `/api/v1/bookings`). | **RESOLVED (Nov 29, 2026)**: Implemented in `backend/src/middleware/rateLimiter.ts` using `express-rate-limit`. Standard headers attached, `trust proxy: 1` enabled, and tested in `tests/rate-limiter.test.ts`. | Closed. |
| **SEC-02** | **Potential Concurrency Race in Booking Creation** | **Medium** | Overlapping bookings could theoretically be created under high-concurrency burst before index is consulted. | **RESOLVED (Nov 29, 2026)**: Implemented atomic transactions with snapshot isolation via `withTransaction` in `backend/src/database/transaction.ts`. Applied to `BookingService.createBooking` and `AllocationService.createAllocation`. Verified with race condition tests in `tests/concurrency-transactions.test.ts`. | Closed. |
| **SEC-03** | **Webhook Signatures Not Implemented for Payments** | **Low** (MVP) | No payment gateway webhook endpoints exist yet. Manual payments are verified via staff UI. | **OPEN (Stage 1 Scope)**: Payment flow currently relies on manual payment receipt upload and owner approval. | Implement HMAC signature verification (e.g. `crypto.createHmac('sha256', secret)`) when Razorpay webhooks are integrated in Stage 1. |
| **SEC-04** | **Next.js Deprecated Middleware File Convention** | **Low** | Build warning during Next.js production build (`proxy` convention recommended for Next.js 16+). | **OPEN (P3 Cleanup)**: Next.js 16 recommends `proxy` file convention over `middleware.ts`. | Run Next.js codemod during Stage 1 maintenance. |
| **SEC-05** | **Sensitive Data Leakage in Responses** | **Resolved / Verified Clean** | Passwords, tokens, and internal keys must not leak. | Verified: `UserModel` has no password field (Clerk handles credentials). User sanitization removes private claims. | Continuous regression testing via `tests/admin.test.ts`. |

---

## 4. Production Readiness Assessment

- **Injection Safety**: 100% Mongoose ODM parameterization; no raw `$where` or JavaScript evaluation functions used.
- **Cross-Site Scripting (XSS)**: Handled via React 19 JSX escaping and strict Zod schema string sanitization.
- **Cross-Site Request Forgery (CSRF)**: Express API is consumed as a stateless REST service with `Authorization: Bearer <JWT>` headers; browser cookies are not used for ambient API authentication, mitigating traditional browser CSRF.
- **Rate Limiting & DoS Defense**: Actively enforced across marketplace browsing (120 req/min), lead generation (15 req/10m), booking requests (10 req/10m), and general authenticated APIs (300 req/min).

---

## 5. Final Stage 0 Validation Addendum (November 29, 2026)

- **Audit Gate Action**: Re-validated all API routes and security controls.
- **Verified Code Additions**:
  - `backend/src/middleware/rateLimiter.ts`: Active rate limiting with standard RFC headers and AV-Hostel standard JSON error envelope (`RATE_LIMIT_EXCEEDED`).
  - `backend/src/database/transaction.ts`: ACID transaction wrapper handling replica-set transactions and standalone fallbacks gracefully.
  - Test suites `rate-limiter.test.ts` and `concurrency-transactions.test.ts` added and passing cleanly.
