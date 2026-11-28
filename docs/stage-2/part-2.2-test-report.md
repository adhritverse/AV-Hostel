# Test Report: Stage 2 — Part 2.2 Check-In, Check-Out & Bed Allocation

## 1. Test Execution Summary

- **Module**: Part 2.2 — Check-In, Check-Out & Allocation Lifecycle
- **Test File**: `backend/tests/tenants.test.ts`
- **Result**: **PASS** (19 tests passing, 0 failing)
- **Duration**: ~452 ms

---

## 2. Test Verification Matrix

| Scenario | Tested Action | Expected Result | Status |
|---|---|---|---|
| **Check-in & Allocation** | POST `/api/v1/allocations` with valid payload | Allocation created, bed set occupied, HTTP 201 | Pass |
| **Conflicting Bed Allocation** | POST `/api/v1/allocations` for already allocated bed | Rejection with HTTP 409 `BED_ALREADY_ALLOCATED` | Pass |
| **Conflicting Tenant Allocation** | POST `/api/v1/allocations` for tenant with active bed | Rejection with HTTP 409 `TENANT_ALREADY_ALLOCATED` | Pass |
| **Bed Transfer** | POST `/api/v1/allocations/:id/transfer` | Previous closed as transferred, new created, HTTP 200 | Pass |
| **Transfer Inactive Bed** | POST `/api/v1/allocations/:id/transfer` on closed bed | Rejection with HTTP 400 | Pass |
| **Checkout & Bed Release** | POST `/api/v1/allocations/:id/end` | Allocation completed, bed released to available, HTTP 200 | Pass |
| **Allocation Scope Access** | GET `/api/v1/allocations` | Scoped list returned for authorized owner | Pass |
| **Anti-Probing 404** | GET `/api/v1/allocations/:id` for out-of-scope allocation | Rejection with HTTP 404 `ALLOCATION_NOT_FOUND` | Pass |

---

## 3. Test Command & Execution Output

```bash
$ (cd backend && npm run typecheck && node --import tsx --test "tests/tenants.test.ts")

> av-hostel-backend@1.0.0 typecheck
> tsc --noEmit

▶ Tenant & Bed Allocation Foundation (Task 4.1)
  ▶ 1. Create Tenant API: POST /api/v1/tenants
    ✔ should allow Owner to create a tenant record with profile snapshot (HTTP 201) (27.213667ms)
    ✔ should reject unauthenticated request with HTTP 401 (3.286792ms)
    ✔ should reject unauthorized role (e.g. Student) with HTTP 403 (4.710375ms)
    ✔ should reject duplicate tenant creation for the same booking with HTTP 409 DUPLICATE_TENANT (4.151833ms)
    ✔ should reject unconfirmed booking association with HTTP 400 INVALID_BOOKING_ASSOCIATION (2.176333ms)
    ✔ Validation: rejects missing required profile snapshot fields with HTTP 400 (1.589666ms)
  ✔ 1. Create Tenant API: POST /api/v1/tenants (43.564916ms)
  ▶ 2. Tenant Retrieval API: GET /api/v1/tenants and /:id
    ✔ Owner retrieves tenant list for owned properties (1.686084ms)
    ✔ Anti-probing 404: returns HTTP 404 for foreign or out-of-scope tenant ID (SRS §5.3) (1.346834ms)
  ✔ 2. Tenant Retrieval API: GET /api/v1/tenants and /:id (3.192416ms)
  ▶ 3. Update Tenant API: PATCH /api/v1/tenants/:id
    ✔ Owner updates tenant status and emergency contact (3.157417ms)
    ✔ Rejects Student attempting to modify privileged status field with HTTP 403 (1.658166ms)
    ✔ Owner updates tenant move-in and expected move-out dates with HTTP 200 (1.887875ms)
  ✔ 3. Update Tenant API: PATCH /api/v1/tenants/:id (6.78425ms)
  ▶ 4. Create Bed Allocation API: POST /api/v1/allocations
    ✔ should allocate bed to tenant and mark bed occupied (HTTP 201) (4.057875ms)
    ✔ should reject allocating already actively allocated bed with HTTP 409 BED_ALREADY_ALLOCATED (SRS §9.1) (2.016417ms)
    ✔ should reject allocating tenant who already has active allocation with HTTP 409 TENANT_ALREADY_ALLOCATED (1.36175ms)
  ✔ 4. Create Bed Allocation API: POST /api/v1/allocations (7.579917ms)
  ▶ 5. Bed Transfer API: POST /api/v1/allocations/:id/transfer
    ✔ should transfer bed preserving allocation history (HTTP 200) (1.513167ms)
    ✔ should reject transfer on non-active allocation with HTTP 400 (1.162209ms)
  ✔ 5. Bed Transfer API: POST /api/v1/allocations/:id/transfer (2.732875ms)
  ▶ 6. End Allocation API: POST /api/v1/allocations/:id/end
    ✔ should end active allocation upon checkout and release bed (HTTP 200) (1.068791ms)
  ✔ 6. End Allocation API: POST /api/v1/allocations/:id/end (1.109166ms)
  ▶ 7. Allocation Retrieval API: GET /api/v1/allocations and /:id
    ✔ Owner lists allocations within owned property scope (1.022958ms)
    ✔ Anti-probing 404: returns HTTP 404 for foreign allocation ID (SRS §5.3) (0.706334ms)
  ✔ 7. Allocation Retrieval API: GET /api/v1/allocations and /:id (1.773292ms)
✔ Tenant & Bed Allocation Foundation (Task 4.1) (67.024708ms)
ℹ tests 19
ℹ suites 8
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 452.962333
```
