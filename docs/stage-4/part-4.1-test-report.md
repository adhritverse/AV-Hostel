# AV-Hostel Stage 4.1: Test Report

## 1. Test Execution Summary

- **Backend Test Suite**:
  - Total tests: 487 passing (0 failed).
  - Test suites: 160 suites passing.
  - Duration: ~14.2s.
  - Coverage: Complete coverage of analytics overview, role isolation, metric catalog, date validation, and report exports.
- **Frontend Test Suite**:
  - Total tests: 147 passing (0 failed).
  - Test suites: 59 suites passing.
  - Duration: ~0.5s.
  - Coverage: API client request parameter mapping, header attachment, and UI data contracts.
- **Backend Typecheck**:
  - `tsc --noEmit`: Passed with 0 errors.
- **Frontend Production Build**:
  - `next build`: 38 routes compiled successfully.

## 2. Dedicated Analytics Test Suite (`backend/tests/analytics.test.ts`)

| Test Case | Scenario | Expected | Result |
| :--- | :--- | :--- | :--- |
| **Catalog Retrieval** | Authenticated call to `/api/v1/analytics/catalog` | HTTP 200 with 8 metric definitions | Pass |
| **Unauthenticated Catalog** | Anonymous call to `/api/v1/analytics/catalog` | HTTP 401 Unauthorized | Pass |
| **Super Admin Overview** | Super Admin queries `/api/v1/analytics/overview` | HTTP 200 with platform-wide properties, beds, monetization, and city performance | Pass |
| **Platform Manager Overview** | Platform Manager queries `/api/v1/analytics/overview` | HTTP 200 with city-isolated properties, demand, and operations | Pass |
| **Hostel Owner Overview** | Hostel Owner queries `/api/v1/analytics/overview` | HTTP 200 with portfolio occupancy, verified NOI, collections, and expenses | Pass |
| **Warden Overview** | Warden queries `/api/v1/analytics/overview` | HTTP 200 with attendance, visitors, housekeeping; financial models strictly omitted | Pass |
| **Student Overview** | Student queries `/api/v1/analytics/overview` | HTTP 200 with personal stay info, invoice/deposit balance, and zero peer data | Pass |
| **Date Range Validation** | Query with `startDate > endDate` | HTTP 400 Validation Error | Pass |
| **Date Format Validation** | Query with malformed date strings | HTTP 400 Validation Error | Pass |
| **Owner Report Download** | Owner downloads rent collection CSV report | HTTP 200 with `text/csv` stream and invoice data | Pass |
| **Warden Financial Export Guard** | Warden attempts to download rent collection report | HTTP 403 Forbidden | Pass |
| **Owner Platform Export Guard**| Owner attempts to download platform subscriptions & commissions report | HTTP 403 Forbidden | Pass |
