# Stage 1 Part 1.6: Enquiries, Visits, Bookings & Payments Implementation

## 1. Executive Summary

Stage 1 Part 1.6 completes the conversion funnel and transaction lifecycle of the AV-Hostel platform:
**Discovery → Search → Property Details → Enquiry / Visit Request → Select Bed → Atomic Reservation & Booking Request → Owner Approval → Invoicing & Minor-Unit Payment Verification → Booking Confirmation → Bed Occupancy Allocation**.

Every transaction operates on authoritative bed inventory entities, enforcing atomic concurrency rules to prevent double-booking, anti-probing 404 security barriers, audit trails, and strict role/scope isolation (`super_admin`, `platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`).

---

## 2. Enquiries Lifecycle (SRS §4.5, Table 22)

- **Student Actions**:
  - `POST /api/v1/enquiries`: Create an enquiry for any active, verified marketplace property with a message and preferred move-in date.
  - `GET /api/v1/enquiries`: Retrieve personal enquiries (`own_record` scope).
  - `GET /api/v1/enquiries/:id`: Retrieve single enquiry with anti-probing 404 security.
- **Owner / Warden Actions**:
  - `GET /api/v1/enquiries`: List enquiries scoped strictly to owned (`owned_property`) or assigned (`assigned_property`) properties.
  - `PATCH /api/v1/enquiries/:id`: Respond to enquiries and advance status according to the state machine:
    `new` → `contacted` → `visit_scheduled` → `visited` → `converted` / `closed`.
- **Security & Scope Isolation**:
  - Enquiries targeting draft, unverified, or foreign properties are rejected with `404 NOT_FOUND`.
  - Cross-student enquiry access is strictly prevented.

---

## 3. Property Visits Lifecycle (SRS §4.5, Table 22)

- **Student Actions**:
  - `POST /api/v1/visits`: Schedule a physical property visit for a requested date and time, optionally linked to an existing enquiry.
  - `GET /api/v1/visits`: View scheduled and completed visits with property details.
- **Owner / Warden Actions**:
  - `GET /api/v1/visits`: View scheduled visits for owned/assigned properties.
  - `PATCH /api/v1/visits/:id`: Accept, reschedule, or cancel visits following permitted status transitions:
    `requested` → `scheduled` → `completed` / `cancelled` / `no_show`.

---

## 4. Bookings & Bed-Level Concurrency Lifecycle (SRS §4.5, Table 10)

### 4.1 Booking Request & Concurrency Architecture
- **Endpoint**: `POST /api/v1/bookings`
- **Atomic Concurrency Guarantee**:
  - Executed within MongoDB transaction session (`withTransaction`).
  - Evaluates bed eligibility: bed must belong to an active, verified property and must currently be `available`.
  - Date overlap check: Confirms there are no existing active bookings for the same bed with overlapping date intervals (`requestedStart < b.requestedEnd && requestedEnd > b.requestedStart`) in statuses `requested`, `accepted`, `confirmed`, or `checked_in`.
  - Rejects overlapping reservations with `HTTP 409 CONFLICT (BOOKING_CONFLICT)`.
  - Prevents race conditions and overselling across concurrent booking requests.

### 4.2 State Machine & Owner Approval
1. `requested`: Student submits booking request.
2. `accepted`: Owner or authorized warden accepts booking.
3. `rejected`: Owner rejects booking with mandatory rejection reason.
4. `confirmed`: Booking confirmed upon successful payment verification.
5. `checked_in`: Tenant arrives and check-in is recorded, linking bed allocation.
6. `completed`: Stay completed upon checkout.
7. `cancelled`: Cancelled by student or owner with audit reason.

### 4.3 Booking Audit Timeline
Every lifecycle transition generates an immutable `BookingEventModel` record capturing:
`bookingId`, `eventType`, `actorId`, `actorRole`, `fromStatus`, `toStatus`, `note`, and `occurredAt`.

---

## 5. Payments & Financial Settlement (SRS §9, Tables 14 & 26)

### 5.1 Minor-Unit Financial Integrity
- All financial balances, invoices, deposits, and payment amounts are represented strictly as **integer minor units** (paise) to prevent IEEE 754 floating-point rounding errors.
- Currency defaults to `INR`.

### 5.2 Manual Payment & Verification Workflow
- **Record Payment**: `POST /api/v1/payments`
  - Records manual payment (Cash, UPI, Bank Transfer, Cheque) against an invoice with reference ID and proof document asset.
  - Prevents overpayment: rejects payments exceeding outstanding invoice balances with `400 OVERPAYMENT`.
  - Emits `PaymentEventModel` audit log.
- **Payment Verification**: `PATCH /api/v1/payments/:id/verify`
  - Authorized owner or financial staff verifies the transaction.
  - Atomically marks the payment `verified` and credits the invoice balance.
  - Automatically transitions invoice to `paid` or `partially_paid`.
- **Payment Reversal**: `PATCH /api/v1/payments/:id/reverse`
  - Reverses fraudulent or returned transactions with audit reason, restoring invoice balance.
- **Payment Gateway Architecture Readiness**:
  - In alignment with the blueprint, live payment gateways (e.g. Razorpay) require production merchant onboarding and webhooks. The provider-adapter architecture is structured to ingest webhook callbacks idempotently via `idempotencyKey` and signature verification.

---

## 6. Frontend Workspace Screens

1. **Bookings Workspace (`/workspace/bookings`)**:
   - Filterable table by booking status (`all`, `requested`, `accepted`, `confirmed`, `cancelled`, `checked_in`).
   - Owner actions: Accept or Reject requests with customized notes.
   - Student actions: Track request status, review booking details, and request cancellation.
2. **Enquiries Workspace (`/workspace/enquiries`)**:
   - Dedicated communication feed for managing incoming leads and prospect queries.
   - Status updates and response composer.
3. **Visits Workspace (`/workspace/visits`)**:
   - Visit calendar and schedule manager for hostel staff and prospective student tenants.
4. **Finance & Invoicing (`/workspace/finance`)**:
   - Invoice tracking, payment recording, and verification workflows.
