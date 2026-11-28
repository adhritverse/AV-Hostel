# AV-Hostel — Stage 3 Part 3.4: Move-Out and Final Settlement

## 1. Overview & Architectural Principles
Part 3.4 implements the full tenancy conclusion and departure lifecycle. The process coordinates:
- Resident departure notice (`MoveOutRequest`).
- Room/bed condition inspection and checklist.
- Review of outstanding rent invoices and fee balances.
- Security deposit final settlement integration (`DepositModel`, `POST /api/v1/deposits/:id/settlement`) with itemized deductions and refund calculations.
- Bed inventory release (`POST /api/v1/allocations/:id/end`), updating bed status to `available` only upon actual checkout completion.
- Complete historical record preservation across tenancy, booking, invoices, payments, and deposits.

## 2. Move-Out State Machine & Transitions
1. **Initiation**:
   - `Student / Tenant` submits departure notice with expected exit date, reason, and bank refund details (`POST /api/v1/move-out-requests`).
   - Duplicate prevention: Only one active move-out request is permitted per tenancy.
2. **Review & Operational Inspection**:
   - Staff / Warden or Owner reviews request (`under_review` → `approved`).
   - Tenant can cancel pending notice (`cancelled`).
3. **Deposit Settlement & Financial Reconciliation**:
   - Authorized actor itemizes any damages/dues as deposit deductions with proof attachments.
   - Calculates remaining refundable balance or forfeiture in integer minor units (paise).
   - Records refund reference (`settlementRef`).
4. **Checkout Completion & Inventory Release**:
   - Owner or Warden marks request `completed` upon physical checkout.
   - Allocation is ended (`POST /api/v1/allocations/:id/end`), updating tenant `status` to `moved_out` and releasing the allocated bed back to `available`.

## 3. Financial Settlement Rules
- Deductions cannot exceed initial deposit amount (`DepositDeductionExceededError`).
- All calculations are processed in integer minor units (paise) with zero floating-point math.
- Complete event trail recorded in `DepositEventModel` and `AuditLogModel`.

## 4. API Endpoints
- `POST /api/v1/move-out-requests`: Submit tenant departure request.
- `GET /api/v1/move-out-requests`: List scoped move-out requests with pagination and status filters.
- `GET /api/v1/move-out-requests/:id`: Retrieve single request with anti-probing 404.
- `PATCH /api/v1/move-out-requests/:id/review`: Staff/Owner review (`approve`, `reject`, `complete`, `cancel`).
- `POST /api/v1/deposits/:id/settlement`: Itemized deduction and refund settlement.
- `POST /api/v1/allocations/:id/end`: Actual checkout execution releasing bed to inventory.

## 5. Frontend Workspace
- Workspace: `/workspace/move-out`
- Departure notice submission with bank details for refunds.
- Owner / Warden approval queue, settlement reference logging, and completion workflows.
