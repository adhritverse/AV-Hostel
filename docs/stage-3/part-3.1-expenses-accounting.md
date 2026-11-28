# AV-Hostel — Stage 3 Part 3.1: Expenses and Accounting

## 1. Overview & Architectural Scope
Part 3.1 implements property-level operational expense recording, categorization, receipt attachment, approval workflows, verified reversal audit trails, and operating cash-flow summaries (Net Operating Income) built on top of AV-Hostel's financial models.

## 2. Financial Architecture & Rules
- **Integer Minor Units**: All monetary amounts are recorded and processed strictly in integer minor units (paise for INR). Floating-point arithmetic is forbidden.
- **Categorization**: 12 operational categories (`maintenance_repairs`, `utilities_electricity`, `utilities_water`, `utilities_internet`, `staff_salary`, `food_groceries`, `cleaning_supplies`, `property_tax_insurance`, `marketing_commission`, `waste_management`, `security`, `other`).
- **Accounting Periods**: Explicit `YYYY-MM` periods matching Indian fiscal and monthly operational cycles.
- **Verification & Reversals**:
  - `Hostel Owner` and `Super Admin` can directly verify or reject expenses.
  - Verified expenses cannot be arbitrarily edited or deleted. Corrections must go through explicit reversals with required justification reasons.
  - Every modification and reversal writes an immutable event into `AuditLogModel`.

## 3. Data Models & API Endpoints
### Model: `ExpenseModel`
- `propertyId`: ObjectId ref to Property.
- `title`, `category`, `description`: Details.
- `amountMinor`: Positive integer paise.
- `currency`: 'INR'.
- `expenseDate`: Date.
- `accountingPeriod`: 'YYYY-MM'.
- `vendorName`, `vendorContact`, `vendorGst`: Payee details.
- `paymentMode`: `cash` | `bank_transfer` | `upi` | `cheque` | `card` | `other`.
- `referenceNumber`: Transaction / cheque reference.
- `receipts`: Array of `{ url, publicId, filename, contentType, fileSize }`.
- `status`: `draft` | `pending_verification` | `verified` | `rejected` | `reversed`.
- `recordedBy`, `verifiedBy`, `verifiedAt`, `reversalReason`, `reversedAt`.

### Endpoints
- `POST /api/v1/expenses`: Record an expense.
- `GET /api/v1/expenses`: Query expenses with filters (propertyId, category, status, accountingPeriod, date range) and pagination.
- `GET /api/v1/expenses/:id`: Retrieve single expense with property context.
- `PATCH /api/v1/expenses/:id/verify`: Verify or reject expense (Owner/Super Admin).
- `POST /api/v1/expenses/:id/reverse`: Reverse verified expense with audit logging.
- `GET /api/v1/expenses/summary`: Property financial summary (verified income, verified expenses, Net Operating Income, security deposits held, category breakdown).

## 4. Frontend Workspace
- Screen: `/workspace/finance/expenses`
- Integrated link from `/workspace/finance` tabs navigation.
- Real-time financial summary KPI cards: Verified Income, Verified Expenses, Net Operating Income, Security Deposits Held.
- Filtering by property, category, status, and period.
- Modals for Recording Expense (with receipt URL, vendor, category, mode) and Reversing Expense (with mandatory justification).

## 5. Security & Authorization
- Enforces property scopes (`owned_property`, `assigned_property`, `platform_all`).
- Anti-probing 404 for out-of-scope properties.
- Rejects Student / Tenant users with HTTP 403 Forbidden.
