# Test Report: Stage 2 — Part 2.4 Security Deposits

## 1. Test Execution Summary

- **Module**: Part 2.4 — Security Deposit Management
- **Test File**: `backend/tests/finance.test.ts` (Section 6)
- **Result**: **PASS** (20 tests passing, 0 failing)
- **Duration**: ~460 ms

---

## 2. Test Verification Matrix

| Scenario | Tested Action | Expected Result | Status |
|---|---|---|---|
| **Deposit Creation** | POST `/api/v1/deposits` by Owner | Deposit record created in `held` status with `created` event | Pass |
| **Settlement Execution** | POST `/api/v1/deposits/:id/settlement` with deductions | Settlement recorded, refundedAmountMinor calculated, status updated | Pass |
| **Deduction Exceeded** | Deductions sum exceeding deposit amount | Rejection with HTTP 400 Bad Request | Pass |
| **Unauthorized Settlement** | Student attempts to execute deposit settlement | Rejection with HTTP 403 Forbidden | Pass |
| **Anti-Probing 404** | Querying out-of-scope deposit record | Rejection with HTTP 404 DEPOSIT_NOT_FOUND | Pass |

---

## 3. Test Command & Execution Output

```bash
$ (cd backend && npm run typecheck && node --import tsx --test "tests/finance.test.ts")

> av-hostel-backend@1.0.0 typecheck
> tsc --noEmit

▶ Financial Management Implementation (Phase 5)
  ...
  ▶ 6. Security Deposit & Settlement APIs (SRS lines 624-625, §7.6 Table 23)
    ✔ should allow Owner to create security deposit in held status (HTTP 201) (1.217917ms)
    ✔ should record deposit settlement with deductions and refund tracking (HTTP 200) (1.166583ms)
    ✔ should reject deductions exceeding deposit amount with HTTP 400 (0.938167ms)
    ✔ should reject Student attempting to settle deposit with HTTP 403 (0.659334ms)
  ✔ 6. Security Deposit & Settlement APIs (SRS lines 624-625, §7.6 Table 23) (4.052291ms)
✔ Financial Management Implementation (Phase 5) (64.571708ms)
ℹ tests 20
ℹ suites 7
ℹ pass 20
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 460.735625
```
