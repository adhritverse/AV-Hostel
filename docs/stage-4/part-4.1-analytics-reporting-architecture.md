# AV-Hostel Stage 4.1: Analytics, Reporting & Business Intelligence Architecture

## 1. Architectural Overview

The Stage 4.1 Analytics, Reporting and Business Intelligence Foundation establishes a unified, auditable, and scope-enforced analytics engine across AV-Hostel. It operates across the 5 authoritative system roles:
- **Super Admin** (`super_admin`): Platform-wide governance, portfolio analytics, SaaS monetisation, and municipal performance.
- **Platform Manager** (`platform_manager`): Assigned-city telemetry, verification pipelines, city inventory, and municipal operational metrics.
- **Hostel Owner** (`hostel_owner`): Owned-property scope, bed occupancy, verified rent collection, verified operating expenses, Net Operating Income (NOI), and service operations.
- **Property Manager / Warden** (`property_manager_warden`): Assigned-property scope, operational occupancy, daily attendance, visitor tracking, and housekeeping/laundry workflows without exposing restricted financial data.
- **Student / Tenant** (`student_tenant`): Own-record scope only, billing summary, payment reconciliation, deposit status, and personal stay activity.

## 2. Core Design Principles

1. **Strict Backend Scope Enforcement**: All analytics calculations and export filters resolve permissions and authority scopes on the backend (`platform_all`, `assigned_city`, `owned_property`, `assigned_property`, `own_record`). Frontend filtering is never relied upon for tenant or property isolation.
2. **Integer Minor Units (Paise)**: Financial values (collections, invoices, expenses, deposits, commissions) are aggregated and returned as integer minor units (`amountMinor` in paise) to eliminate floating-point rounding inaccuracies.
3. **Verified vs Unverified Separation**:
   - Invoices in `draft` or `void` status are excluded from collection totals.
   - Payments submitted by tenants are tracked as unverified until verified by property owners.
   - Net Operating Income (NOI) is strictly computed as `Verified Rent Collections - Verified Operating Expenses`. Unverified sums are reported separately with explicit reliability notices.
4. **Anti-Probing & Least Privilege**:
   - Out-of-scope or cross-property requests return `HTTP 403 Forbidden` or `HTTP 404 Not Found` per SRS §5.3.
   - Restricted financial reports (e.g. `rent_collection`, `subscriptions_commissions`) reject unauthorized staff and students before executing database queries.
5. **No Speculative Accounting**:
   - Bookings are never counted as revenue until backed by verified payment records.
   - Deposit balances distinguish between held amounts, deductions, and refunds.

## 3. Component Architecture

```
[ Frontend Workspace UI (/workspace/metrics) ]
       │
       ▼ (X-Active-Role, Bearer Token)
[ Express API Router (/api/v1/analytics) ]
       │
       ├── requireAuth (Clerk JWT)
       ├── loadUserContextMiddleware
       ├── requirePermission(report.metric.view / report.metric.export)
       │
       ▼
[ AnalyticsController ]
       │
       ├── getMetricCatalog  ─────────► [ METRIC_CATALOG ]
       ├── getOverview       ─────────► [ AnalyticsService ]
       │                                  ├── getSuperAdminAnalytics
       │                                  ├── getPlatformManagerAnalytics
       │                                  ├── getOwnerAnalytics
       │                                  ├── getWardenAnalytics
       │                                  └── getStudentAnalytics
       │
       └── exportReport      ─────────► [ ReportExportService ]
                                          ├── CSV Stream Generation
                                          └── Scope Resolution Guards
```
