# AV Hostel — Stage 0: Functional Gap Analysis (Part 0.6)

**Document Reference**: `docs/stage-0/08-functional-gap-analysis.md`  
**System**: AV Hostel Functional Coverage vs Functional Blueprint  
**Auditor**: Senior Functional Architect & Product Lead  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Methodology & Classification Criteria

Every expected feature from `AV_Hostel_Complete_User_Journeys_and_Role_Mapping.docx` is evaluated against actual code artifacts across the frontend (`frontend/src`), backend (`backend/src`), and database models (`backend/src/database/models`).

Statuses assigned:
- **IMPLEMENTED**: Verified working end to end (UI + API + DB + Tests).
- **PARTIALLY IMPLEMENTED**: Some functionality exists, but parts of the workflow or integrations are missing.
- **UI ONLY**: Screen or visual component exists, but backend API or persistent storage is missing.
- **API ONLY**: Backend endpoints exist, but frontend screen integration is missing.
- **NOT IMPLEMENTED**: No meaningful implementation found in the repository.

---

## 2. Module-by-Module Journey Gap Analysis

### 2.1 Journey A — AV Platform Super Admin
| Blueprint Requirement | Status | Evidence & Notes |
|---|---|---|
| Platform Overview & KPIs | **IMPLEMENTED** | `GET /api/v1/admin/dashboard`, `frontend/src/app/workspace/metrics/page.tsx` |
| Platform User Management | **IMPLEMENTED** | `GET/PATCH /api/v1/admin/users`, `frontend/src/app/workspace/users/page.tsx` |
| Platform Manager Accounts & City Scope | **IMPLEMENTED** | `POST/PATCH /api/v1/admin/platform-managers`, `frontend/src/app/workspace/platform-managers/page.tsx` |
| Owner Verification Review Queue | **IMPLEMENTED** | `GET /api/v1/owner/onboarding/queue`, `frontend/src/app/workspace/owner-kyc/page.tsx` |
| Property Verification Override | **IMPLEMENTED** | `POST /api/v1/operations/properties/:id/decide`, `frontend/src/app/workspace/verifications/page.tsx` |
| Global Audit Trail Inspection | **IMPLEMENTED** | `GET /api/v1/audit-logs`, `frontend/src/app/workspace/audit/page.tsx` |
| Global Support Tickets | **IMPLEMENTED** | `GET/PATCH /api/v1/support-tickets`, `frontend/src/app/workspace/support/page.tsx` |
| Subscription Plans & Commission Config | **NOT IMPLEMENTED** | Models and UI for subscription tier configuration and marketplace commission rates do not exist. |

### 2.2 Journey B — Platform Manager / Sub-Super Admin
| Blueprint Requirement | Status | Evidence & Notes |
|---|---|---|
| Assigned City Operations Dashboard | **IMPLEMENTED** | City scope isolation enforced in `loadUserContextMiddleware`, `city-scope.utils.ts` |
| Owner Onboarding Queue (City Scoped)| **IMPLEMENTED** | `GET /api/v1/owner/onboarding/queue` filtered by manager city |
| Property Verification (City Scoped) | **IMPLEMENTED** | `GET /api/v1/operations/verification-queue`, approve/reject actions |
| Dispute & Escalation Support | **IMPLEMENTED** | Support tickets filtered by assigned operational scope |

### 2.3 Journey C — Hostel Owner
| Blueprint Requirement | Status | Evidence & Notes |
|---|---|---|
| Owner Profile & Business KYC | **IMPLEMENTED** | `OwnerProfileModel`, document upload via Cloudinary, `owner-kyc/page.tsx` |
| Property Setup & Listing Builder | **IMPLEMENTED** | `properties/new/page.tsx`, `properties/[propertyId]/edit/page.tsx`, media management |
| Physical Inventory (Building/Floor/Room/Bed) | **IMPLEMENTED** | 4-tier hierarchy CRUD, minor-units rent/deposit, bed status controls |
| Enquiry & Visit Management | **IMPLEMENTED** | View leads, respond, schedule visit, mark outcome |
| Booking Acceptance & Rejection | **IMPLEMENTED** | Accept/reject pending booking requests with reason, timeline logging |
| Tenant Directory & Bed Allocation | **IMPLEMENTED** | Profile snapshot, assign bed, transfer bed, check-out |
| Agreement & Document Tracking | **IMPLEMENTED** | Agreement generator, signed PDF upload, private presigned download URLs |
| Invoicing & Offline Payment Claims | **IMPLEMENTED** | Monthly rent invoices, verify offline payment claims, reversals, receipts |
| Security Deposit Management | **IMPLEMENTED** | Track deposits, record deductions with damage reasons, partial/full refunds |
| Operational Notices | **IMPLEMENTED** | Publish notices with expiration and priority |
| Complaints & Maintenance Tasks | **IMPLEMENTED** | Receive complaints, dispatch maintenance tasks, record contractor costs |
| SaaS Subscription Billing & Upgrade | **NOT IMPLEMENTED** | Plan selection, online subscription checkout, and invoice history missing. |
| General Property Operational Expenses | **PARTIALLY IMPLEMENTED** | Only maintenance repair costs are captured; utility and food expense ledger missing. |

### 2.4 Journey D — Student / Tenant
| Blueprint Requirement | Status | Evidence & Notes |
|---|---|---|
| Public Discovery & Advanced Filters | **IMPLEMENTED** | `/marketplace`, city/locality/budget/sharing filters, verified badge |
| Property Details & Bed Availability | **IMPLEMENTED** | `/marketplace/[slug]`, room cards, available beds, image carousel |
| Saved Properties (Favorites) | **IMPLEMENTED** | Save/unsave properties, `/workspace/saved/page.tsx` |
| Submit Enquiry | **IMPLEMENTED** | Modal lead form, enquiry tracking in workspace |
| Schedule Property Visit | **IMPLEMENTED** | In-person or virtual visit scheduling, date/time slot picker |
| Booking Request Submission | **IMPLEMENTED** | Select bed, date range, submit request, idempotency check |
| Live Payment Gateway (Razorpay) | **UI ONLY** | UI shows checkout summary; live gateway SDK not integrated. Payment flows route via offline claim. |
| Resident Stay Dashboard | **IMPLEMENTED** | View allocated room/bed, agreement, property details |
| Rent Invoices & Payment Receipts | **IMPLEMENTED** | View invoices, submit payment reference/receipt screenshot, download receipts |
| File Complaints & Satisfaction Rating| **IMPLEMENTED** | Category, description, photo attachment, reopen/resolve, star rating |
| Visitor Gate Pass Registration | **IMPLEMENTED** | Register visitors, purpose, expected entry/exit |
| Move-Out Notice & Settlement View | **IMPLEMENTED** | Submit notice date, view settlement dues and deposit refund status |
| Verified Stay Review & Ratings | **PARTIALLY IMPLEMENTED** | Resident satisfaction captured on complaints; public marketplace review submission UI missing. |

### 2.5 Journey E — Property Manager / Warden
| Blueprint Requirement | Status | Evidence & Notes |
|---|---|---|
| Property Operations Dashboard | **IMPLEMENTED** | Scoped to assigned property via `assigned_property` scope |
| Roll Call Attendance Sheet | **IMPLEMENTED** | Single & bulk attendance marking (`present`, `absent`, `leave`), date filter |
| Visitor Gate Pass Check-in / Out | **IMPLEMENTED** | Record gate check-in and checkout timestamps |
| Complaint Dispatch & Verification | **IMPLEMENTED** | Update complaint work details, verify resolution |
| Bed Allocation & Check-in Execution | **IMPLEMENTED** | Execute check-in and bed transfer on-site |
| Food & Meal Count Management | **NOT IMPLEMENTED** | Daily food/mess count tracking mentioned in blueprint not implemented. |

---

## 4. Final Validation Addendum (November 29, 2026)

Following the Stage 0 Final Validation Audit:
1. **STAB-01 (API Rate Limiting)**: Fully implemented and verified. Public marketplace discovery, enquiries, visit requests, and booking requests now have active rate limiting and test coverage.
2. **STAB-02 (Atomic Transactions)**: Fully implemented and verified. Booking creation and bed allocation services are wrapped in `withTransaction` snapshot isolation, preventing race conditions.
3. **P2/P3 Scope Clarity**: Confirmed that Payment Gateway (Razorpay), Background Jobs (Redis/BullMQ), and Subscriptions remain designated for Stage 1. No premature code changes were introduced.
4. **Build & Test Parity**: Full stack tests verified at 413 backend tests passing (100%) and 141 frontend tests passing (100%), with clean TypeScript check and Next.js production build.
