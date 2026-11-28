# Stage 3 Commission Calculation Audit

## 1. Context & Architectural Audit

The platform monetization service (`src/modules/finance/services/monetization.service.ts`) includes commission calculations on confirmed bookings:

```typescript
// monetization.service.ts line 215-224
const bed = await BedModel.findById(booking.bedId);
if (!bed) {
  throw new MonetizationError('Bed associated with booking not found', 404);
}

const bookingAmountMinor = bed.rentAmountMinor;
const commissionRateBasisPoints = dto.commissionRateBasisPoints ?? plan.commissionRateBasisPoints ?? 500;
const commissionAmountMinor = Math.round((bookingAmountMinor * commissionRateBasisPoints) / 10000);
```

---

## 2. Findings & Ambiguities

### Finding A: Lack of Booking Financial Snapshot
- The `Booking` domain model (`src/database/models/bookings/Booking.ts`) does **not** persist a `totalAmountMinor` or contractual agreed-upon rent field.
- The model records `bedId`, `requestedStart`, `requestedEnd`, and status fields, but leaves the financial terms uncaptured at the booking level.

### Finding B: Rent Amount Mutability & Basis Vulnerability
- Because the calculation relies on `BedModel.findById(booking.bedId).rentAmountMinor` at the moment `calculateBookingCommission` is called:
  1. If an owner modifies the bed's rent after a booking is confirmed but before the commission is calculated, the commission basis reflects the *new* bed price, not the price agreed upon at the time of booking.
  2. Once the `Commission` record is created, its `bookingAmountMinor` and `commissionAmountMinor` are frozen in the `CommissionModel`. Changing bed rent *after* commission calculation does not mutate existing commission records.

### Finding C: Booking Duration Exclusion (Single Month vs Total Contract Value)
- `booking.requestedStart` and `booking.requestedEnd` define the reservation window (which may be 3 months, 6 months, or 1 academic year).
- However, `BedModel.rentAmountMinor` represents a **single month's base rent**.
- The current calculation treats one month's rent as the entire commercial basis, regardless of contract duration. It is commercially ambiguous whether the platform commission was intended as:
  - A one-time onboarding fee equal to \(X\%\) of the first month's rent, OR
  - \(X\%\) of the total contract value across the entire stay duration.

### Finding D: Discounts, Net vs Gross, and Cancellations
- The current implementation does not factor promo codes, seasonal discounts, or advance booking deductions.
- Cancellation and refund scenarios do not automatically trigger commission clawbacks or reversals; the platform admin must manually execute status updates to `reversed`.

---

## 3. Verified Correct Safeguards

1. **Duplicate Commission Prevention**:
   - `CommissionModel` enforces a strict unique index on `bookingId`:
     ```typescript
     bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true }
     ```
   - Attempting to calculate commission a second time for the same booking triggers a 409 conflict, preventing double-billing.

2. **Integer Arithmetic & Minor Units**:
   - All monetary amounts are integers in paise (`Math.round(...)`), eliminating floating-point IEEE-754 precision errors.

3. **Platform Administrator Authorization**:
   - Calculating commission requires `FINANCE_PAYMENT_VERIFY`.
   - Modifying commission payout status (`pending` → `payable` → `paid` / `reversed`) requires `PLATFORM_SETTINGS_MANAGE`.

---

## 4. Commercial Recommendations (Stage 4 Backlog)

1. **Introduce Booking Financial Snapshot**: Add `contractRentAmountMinor` and `totalContractDurationMonths` to `BookingModel` at reservation confirmation.
2. **Clarify Commercial Model**: Define whether platform commission basis is:
   - \( \text{Basis} = \text{Monthly Rent} \times \text{Duration (months)} \), OR
   - \( \text{Basis} = \text{First Month Placement Fee} \).
3. **Do Not Alter Without Commercial Sign-Off**: In accordance with the Stage 3 scope directive, no speculative pricing formula changes were introduced.
