# Stage 2 — Part 2.5: Warden Dashboard & Staff Workflows

## 1. Overview & Objectives

Part 2.5 details the operational workspace and staff workflows for property managers and wardens (`property_manager_warden`). It implements strict scope enforcement bounded to assigned properties (`assigned_property` scope) and isolates sensitive platform and financial administrative rights.

### Core Objectives:
- **Assigned Property Operations Overview**: Real-time aggregation of operational metrics strictly scoped to the warden's assigned property IDs.
- **Tenant & Occupancy Queues**: Live visibility into active residents, room and bed occupancies, vacant beds, and occupancy rate percentages.
- **Move-In & Move-Out Schedule**: Tracking expected arrivals (`todayArrivals`) and departures (`todayDepartures`) from active allocations.
- **Complaints & Maintenance Monitoring**: Direct queues of open, assigned, and in-progress complaints and maintenance tasks.
- **Strict Role Boundaries**:
  - `property_manager_warden`: Can view operational metrics, allocate beds, perform check-in/checkout, and update complaints/maintenance within `assigned_property`.
  - Prohibited from cross-property access, owner-level KYC/payout modifications, or system-wide admin privileges.
  - Students cannot access the operations dashboard (returns HTTP 403 `FORBIDDEN`).

---

## 2. Warden Scope Architecture

```mermaid
flowchart TD
    Warden["Property Manager / Warden"] --> Scope["Assigned Property Scope (scopeIds: [propId...])"]
    Scope --> Metrics["Operations Dashboard (/api/v1/operations/dashboard)"]
    Scope --> Queues["Occupancy, Move-in / Move-out Queues"]
    Scope --> Complaints["Complaints & Maintenance Queues"]
    Scope -.->|Blocked (HTTP 404 / 403)| OtherProps["Foreign / Unassigned Properties"]
    Scope -.->|Blocked (No Access)| FinancialAdmin["Owner KYC & Platform Payouts"]
```

---

## 3. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `GET` | `/api/v1/operations/dashboard` | Aggregated metrics for assigned properties | Scoped (`hostel_owner`, `property_manager_warden`, `platform_manager`, `super_admin`) |
| `GET` | `/api/v1/tenants` | List active tenants in assigned properties | Scoped by assigned properties |
| `GET` | `/api/v1/allocations` | List active and upcoming bed allocations | Scoped by assigned properties |
| `GET` | `/api/v1/complaints` | Operational complaints queue | `complaints:view` (scoped) |
| `GET` | `/api/v1/maintenance-tasks` | Operational maintenance task queue | `maintenance:view` (scoped) |

---

## 4. Key Metrics Returned

```json
{
  "scopeSummary": {
    "propertyCount": 1,
    "propertyIds": ["709b1f77bcf86cd799439033"]
  },
  "metrics": {
    "totalBeds": 25,
    "occupiedBeds": 20,
    "vacantBeds": 5,
    "occupancyRatePercentage": 80,
    "activeTenants": 20,
    "openComplaints": 1,
    "pendingMaintenanceTasks": 1,
    "todayArrivals": 2,
    "todayDepartures": 1
  },
  "recentComplaints": [],
  "recentMaintenanceTasks": []
}
```
