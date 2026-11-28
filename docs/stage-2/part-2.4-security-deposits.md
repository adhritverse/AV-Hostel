# Stage 2 — Part 2.4: Security Deposit Management

## 1. Overview & Objectives

Part 2.4 formalizes the complete lifecycle of resident security deposits within AV-Hostel. It ensures traceable collection, audit-logged deductions with mandatory reasons and evidence asset attachments, and transparent settlement / refund records.

### Core Objectives:
- **Durable Linkage**: Link deposits to `tenantId`, `propertyId`, and optionally `allocationId`, `agreementId`, or `bookingId`.
- **Integer Minor-Unit Integrity**: Stored exclusively in integer minor units (paise/cents, INR) to guarantee arithmetic accuracy.
- **Deduction Controls**: Each deduction records a unique `deductionId`, `reason`, `amountMinor`, optional `evidenceAssetId`, timestamp, and authorized recording actor.
- **Refund & Settlement Calculation**: Over-deduction is blocked (`totalDeductionsMinor <= amountMinor`). Status transitions to `refunded` (zero deductions), `partially_refunded` (some deductions), or `forfeited` (100% deductions).
- **Audit Logging**: Append-only `DepositEvent` timeline tracking every lifecycle transition.
- **Scope Protection**:
  - `hostel_owner`: Manage and settle deposits for owned properties.
  - `property_manager_warden`: Limited to assigned property scope.
  - `student_tenant`: Read-only view of own deposit history; strictly forbidden from settling deposits.

---

## 2. Security Deposit Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> held: Deposit recorded upon move-in/agreement
    held --> refunded: Full refund (Deductions = 0)
    held --> partially_refunded: Partial refund (0 < Deductions < Deposit)
    held --> forfeited: Full forfeiture (Deductions = Deposit)
    refunded --> [*]: Settlement final (Preserved)
    partially_refunded --> [*]: Settlement final (Preserved)
    forfeited --> [*]: Settlement final (Preserved)
```

---

## 3. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `POST` | `/api/v1/deposits` | Record security deposit collection in held status | `finance_deposit:manage` |
| `GET` | `/api/v1/deposits` | List deposits within role scope with pagination/filters | `finance_deposit:view` |
| `GET` | `/api/v1/deposits/:id` | View deposit details, deduction history & event timeline | `finance_deposit:view` |
| `POST` | `/api/v1/deposits/:id/settlement` | Record deductions and execute refund/settlement | `finance_deposit:manage` |

---

## 4. Policy Clarifications & Deferred Rules

- **Statutory Refund Deadlines**: State-specific statutory turnaround windows (e.g. 7 or 14 business days) are not hardcoded at Stage 2; settlements are processed immediately upon inspection and recording by the owner.
- **Damage Valuation Matrices**: Specific deductions require manual entry with reasons and photo evidence assets rather than automated fixed penalty calculations.
