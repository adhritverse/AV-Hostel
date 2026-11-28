# Stage 2 — Part 2.1: Tenant Management

## 1. Overview & Objectives

Part 2.1 formalizes the comprehensive tenant lifecycle in AV-Hostel. It bridges confirmed student bookings, room/bed inventory, and operational stays into durable, secure tenant records with strict scope and access control.

### Core Objectives:
- **Eligible Booking Activation**: Secure creation of tenant records directly from eligible, confirmed bookings.
- **Occupancy Integrity**: Prevention of duplicate active tenant records for the same booking or occupancy stay.
- **Move-in & Move-out Tracking**: Durable storage of `moveInDate`, `expectedMoveOutDate`, and `actualMoveOutDate`.
- **Role & Scope Enforcement**:
  - `hostel_owner`: Access restricted strictly to owned properties.
  - `property_manager_warden`: Access restricted strictly to assigned properties (`assigned_property` scope).
  - `platform_manager`: Scoped to assigned geographic cities.
  - `student_tenant`: Scoped to own record only (`own_record`).
  - `super_admin`: System-wide audit and oversight.
- **KYC & PII Protection**: Masking and strict authorization on identity proof documents, phone numbers, and emergency contact details.
- **Audit & Anti-Probing**: Out-of-scope queries return HTTP 404 (Anti-probing ID mitigation per SRS §5.3). Soft-delete (`isDeleted`) preserves historical occupancy data.

---

## 2. Tenant Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> pending: Created from confirmed booking (Awaiting move-in/check-in)
    [*] --> active: Direct active onboarding by Owner/Warden
    pending --> active: Checked in / Bed allocated
    active --> inactive: Temporarily suspended / Stay on hold
    inactive --> active: Re-activated
    active --> moved_out: Completed checkout & settlement
    moved_out --> [*]: Historic record preserved (Immutable)
```

---

## 3. Data Model Architecture

The `Tenant` model in `backend/src/database/models/tenants/Tenant.ts` implements:
- `userId`: Optional reference to authenticated Student `User`.
- `propertyId`: Strict reference to `Property`.
- `bookingId`: Unique reference to originating `Booking`.
- `profileSnapshot`: Immutable snapshot of `fullName`, `email`, `phone`, `idProofType`, `idProofNumber`.
- `emergencyContact`: Contact information for parents/guardians.
- `moveInDate`: ISO date representing tenant arrival.
- `expectedMoveOutDate`: Contracted or expected stay termination date.
- `actualMoveOutDate`: Recorded date upon checkout completion.
- `status`: `'active' | 'inactive' | 'pending' | 'moved_out'`.
- `isDeleted`: Soft deletion flag preserving occupancy audit trails.

### Compound Indexes:
- `{ propertyId: 1, status: 1 }`
- `{ propertyId: 1, createdAt: -1 }`
- `{ userId: 1, propertyId: 1 }`
- `{ propertyId: 1, bookingId: 1 }` (Unique, sparse)

---

## 4. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `POST` | `/api/v1/tenants` | Onboard tenant / activate from confirmed booking | `tenant_allocation:manage` |
| `GET` | `/api/v1/tenants` | List tenants with pagination, filters, and search | Scoped by role (`student_tenant`, `hostel_owner`, `property_manager_warden`, etc.) |
| `GET` | `/api/v1/tenants/:id` | Get tenant details, stay dates, and active allocation | Role scope; anti-probing 404 for out-of-scope |
| `PATCH` | `/api/v1/tenants/:id` | Update profile, stay dates, emergency contact, or status | Scoped owner/warden; student restricted from status & stay date edits |
| `POST` | `/api/v1/tenants/:id/documents/upload-auth` | Generate signed Cloudinary authorization for tenant KYC | Scoped tenant or authorized manager |

---

## 5. Security & Verification

1. **Role Enforcement**:
   - Students cannot modify tenant status or move-in/move-out dates (HTTP 403 `FORBIDDEN`).
   - Cross-property tenant queries return HTTP 404 `TENANT_NOT_FOUND` to prevent ID enumeration.
2. **Duplicate Prevention**:
   - Duplicate creation for the same booking is blocked with HTTP 409 `DUPLICATE_TENANT`.
3. **Data Integrity**:
   - Validation ensures email format, ISO 8601 stay date strings, and 24-character hexadecimal ObjectId representations.
