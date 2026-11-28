# AV-Hostel — Stage 3 Part 3.5: Subscriptions and Commissions

## 1. Overview & Platform Monetization Architecture
Part 3.5 implements the multi-tenant monetization foundation for AV-Hostel:
1. **Subscription Plans**: Configurable tiers for property owners (`monthly`, `quarterly`, `annual`) with property/bed capacity limits, pricing in integer minor units (paise), feature flags, and trial support.
2. **Subscriptions Lifecycle**:
   - Statuses: `trial`, `active`, `past_due`, `expired`, `cancelled`.
   - Start, renewal, and expiry timestamps.
   - Plan upgrades/downgrades with immutable change history.
   - Non-destructive expiry: Expiry restricts active operational creation without deleting historical property, tenant, booking, invoice, or financial records.
3. **Commissions Engine**:
   - Booking commission calculation via basis points (`commissionRateBasisPoints`, e.g. 500 = 5.00%) avoiding floating-point rounding errors.
   - Single-commission integrity: Unique index on `bookingId` prevents duplicate commission creation.
   - Status transitions: `pending` → `payable` → `paid` / `reversed` with payout references and auditable change logs.

## 2. Data Models
- `SubscriptionPlanModel`: Plan code, pricing (paise), billing cycle, capacity quotas (`maxProperties`, `maxBeds`), and feature sets.
- `SubscriptionModel`: Owner subscription tracking, active periods, auto-renew, and audit history.
- `CommissionModel`: Booking commission records, rate in basis points, minor unit amounts, payout dates, and reversal tracking.

## 3. API Endpoints
- `POST /api/v1/monetization/plans`: Create subscription plan (Super Admin).
- `GET /api/v1/monetization/plans`: List public/active plans.
- `POST /api/v1/monetization/subscriptions`: Assign subscription to owner.
- `GET /api/v1/monetization/subscriptions`: List subscriptions (Owner / Super Admin).
- `PATCH /api/v1/monetization/subscriptions/:id/plan`: Upgrade or switch subscription plan.
- `POST /api/v1/monetization/commissions/calculate`: Calculate booking commission.
- `PATCH /api/v1/monetization/commissions/:id/status`: Update payout status (Super Admin).
- `GET /api/v1/monetization/commissions`: List commissions with pagination and filters.

## 4. Frontend Workspaces
- Workspace: `/workspace/finance/monetization`
- Tabbed layout: Plan catalog, Active owner subscriptions, Platform commission ledger.
