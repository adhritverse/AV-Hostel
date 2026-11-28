# AV-Hostel — Stage 3 Part 3.2: Visitors and Attendance

## 1. Scope & Objective
Part 3.2 establishes secure, privacy-preserving visitor logging and tenant attendance tracking for occupied properties. The system strictly honors role scopes (`assigned_property` for Wardens, `owned_property` for Owners, `own_record` for Students) with zero unwarranted surveillance or location tracking.

## 2. Visitor Management Architecture
- **Visitor Registration**:
  - Resident (`Student / Tenant`) can log an expected visitor for their own active tenancy.
  - Staff / Warden / Owner can directly check in visitors upon physical arrival.
- **State Machine**:
  - `expected` → `checked_in` → `checked_out`
  - Resident can transition `expected` → `cancelled` (only for their own requests).
  - Staff / Warden can record check-out time `outAt` and status `checked_out`.
- **Privacy & Scope Protections**:
  - Anti-probing HTTP 404 for visitors outside caller's authorized property scope.
  - Residents can only see visitors linked to their own tenancy record.
  - Private contact details are protected from cross-tenant visibility.

## 3. Attendance Management Architecture
- **Attendance Records**:
  - Uniquely keyed and upserted per `(propertyId, tenantId, date)` preventing duplicate entries for the same attendance period.
  - Statuses: `present`, `absent`, `leave`, `on_leave`, `late`.
  - Authorized actors: Staff / Warden (scoped to assigned properties), Owner, Super Admin.
  - Residents cannot self-mark attendance (returns HTTP 403 Forbidden).
- **Bulk Attendance Recording**:
  - Supports high-throughput daily roll calls via `POST /api/v1/attendance/bulk`.
  - Transaction-safe per-property batch recording.

## 4. API Endpoints
- `POST /api/v1/visitors`: Register expected visitor or log walk-in check-in.
- `GET /api/v1/visitors`: List scoped visitors with pagination, status, and date filters.
- `GET /api/v1/visitors/:id`: Retrieve single visitor details (with anti-probing 404).
- `PATCH /api/v1/visitors/:id`: Update status (check-in, check-out, cancel).
- `POST /api/v1/attendance`: Mark individual tenant attendance.
- `POST /api/v1/attendance/bulk`: Bulk roll call attendance for assigned property.
- `GET /api/v1/attendance`: List attendance history filtered by date, property, and status.
- `GET /api/v1/attendance/:id`: Retrieve individual attendance record.

## 5. Frontend Workspaces
- Visitors Workspace: `/workspace/visitors`
  - Real-time visitor log, check-in / check-out modal, approval controls.
- Attendance Workspace: `/workspace/attendance`
  - Daily roll call view, individual status toggles, date-based filtering, bulk mark support.
