# AV-Hostel: Backend API Integration & Permission Matrix (Phase L)

**Document Version:** 1.0.0  
**Generated On:** 2026-11-29  
**Specification Reference:** SRS v1.1 (§2, §4, §5, §7)

---

## 1. Role Authority Scopes & Boundary Controls

The AV-Hostel platform enforces 5 strict security boundary scopes across all API endpoints:

| Scope | Key | Authoritative Role | Data Boundary Rule |
|---|---|---|---|
| **Platform All** | `platform_all` | `super_admin` | Global platform visibility; full tenant, owner, property, and audit ledger authority. |
| **Assigned City** | `assigned_city` | `platform_manager` | Municipal jurisdiction limited strictly to assigned city IDs in `activeWorkspace.scopeIds`. |
| **Owned Property** | `owned_property` | `hostel_owner` | Commercial scope restricted exclusively to properties owned by the authenticated owner ID. |
| **Assigned Property** | `assigned_property` | `property_manager_warden` | Operational scope restricted strictly to hostels assigned to the staff/warden user. |
| **Own Record** | `own_record` | `student_tenant` | Personal scope restricted to records linked to `req.auth.userId` (bookings, payments, complaints). |

---

## 2. Integrated API Endpoints by Role

### 2.1 Super Admin (`platform_all`)
- `GET /api/v1/admin/dashboard` — Live system KPIs and actionable pending queues.
- `GET /api/v1/admin/users` & `PATCH /api/v1/admin/users/:id/status` — User governance and suspension.
- `GET /api/v1/admin/platform-managers` & `POST /api/v1/admin/platform-managers` — PM delegation and city assignment.
- `GET /api/v1/admin/owner-kyc` & `POST /api/v1/admin/owner-kyc/:id/review` — Owner verification audit.
- `GET /api/v1/admin/system/health` & `GET /api/v1/admin/system/metrics` — Health diagnostics (read-only).
- `GET /api/v1/monetization/subscriptions` & `GET /api/v1/monetization/commissions` — Monetization ledger.

### 2.2 Platform Manager (`assigned_city`)
- `GET /api/v1/operations/dashboard` (`role=platform_manager`) — Municipal telemetry and property metrics.
- `GET /api/v1/operations/verifications/queue` — Submitted hostel inspection queue.
- `POST /api/v1/operations/verifications/:id/review` — Property verification approve/reject actions.
- `GET /api/v1/analytics/overview` — City-level booking conversion and occupancy telemetry.

### 2.3 Hostel Owner (`owned_property`)
- `GET /api/v1/owner/profile` & `PATCH /api/v1/owner/profile` — Commercial entity registration.
- `GET /api/v1/owner/onboarding/status` — Onboarding readiness checklist.
- `GET /api/v1/properties` & `POST /api/v1/properties` — Hostel portfolio management.
- `POST /api/v1/properties/:id/submit` & `POST /api/v1/properties/:id/publish` — Verification lifecycle transitions.
- `GET/POST /api/v1/inventory/buildings`, `floors`, `rooms`, `beds` — Bed-level hierarchical setup.
- `GET /api/v1/bookings` — Inbound booking requests and status confirmation.

### 2.4 Property Manager / Warden (`assigned_property`)
- `GET /api/v1/operations/dashboard` (`role=property_manager_warden`) — Day-to-day residence operations metrics.
- `GET/POST /api/v1/attendance` — Daily resident roll-call logs and records.
- `GET/POST /api/v1/visitors` — Visitor passes, security logging, and check-ins/check-outs.
- `GET/POST /api/v1/operations/complaints` — Resident issue ticketing and status triage.
- `GET/POST /api/v1/operations/services/tasks` — Housekeeping checklists and laundry dispatch.

### 2.5 Student / Tenant (`own_record`)
- `GET /api/v1/analytics/overview` — Active stay status, lifetime invoiced/paid amounts, and dues.
- `GET /api/v1/marketplace/search` & `GET /api/v1/marketplace/properties/:slug` — Hostel discovery.
- `GET/POST /api/v1/bookings` — Personal booking requests and status tracking.
- `GET/POST /api/v1/operations/complaints` — Lodging personal room/bed maintenance issues.
- `GET/POST /api/v1/visitors` — Requesting visitor passes for hostel access.
- `GET /api/v1/documents` — Identity verification and tenancy documents.
