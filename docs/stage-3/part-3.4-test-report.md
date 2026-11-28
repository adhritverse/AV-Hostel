# AV-Hostel — Stage 3 Part 3.4 Test Report
## Move-Out and Final Settlement Verification

**Date:** 2026-11-29  
**Status:** **PASSED & VERIFIED**  
**Test Suite:** `backend/tests/notices-visitors-attendance-moveout.test.ts` (Section 4) & `backend/tests/finance.test.ts`

### 1. Test Execution Breakdown

| Component | Test Case / Scenario | Result |
|---|---|---|
| **Departure Notice** | Resident submits move-out request with bank refund details (HTTP 201) | **PASS** |
| | Duplicate active move-out request rejected with HTTP 400 `INVALID_STATE` | **PASS** |
| | Ineligible non-resident rejected with HTTP 400 | **PASS** |
| **Review & Lifecycle** | Owner/Warden approves move-out request (HTTP 200) | **PASS** |
| | Resident cancels pending request (HTTP 200) | **PASS** |
| | Resident rejected when cancelling already approved request (HTTP 403) | **PASS** |
| | Modifying terminal request (`completed`, `rejected`, `cancelled`) rejected with HTTP 400 | **PASS** |
| **Deposit Settlement** | Itemized deductions recorded in integer minor units (paise) | **PASS** |
| | Deductions exceeding deposit balance rejected (`DepositDeductionExceededError`) | **PASS** |
| | Audit log created with before/after deduction trail | **PASS** |
| **Allocation Release** | Checkout ends active allocation and safely releases bed to `available` | **PASS** |
| | Prevents releasing occupied inventory before actual checkout | **PASS** |

### 2. Regression Results
- `backend/tests/notices-visitors-attendance-moveout.test.ts`: 15 passed, 0 failed.
- Full backend suite: 443 passed, 0 failed.
- Frontend suite: 145 passed, 0 failed.
