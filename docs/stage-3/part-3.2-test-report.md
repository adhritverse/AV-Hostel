# AV-Hostel — Stage 3 Part 3.2 Test Report
## Visitors and Attendance Verification

**Date:** 2026-11-29  
**Status:** **PASSED & VERIFIED**  
**Test Suite:** `backend/tests/notices-visitors-attendance-moveout.test.ts` (Sections 2 & 3)

### 1. Test Execution Breakdown

| Component | Scenario / Rule | Result |
|---|---|---|
| **Visitor Management** | Resident registers expected visitor for own room (HTTP 201) | **PASS** |
| | Staff logs direct visitor walk-in check-in (status = checked_in) | **PASS** |
| | Staff updates visitor checkout timestamp `outAt` | **PASS** |
| | Resident cancels expected visitor request (HTTP 200) | **PASS** |
| | Resident rejected when cancelling already checked_in visitor (HTTP 403) | **PASS** |
| | Cross-tenant visitor access blocked with anti-probing HTTP 404 | **PASS** |
| | Out-of-scope property visitor access returns HTTP 404 | **PASS** |
| **Attendance Management** | Staff / Warden marks resident attendance (HTTP 201) | **PASS** |
| | Duplicate prevention via upsert on (propertyId, tenantId, date) | **PASS** |
| | Bulk mark roll call for multiple residents (HTTP 200) | **PASS** |
| | Resident rejected from marking attendance (HTTP 403) | **PASS** |
| | Warden restricted strictly to assigned property scope | **PASS** |
| | Anti-probing HTTP 404 for attendance records of foreign properties | **PASS** |

### 2. Regression Results
- `backend/tests/notices-visitors-attendance-moveout.test.ts`: 15 passed, 0 failed.
- Frontend test suite `tests/notices-visitors-attendance-moveout.test.ts`: Passed.
