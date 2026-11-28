# Stage 4 Part 4.1: Metric Correctness Report

## 1. Metric Audit & Verification Matrix

Every authoritative metric implementation in `AnalyticsService` was cross-checked against `METRIC_CATALOG` (`metric-catalog.ts`) and SRS specifications:

| Metric Name | Authoritative Formula | Implementation Verification Status | Notes & Protections |
| :--- | :--- | :--- | :--- |
| **Bed Occupancy Rate** | `(Occupied Beds ÷ Active Rentable Beds) × 100` | **VERIFIED** | Active rentable beds strictly equals `occupied + available`. Maintenance-locked and blocked beds are excluded from the denominator. |
| **Verified Rent Collection** | `SUM(ManualPayment.amountMinor)` WHERE `status == 'verified'` | **VERIFIED** | Strictly isolates payments with status `verified`. Excludes unverified (`submitted`, `pending`), `rejected`, and `reversed` payments. |
| **Rent Collection Rate** | `(Verified Collection Minor ÷ Total Invoiced Minor) × 100` | **VERIFIED** | Voided and draft invoices excluded (`status: { $nin: ['draft', 'void'] }`). Overdue balance remains accurately tracked under `balanceMinor`. |
| **Verified Operating Expenses** | `SUM(Expense.amountMinor)` WHERE `status == 'verified'` | **VERIFIED** | Only verified expenses are tallied into total operating expense. Pending and draft expenses are isolated as `unverifiedExpensesMinor`. |
| **Net Operating Income (NOI)** | `Verified Collections Minor - Verified Expenses Minor` | **VERIFIED** | Clarified in notice that NOI reflects verified operational cash flow; it is not presented as an audited accounting GAAP profit figure. |
| **Security Deposit Liability** | `SUM(amountMinor - totalDeductionsMinor - refundedAmountMinor)` | **VERIFIED** | Properly accounts for held balance, deductions, and refunds across active and settled deposits. |
| **Booking Conversion Rate** | `(Confirmed Bookings ÷ Total Leads) × 100` | **VERIFIED** | Total leads consistently defined as `enquiriesCount + visitsScheduled`. Confirmed bookings include confirmed and checked-in statuses. |
| **Platform Subscription & Commission Volume** | `SUM(Commission.amountMinor)` grouped by status + plan breakdown | **VERIFIED** | Strictly partitions `paid`, `pending`, `payable`, and `reversed` amounts in integer paise minor units. |

## 2. Financial Precision & Minor Units Standards

- All currency amounts are represented and calculated exclusively in integer minor units (paise) to eliminate IEEE 754 floating-point rounding errors.
- Collection rates and occupancy rates are rounded to two decimal places (`Math.round(rate * 10000) / 100`).
- Warden analytics views strictly exclude all financial properties (`financials` is `undefined`), maintaining complete operational segregation.
