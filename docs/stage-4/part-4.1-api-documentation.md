# AV-Hostel Stage 4.1: API Documentation

## Base Route
`/api/v1/analytics` (and alias `/api/v1/reports`)

All endpoints require authentication (`Authorization: Bearer <token>`) and active workspace context (`X-Active-Role: <roleKey>`).

---

### 1. Get Metric Catalog
`GET /api/v1/analytics/catalog`

#### Description
Returns the system catalog of authoritative KPIs, calculation formulas, source fields, and permission mappings.

#### Permissions Required
- `report.metric.view`

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "totalMetrics": 8,
    "catalog": [
      {
        "name": "Bed Occupancy Rate",
        "businessMeaning": "Percentage of rentable beds currently occupied by active resident allocations.",
        "formula": "(Occupied Beds ÷ Total Active Rentable Beds) × 100",
        "sourceModels": ["Bed", "Allocation"],
        "sourceFields": ["Bed.status", "Bed.isDeleted", "Allocation.status"],
        "dateRangeBehavior": "snapshot",
        "allowedScopes": ["platform_all", "assigned_city", "owned_property", "assigned_property"],
        "requiredPermissions": ["report.metric.view"],
        "knownLimitations": "Maintenance-locked or blocked beds are excluded from the rentable denominator."
      }
    ]
  }
}
```

---

### 2. Get Analytics Overview
`GET /api/v1/analytics/overview`

#### Description
Role-adaptive endpoint that resolves the active user's role and authority scope to return targeted analytics.

#### Query Parameters
- `period` (optional): `'today' | '7d' | '30d' | '90d' | 'custom' | 'all_time'` (default: `'30d'`)
- `startDate` (optional): ISO-8601 date string
- `endDate` (optional): ISO-8601 date string
- `propertyId` (optional): Specific property ID (must be within active role's authority)
- `city` (optional): Specific city filter

#### Permissions Required
- `report.metric.view`

#### Response Examples by Role
- **Super Admin**: Returns platform properties, inventory, demand conversions, commission totals, subscription distribution, and city breakdowns.
- **Platform Manager**: Returns properties and beds for assigned cities only, enquiry/visit counts, and operational complaints.
- **Hostel Owner**: Returns portfolio occupancy, verified collections, verified operating expenses, Net Operating Income (NOI), deposit ledger, and services status.
- **Property Manager / Warden**: Returns resident occupancy, roll-call attendance totals, visitor logs, housekeeping task progress, and zero owner-restricted financial data.
- **Student / Tenant**: Returns own room/bed stay info, invoice/payment reconciliations, held deposits, and personal complaints/attendance days.

---

### 3. Download / Export Report
`GET /api/v1/analytics/export`

#### Description
Generates and downloads a CSV or structured JSON report according to the requested report type and role permissions.

#### Query Parameters
- `reportType` (required):
  - `'occupancy_inventory'` (All management roles)
  - `'tenants_allocations'` (All management roles)
  - `'rent_collection'` (Super Admin and Hostel Owner only)
  - `'expenses_operating'` (Super Admin and Hostel Owner only)
  - `'deposits_settlements'` (Super Admin and Hostel Owner only)
  - `'visitors_attendance'` (All management roles)
  - `'service_operations'` (All management roles)
  - `'subscriptions_commissions'` (Super Admin only)
- `format` (optional): `'csv' | 'json'` (default: `'csv'`)
- `period`, `startDate`, `endDate`, `propertyId`, `city`

#### Response (`200 OK`)
- `Content-Type: text/csv`
- `Content-Disposition: attachment; filename="<reportType>_<timestamp>.csv"`
