# Stage 2 — Part 2.3: Rent Invoices & Payment Tracking

## 1. Overview & Objectives

Part 2.3 delivers complete financial integrity for rent invoicing, payment collection, claim verification, and payment reversals within AV-Hostel.

### Core Objectives:
- **Integer Minor-Unit Accounting**: All currency amounts are strictly stored in integer minor units (paise/cents, INR) to eliminate floating-point precision hazards.
- **Invoice Lifecycle Management**: `draft` → `issued` → `partially_paid` → `paid` / `overdue` / `void`.
- **Payment Verification**: Mandatory approval or rejection workflows for offline/manual payments (Cash, UPI, Bank Transfer, Cheque) with uploaded proofs.
- **Overpayment Protection**: Automatic calculation of `balanceMinor`; explicit rejection if any payment exceeds the invoice balance.
- **Audit-Compliant Reversals**: Reversals require an authorized actor, mandatory reason, and append-only payment events; zero destructive deletions.
- **Role & Scope Boundaries**:
  - `hostel_owner`: Manage invoices and payments for owned properties.
  - `property_manager_warden`: Limited to assigned properties.
  - `student_tenant`: View own invoices/payments and submit manual payment claims.

---

## 2. Financial Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> draft: Owner creates invoice
    draft --> issued: Issued by Owner
    draft --> void: Cancelled before issue
    issued --> partially_paid: Partial verified payment
    issued --> paid: Fully paid
    issued --> overdue: Due date passed with balance > 0
    partially_paid --> paid: Balance reaches 0
    partially_paid --> overdue: Due date passed with balance > 0
    issued --> void: Voided with reason (No active payments)
    paid --> partially_paid: Payment reversed with reason
```

---

## 3. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `POST` | `/api/v1/invoices` | Generate new rent invoice with line items | `finance_invoice:manage` |
| `GET` | `/api/v1/invoices` | List invoices with status/date filtering and scope | `finance_invoice:view` |
| `GET` | `/api/v1/invoices/:id` | View invoice detail with line items and balance | `finance_invoice:view` |
| `PATCH` | `/api/v1/invoices/:id` | Update draft invoice parameters | `finance_invoice:manage` |
| `POST` | `/api/v1/invoices/:id/issue` | Transition draft invoice to issued | `finance_invoice:manage` |
| `POST` | `/api/v1/invoices/:id/void` | Void invoice with mandatory reason | `finance_invoice:manage` |
| `POST` | `/api/v1/invoices/:id/payments/manual` | Submit payment claim against invoice | `finance_payment:view` |
| `GET` | `/api/v1/payments` | List payments within role scope | `finance_payment:view` |
| `GET` | `/api/v1/payments/:id` | Get payment detail and event timeline | `finance_payment:view` |
| `POST` | `/api/v1/manual-payments/:id/verify` | Verify or reject payment claim | `finance_payment:verify` |
| `POST` | `/api/v1/manual-payments/:id/reverse` | Reverse verified payment with reason | `finance_payment:verify` |

---

## 4. Policy Clarifications & Deferred Rules

- **Taxes and GST**: Not calculated automatically at Stage 2; line items accept explicit pre-calculated fee components.
- **Late Fees & Interest**: No automatic penalties are added unless provided as a specific line item by an authorized hostel owner.
