# Stage 2 — Part 2.2: Check-In, Check-Out & Bed Allocation

## 1. Overview & Objectives

Part 2.2 implements the complete physical and operational occupancy lifecycle for AV-Hostel residents. It links confirmed student bookings and registered tenants to durable room and bed allocations, coordinates status changes across inventory and lifecycle models, and records immutable audit trails.

### Core Objectives:
- **Eligible Check-in**: Restrict bed allocation and check-in to eligible, confirmed bookings and authorized tenants.
- **Durable Bed Allocation**: Record `startDate`, `endDate`, `checkInAt`, notes, and actor metadata in `AllocationModel`.
- **Bed Occupancy Synchronization**: Atomically transition bed state to `occupied` on check-in and back to `available` upon checkout.
- **Double-Allocation Prevention**: Prevent multiple active allocations for the same bed or the same tenant concurrently.
- **Controlled Check-out**: Capture `checkOutAt` timestamps, inspection/checkout notes, update tenant state to `moved_out` and booking state to `completed`.
- **Durable Transfer & History**: Support bed reassignment while preserving historical allocation links via `previousAllocationId`.
- **Audit Logging**: Record `tenant.checkin_allocation` and `tenant.checkout` audit events.

---

## 2. Check-In & Check-Out Lifecycle State Machine

```mermaid
flowchart TD
    A["Confirmed Booking & Tenant Record"] -->|Check-in Action (POST /allocations)| B["Bed Allocation Created (active)"]
    B --> C["Bed Status -> occupied"]
    B --> D["Tenant Status -> active & moveInDate Set"]
    B --> E["Booking Status -> checked_in"]
    B -->|Bed Transfer (POST /allocations/:id/transfer)| F["Old Allocation -> transferred; New Allocation -> active"]
    B -->|Check-out Action (POST /allocations/:id/end)| G["Allocation -> completed & checkOutAt Set"]
    G --> H["Bed Status -> available"]
    G --> I["Tenant Status -> moved_out & actualMoveOutDate Set"]
    G --> J["Booking Status -> completed"]
```

---

## 3. Concurrency, Consistency & Transactions

- **MongoDB Transactions**: Allocation operations run in MongoDB sessions via `withTransaction` where replica sets are active.
- **Concurrency Guards**:
  - `AllocationModel.findOne({ bedId, status: 'active' })`: Blocks duplicate bed assignment with HTTP 409 `BED_ALREADY_ALLOCATED`.
  - `AllocationModel.findOne({ tenantId, status: 'active' })`: Blocks tenant double assignment with HTTP 409 `TENANT_ALREADY_ALLOCATED`.
- **Bed Availability Validation**: Rejects beds with `maintenance` or `blocked` status with HTTP 400 `BED_UNAVAILABLE`.

---

## 4. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `POST` | `/api/v1/allocations` | Check-in tenant & allocate bed | `tenant_allocation:manage` |
| `POST` | `/api/v1/allocations/:id/transfer` | Reassign bed preserving history | `tenant_allocation:manage` |
| `POST` | `/api/v1/allocations/:id/end` | Perform checkout & release bed | `tenant_allocation:manage` |
| `GET` | `/api/v1/allocations` | Query allocations with role scope | Scoped (`student_tenant`, `hostel_owner`, `property_manager_warden`, etc.) |
| `GET` | `/api/v1/allocations/:id` | View allocation details & history | Scoped; anti-probing 404 for out-of-scope |
