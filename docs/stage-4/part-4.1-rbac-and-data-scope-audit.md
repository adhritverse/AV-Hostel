# AV-Hostel Stage 4.1: RBAC and Data Scope Audit

## 1. Role Scope Matrix for Analytics & Reporting

| Endpoint / Operation | Super Admin (`super_admin`) | Platform Manager (`platform_manager`) | Hostel Owner (`hostel_owner`) | Property Manager / Warden (`property_manager_warden`) | Student / Tenant (`student_tenant`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GET /analytics/catalog** | Full Access | Full Access | Full Access | Full Access | Full Access |
| **GET /analytics/overview** | Platform-wide | Assigned city only | Owned properties only | Assigned properties only | Own stay & records only |
| **Export: Occupancy & Inventory** | Allowed | Allowed (City scope) | Allowed (Owned scope) | Allowed (Assigned scope) | Denied (403) |
| **Export: Tenants & Allocations** | Allowed | Allowed (City scope) | Allowed (Owned scope) | Allowed (Assigned scope) | Denied (403) |
| **Export: Rent Collection** | Allowed | Denied (403) | Allowed (Owned scope) | Denied (403) | Denied (403) |
| **Export: Expenses & Operations** | Allowed | Denied (403) | Allowed (Owned scope) | Denied (403) | Denied (403) |
| **Export: Deposits & Settlements**| Allowed | Denied (403) | Allowed (Owned scope) | Denied (403) | Denied (403) |
| **Export: Visitors & Attendance** | Allowed | Allowed (City scope) | Allowed (Owned scope) | Allowed (Assigned scope) | Denied (403) |
| **Export: Service Operations** | Allowed | Allowed (City scope) | Allowed (Owned scope) | Allowed (Assigned scope) | Denied (403) |
| **Export: Subscriptions/Commissions**| Allowed | Denied (403) | Denied (403) | Denied (403) | Denied (403) |

## 2. Security & Anti-Probing Verifications

1. **Foreign Property ID Guessing**:
   If a user supplies a `propertyId` in query parameters that is outside their assigned or owned property list, the backend query resolves the intersection between the permitted IDs and the target ID. If not permitted, the resulting scope is empty or filtered to authorized IDs only, preventing foreign data leakage.
2. **Platform Manager Isolation**:
   Platform managers only have authority over properties whose `city` matches their `assigned_city` assignment. Queries for other cities return empty datasets.
3. **Student Isolation**:
   The student analytics resolver queries strictly by `userId: req.userContext.internalUserId`. A student cannot pass another tenant's ID or view peer records.
4. **Financial Redaction**:
   Warden analytics endpoints omit all invoice, payment, expense, deposit, commission, and subscription data models from memory and API payloads.
