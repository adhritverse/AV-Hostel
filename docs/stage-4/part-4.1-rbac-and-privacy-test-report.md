# Stage 4 Part 4.1: RBAC & Privacy Test Report

## 1. Role Authority & Scope Boundaries

The analytics endpoints (`/api/v1/analytics/overview`, `/api/v1/analytics/catalog`, `/api/v1/analytics/export`) were tested under all five authoritative system roles:

| Role Key | Scope Type | Scope Authority | Restricted Endpoints / Data | Test Status |
| :--- | :--- | :--- | :--- | :--- |
| `super_admin` | `platform_all` | Global platform visibility across all cities, properties, and finance | None | **PASS** |
| `platform_manager` | `assigned_city` | Only properties and inventory located in assigned cities (`scopeIds`) | Global platform settings, financial invoices/expenses/commissions | **PASS** |
| `hostel_owner` | `owned_property` | Only properties owned by the owner (`ownerId == userId`) | Platform commissions, other owners' properties, unrelated tenants | **PASS** |
| `property_manager_warden` | `assigned_property` | Operational telemetry for assigned properties | Owner financial summaries (invoices, collections, expenses, NOI, commissions) | **PASS** |
| `student_tenant` | `own_record` | Only the student's personal stay, billing dues, and attendance | Other tenants' data, property-wide inventory, operational logs | **PASS** |

## 2. Security Test Scenarios Evaluated

1. **Unauthenticated Access**: Requests lacking valid Bearer credentials return HTTP 401 across all analytics endpoints.
2. **Anti-Probing & Foreign Property ID Isolation**:
   - When a Warden attempts to query a `propertyId` outside their assigned property scope, the query returns an isolated empty dataset rather than leaking metrics.
   - When an Owner attempts to query a `propertyId` belonging to another owner, the query returns an empty dataset.
3. **Financial Report Export Guard**:
   - Non-owner and non-super-admin roles attempting to export `rent_collection`, `expenses_operating`, or `deposits_settlements` are rejected immediately with HTTP 403 `FORBIDDEN_FINANCIAL_REPORT_ACCESS`.
   - Non-super-admin roles attempting to export `subscriptions_commissions` are rejected immediately with HTTP 403 `FORBIDDEN_PLATFORM_REPORT_ACCESS`.
4. **Student Own-Record Isolation**:
   - `getStudentAnalytics` enforces `userId == req.userContext.internalUserId`.
   - The query verifies that tenant stay details, invoices, manual payments, and deposits match only the requesting user's tenant ID.
