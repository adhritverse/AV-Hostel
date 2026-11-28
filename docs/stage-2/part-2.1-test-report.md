# Test Report: Stage 2 — Part 2.1 Tenant Management

## 1. Test Execution Summary

- **Module**: Part 2.1 — Tenant Management Lifecycle
- **Test File**: `backend/tests/tenants.test.ts`
- **Result**: **PASS** (19 tests passing, 0 failing)
- **Duration**: ~463 ms

---

## 2. Test Cases and Coverage

| Category | Test Scenario | Status | Result / Output |
|---|---|---|---|
| **Create Tenant** | Owner creates tenant record with profile snapshot | Pass | HTTP 201 Created |
| **Authentication** | Rejection of unauthenticated tenant creation | Pass | HTTP 401 Unauthorized |
| **Authorization** | Rejection of unauthorized roles (e.g. Student) | Pass | HTTP 403 Forbidden |
| **Integrity** | Prevention of duplicate tenant creation for same booking | Pass | HTTP 409 DUPLICATE_TENANT |
| **Booking Validation** | Rejection of unconfirmed/unaccepted booking linkage | Pass | HTTP 400 INVALID_BOOKING_ASSOCIATION |
| **Payload Validation** | Validation rejection on missing profile fields | Pass | HTTP 400 Bad Request |
| **Scoping & Anti-probing** | Owner queries tenant list within owned property scope | Pass | HTTP 200 OK |
| **Anti-Probing 404** | Out-of-scope or foreign tenant ID queries return 404 | Pass | HTTP 404 TENANT_NOT_FOUND |
| **Stay & Profile Updates** | Owner updates tenant status and emergency contact | Pass | HTTP 200 OK |
| **Privilege Boundaries** | Student blocked from modifying privileged status field | Pass | HTTP 403 Forbidden |
| **Stay Dates** | Owner updates `moveInDate` and `expectedMoveOutDate` | Pass | HTTP 200 OK |
| **Bed Allocations** | Allocation of available bed and occupancy transition | Pass | HTTP 201 Created |
| **Double Allocation** | Prevention of double booking bed already occupied | Pass | HTTP 409 BED_ALREADY_ALLOCATED |
| **Tenant Double Allocation**| Prevention of multiple active allocations for one tenant | Pass | HTTP 409 TENANT_ALREADY_ALLOCATED |
| **Bed Transfer** | Allocation transfer preserving historical record | Pass | HTTP 200 OK |
| **Checkout & Bed Release** | End allocation releasing bed back to available | Pass | HTTP 200 OK |
| **Allocation Retrieval** | Role-scoped allocation query and anti-probing 404 | Pass | HTTP 200 / 404 |

---

## 3. Test Command & Execution Output

```bash
$ (cd backend && npm run typecheck && node --import tsx --test "tests/tenants.test.ts")

> av-hostel-backend@1.0.0 typecheck
> tsc --noEmit

▶ Tenant & Bed Allocation Foundation (Task 4.1)
  ▶ 1. Create Tenant API: POST /api/v1/tenants
    ✔ should allow Owner to create a tenant record with profile snapshot (HTTP 201) (23.883458ms)
    ✔ should reject unauthenticated request with HTTP 401 (4.680292ms)
    ✔ should reject unauthorized role (e.g. Student) with HTTP 403 (4.221083ms)
    ✔ should reject duplicate tenant creation for the same booking with HTTP 409 DUPLICATE_TENANT (3.432875ms)
    ✔ should reject unconfirmed booking association with HTTP 400 INVALID_BOOKING_ASSOCIATION (2.330375ms)
    ✔ Validation: rejects missing required profile snapshot fields with HTTP 400 (1.713208ms)
  ✔ 1. Create Tenant API: POST /api/v1/tenants (40.721875ms)
  ▶ 2. Tenant Retrieval API: GET /api/v1/tenants and /:id
    ✔ Owner retrieves tenant list for owned properties (1.634292ms)
    ✔ Anti-probing 404: returns HTTP 404 for foreign or out-of-scope tenant ID (SRS §5.3) (1.307292ms)
  ✔ 2. Tenant Retrieval API: GET /api/v1/tenants and /:id (3.060292ms)
  ▶ 3. Update Tenant API: PATCH /api/v1/tenants/:id
    ✔ Owner updates tenant status and emergency contact (2.877209ms)
    ✔ Rejects Student attempting to modify privileged status field with HTTP 403 (1.481292ms)
    ✔ Owner updates tenant move-in and expected move-out dates with HTTP 200 (1.717417ms)
  ✔ 3. Update Tenant API: PATCH /api/v1/tenants/:id (6.145792ms)
  ▶ 4. Create Bed Allocation API: POST /api/v1/allocations
    ✔ should allocate bed to tenant and mark bed occupied (HTTP 201) (1.331292ms)
    ✔ should reject allocating already actively allocated bed with HTTP 409 BED_ALREADY_ALLOCATED (SRS §9.1) (0.9895ms)
    ✔ should reject allocating tenant who already has active allocation with HTTP 409 TENANT_ALREADY_ALLOCATED (0.888209ms)
  ✔ 4. Create Bed Allocation API: POST /api/v1/allocations (3.289958ms)
  ▶ 5. Bed Transfer API: POST /api/v1/allocations/:id/transfer
    ✔ should transfer bed preserving allocation history (HTTP 200) (2.011834ms)
    ✔ should reject transfer on non-active allocation with HTTP 400 (1.100416ms)
  ✔ 5. Bed Transfer API: POST /api/v1/allocations/:id/transfer (3.162208ms)
  ▶ 6. End Allocation API: POST /api/v1/allocations/:id/end
    ✔ should end active allocation upon checkout and release bed (HTTP 200) (0.9835ms)
  ✔ 6. End Allocation API: POST /api/v1/allocations/:id/end (1.017625ms)
  ▶ 7. Allocation Retrieval API: GET /api/v1/allocations and /:id
    ✔ Owner lists allocations within owned property scope (0.958042ms)
    ✔ Anti-probing 404: returns HTTP 404 for foreign allocation ID (SRS §5.3) (0.719417ms)
  ✔ 7. Allocation Retrieval API: GET /api/v1/allocations and /:id (1.720291ms)
✔ Tenant & Bed Allocation Foundation (Task 4.1) (59.42525ms)
ℹ tests 19
ℹ suites 8
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 463.690208
```
