# Backend API and Permission Matrix: Super Admin Capabilities

**Repository**: `adhritverse/AV-Hostel`  
**Audit Target**: `backend/src/`  
**Date**: November 2026  
**Auditor**: Lead System Architect / Pair Programmer

---

## 1. Role, Authority Scopes & Evaluation Architecture

AV-Hostel enforces a multi-tenant role-based access control engine (`backend/src/authorization/`).

### Primary System Roles (`ROLE_KEYS`)
1. `super_admin`: AV Platform Super Administrator. Full authority over platform configuration, users, properties, finances, and audit logs.
2. `platform_manager`: City/regional delegate. Exercises explicit scoped authority (primarily `assigned_city`) without blanket inheritance.
3. `hostel_owner`: Commercial operator. Scoped to `owned_property` and `own_record`.
4. `property_manager_warden`: Property-level caretaker. Scoped to `assigned_property`.
5. `student_tenant`: Consumer resident. Scoped strictly to `own_record`.

### Authority Scopes (`SUPPORTED_SCOPES`)
- `platform_all`: Global visibility and mutation authority across all cities and properties (Super Admin only).
- `assigned_city`: Municipal boundary scoping (Platform Managers).
- `owned_property`: Ownership-bound scoping (Hostel Owners).
- `assigned_property`: Management-bound scoping (Wardens).
- `own_record`: Strictly restricted to data created by or belonging to the caller.

### Active Workspace Mechanism
- Authentication uses Clerk JWT verification (`clerkMiddleware`, `requireAuth`).
- The active context is resolved via `loadUserContextMiddleware` using the client-sent `X-Active-Role` HTTP header.
- **Rule of Isolation**: Permissions from different role assignments are never merged into a single session.

---

## 2. Comprehensive Super Admin Endpoint & Action Matrix

The following matrix documents every backend endpoint relevant to Super Admin operations, verified directly from mounted Express route files, controllers, and authorization guards:

| # | Action / Domain | HTTP & Mounted Endpoint | Router File | Controller & Service Method | MongoDB Model(s) | Auth & Role/Scope Guard | Query / Body Schema | Implementation Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Platform Dashboard** | `GET /api/v1/admin/dashboard` | `admin.routes.ts` | `AdminDashboardController.getDashboard` -> `AdminDashboardService.getDashboardData` | `User`, `Property`, `Bed`, `Booking`, `OwnerProfile` | `requireAuth`, `requireSuperAdmin` (`platform_all`) | None | **Complete** |
| 2 | **List All Users** | `GET /api/v1/admin/users` | `admin.routes.ts` | `AdminUserController.listUsers` -> `AdminUserService.listUsers` | `User`, `UserRoleAssignment` | `requireAuth`, `requireSuperAdmin` | `page`, `limit`, `role`, `status`, `search` | **Complete** |
| 3 | **Sync Users with Clerk** | `POST /api/v1/admin/users/sync-clerk` | `admin.routes.ts` | `AdminUserController.syncClerk` -> `ClerkSyncService.syncAllUsers` | `User` | `requireAuth`, `requireSuperAdmin` | None | **Complete** |
| 4 | **Update User Status** | `PATCH /api/v1/admin/users/:id/status` | `admin.routes.ts` | `AdminUserController.updateStatus` -> `AdminUserService.updateStatus` | `User`, `AuditLog` | `requireAuth`, `requireSuperAdmin` | Body: `{ status: 'active' \| 'suspended' \| 'pending', reason: string }` | **Complete** |
| 5 | **Assign User Role** | `POST /api/v1/admin/users/:id/roles` | `admin.routes.ts` | `AdminUserController.assignRole` -> `AdminUserService.assignRole` | `UserRoleAssignment`, `AuditLog` | `requireAuth`, `requireSuperAdmin` | Body: `{ roleKey, scopeType, scopeIds }` | **Complete** |
| 6 | **Remove User Role** | `DELETE /api/v1/admin/users/:id/roles/:roleKey` | `admin.routes.ts` | `AdminUserController.removeRole` -> `AdminUserService.removeRole` | `UserRoleAssignment`, `AuditLog` | `requireAuth`, `requireSuperAdmin` | Params: `id`, `roleKey` | **Complete** |
| 7 | **List Platform Managers** | `GET /api/v1/admin/platform-managers` | `admin.routes.ts` | `PlatformManagerController.listPlatformManagers` -> `PlatformManagerService.list` | `UserRoleAssignment`, `PermissionGrant` | `requireAuth`, `requireSuperAdmin` | `page`, `limit`, `city`, `status` | **Complete** |
| 8 | **Create/Delegate Platform Manager** | `POST /api/v1/admin/platform-managers` | `admin.routes.ts` | `PlatformManagerController.createPlatformManager` -> `PlatformManagerService.create` | `User`, `UserRoleAssignment`, `PermissionGrant` | `requireAuth`, `requireSuperAdmin` | Body: `{ userId, assignedCities, permissions }` | **Complete** |
| 9 | **Update Platform Manager Delegation** | `PATCH /api/v1/admin/platform-managers/:id` | `admin.routes.ts` | `PlatformManagerController.updatePlatformManager` -> `PlatformManagerService.update` | `UserRoleAssignment`, `PermissionGrant` | `requireAuth`, `requireSuperAdmin` | Body: `{ assignedCities, permissions, status }` | **Complete** |
| 10 | **Property Verification Queue** | `GET /api/v1/operations/verifications` | `operations.routes.ts` | `OperationsController.getVerificationQueue` -> `OperationsService.getQueue` | `Property`, `OwnerProfile` | `requireRole([super_admin, platform_manager])` | `status`, `city`, `page`, `limit` | **Complete** |
| 11 | **Verification Detail Review** | `GET /api/v1/operations/verifications/:id` | `operations.routes.ts` | `OperationsController.getVerificationReviewDetail` | `Property`, `Bed`, `MediaAsset` | `requireRole([super_admin, platform_manager])` | Params: `id` | **Complete** |
| 12 | **Make Verification Decision** | `POST /api/v1/operations/verifications/:id/decision` | `operations.routes.ts` | `OperationsController.makeVerificationDecision` | `Property`, `AuditLog` | `requireRole([super_admin, platform_manager])` | Body: `{ action: 'approve' \| 'reject' \| 'request_changes', notes, reason }` | **Complete** |
| 13 | **Owner Onboarding/KYC Queue** | `GET /api/v1/owner/onboarding/queue` | `owner.routes.ts` | `OwnerProfileController.listOnboardingQueue` | `OwnerProfile`, `User` | `requireRole([super_admin, platform_manager])` | `page`, `limit`, `status` | **Complete** |
| 14 | **Review Owner KYC** | `POST /api/v1/owner/onboarding/:ownerProfileId/review` | `owner.routes.ts` | `OwnerProfileController.reviewOwnerKyc` | `OwnerProfile`, `AuditLog` | `requireRole([super_admin, platform_manager])` | Body: `{ status: 'verified' \| 'rejected', reviewNotes, rejectionReasons }` | **Complete** |
| 15 | **List Properties (Global)** | `GET /api/v1/properties` | `property.routes.ts` | `PropertyController.listProperties` -> `PropertyService.list` | `Property` | `requireRole([owner, manager, super_admin])` | `page`, `limit`, `city`, `status` | **Complete** |
| 16 | **Inspect Property Record** | `GET /api/v1/properties/:id` | `property.routes.ts` | `PropertyController.getProperty` -> `PropertyService.getById` | `Property`, `Bed`, `Room` | `requireRole([owner, manager, super_admin])` | Params: `id` | **Complete** |
| 17 | **Admin Update Property** | `PATCH /api/v1/properties/:id` | `property.routes.ts` | `PropertyController.updateProperty` | `Property`, `AuditLog` | `requireRole([owner, super_admin])` | Body: Partial property fields | **Complete** |
| 18 | **List All Bookings** | `GET /api/v1/bookings` | `booking.routes.ts` | `BookingController.listBookings` -> `BookingService.listBookings` | `Booking` | Scoped via `BookingService` (Super Admin sees all bookings across platform) | `status: 'requested' \| 'accepted' \| 'rejected' \| 'confirmed' \| 'cancelled' \| 'checked_in' \| 'completed'`, `propertyId`, `bedId`, `page`, `limit` | **Complete** |
| 19 | **Cancel Booking** | `POST /api/v1/bookings/:id/cancel` | `booking.routes.ts` | `BookingController.cancelBooking` -> `BookingService.cancelBooking` | `Booking`, `BookingEvent`, `AuditLog` | `BookingService` verifies owner, resident or super_admin | Body: `{ reason: string (3-1000 chars) }` (Only non-terminal states `requested`, `accepted`, `confirmed` cancellable) | **Complete** |
| 20 | **List Monetization Plans** | `GET /api/v1/monetization/plans` | `monetization.routes.ts` | `MonetizationController.listPlans` | `SubscriptionPlan` | `requirePermission('marketplace.listing.view')` | None | **Complete** |
| 21 | **Create Monetization Plan** | `POST /api/v1/monetization/plans` | `monetization.routes.ts` | `MonetizationController.createPlan` | `SubscriptionPlan`, `AuditLog` | `requirePermission('platform.settings.manage')` | Body: Plan metadata, pricing, features | **Complete** |
| 22 | **List Subscriptions** | `GET /api/v1/monetization/subscriptions` | `monetization.routes.ts` | `MonetizationController.listSubscriptions` | `Subscription` | `requirePermission('finance.invoice.view')` | `ownerId`, `status: 'trial' \| 'active' \| 'past_due' \| 'expired' \| 'cancelled'`, `page`, `limit` | **Complete** |
| 23 | **List Platform Commissions** | `GET /api/v1/monetization/commissions` | `monetization.routes.ts` | `MonetizationController.listCommissions` | `Commission` | `requirePermission('finance.payment.view')` | `ownerId`, `propertyId`, `status: 'pending' \| 'payable' \| 'paid' \| 'reversed'`, `page`, `limit` | **Complete** |
| 24 | **Update Commission Status** | `PATCH /api/v1/monetization/commissions/:id/status` | `monetization.routes.ts` | `MonetizationController.updateCommissionStatus` | `Commission`, `AuditLog` | `requirePermission('platform.settings.manage')` (Super Admin only in service) | Body: `{ status: 'pending' \| 'payable' \| 'paid' \| 'reversed', payoutRef?: string, reversalReason?: string }` | **Complete** |
| 25 | **Business Intelligence Overview** | `GET /api/v1/analytics/overview` | `analytics.routes.ts` | `AnalyticsController.getOverview` -> `AnalyticsService.getOverview` | Aggregated Collections | `requirePermission('reports.metric.view')` | Query: `{ period?: 'today' \| '7d' \| '30d' \| '90d' \| 'custom' \| 'all_time', startDate?: ISO, endDate?: ISO, propertyId?: string, city?: string }` | **Complete** |
| 26 | **Download Export Reports** | `GET /api/v1/analytics/export` (also aliased at `/api/v1/reports/export`) | `analytics.routes.ts` | `AnalyticsController.exportReport` -> `ReportExportService.exportReport` | Aggregated Collections | `requirePermission('reports.metric.view')` | Query: `{ reportType: 'occupancy_inventory' \| 'tenants_allocations' \| 'rent_collection' \| 'expenses_operating' \| 'deposits_settlements' \| 'visitors_attendance' \| 'service_operations' \| 'subscriptions_commissions', format?: 'csv' \| 'json', limit?: number, period?, startDate?, endDate?, propertyId?, city? }` | **Complete** |
| 27 | **Query System Audit Logs** | `GET /api/v1/audit-logs` | `audit.routes.ts` | `AuditController.listAuditLogs` -> `AuditService.listAuditLogs` | `AuditLog` | `requirePermission('audit.log.view')` | `action`, `entityType`, `entityId`, `userId`, `startDate`, `endDate`, `page`, `limit` | **Complete** |
| 28 | **Get Audit Log Detail** | `GET /api/v1/audit-logs/:id` | `audit.routes.ts` | `AuditController.getAuditLogById` | `AuditLog` | `requirePermission('audit.log.view')` | Params: `id` | **Complete** |
| 29 | **List Support Tickets** | `GET /api/v1/support-tickets` | `support.routes.ts` | `SupportController.listTickets` -> `SupportService.listTickets` | `SupportTicket`, `User` | Authenticated + Scoped (`super_admin` sees all tickets globally; `platform_manager` sees assigned cities or own) | `status: 'open' \| 'in_progress' \| 'resolved' \| 'closed' \| 'cancelled'`, `category: 'booking' \| 'payment' \| 'onboarding' \| 'verification' \| 'technical' \| 'general'`, `priority: 'low' \| 'medium' \| 'high' \| 'urgent'`, `scope`, `assignedTo`, `page`, `limit` | **Complete** |
| 30 | **Update/Resolve Support Ticket** | `PATCH /api/v1/support-tickets/:id` | `support.routes.ts` | `SupportController.updateTicket` -> `SupportService.updateTicket` | `SupportTicket` | Authenticated + Staff guard (`super_admin` or `platform_manager`) | Body: `{ status?: 'open' \| 'in_progress' \| 'resolved' \| 'closed' \| 'cancelled', priority?: 'low' \| 'medium' \| 'high' \| 'urgent', assignedTo?: ObjectId, resolutionNotes?: string, internalNotes?: string }` | **Complete** |
| 31 | **System Health Probe** | `GET /api/v1/health` | `app.ts` | Public Express handler | MongoDB connection state (`getDatabaseHealth`) | None (Public) | Response: `{ appName, environment, status: 'operational' \| 'degraded', uptimeSeconds, timestamp, services: { process: { status: 'up' }, database: { status, readyState } } }` | **Complete** (Reports process and DB; Redis/Queues unconfigured) |
| 32 | **Platform Settings Read/Write** | *No Endpoint* | *None* | *None* | *None* | Missing | Proposed settings do not exist in backend | **Missing** |

---

## 3. Discrepancies Between Super Admin and Platform Manager Scopes

1. **Scope Boundaries**:
   - `super_admin` operates strictly with `platform_all` scope. No city constraint can restrict a Super Admin.
   - `platform_manager` operates strictly with `assigned_city` scope. Queries executed with `platform_manager` context filter by their assigned city list (e.g. `['Bengaluru', 'Delhi']`).
2. **Permission Grants**:
   - Super Admin inherits all 50+ baseline permissions automatically.
   - Platform Managers begin with **zero** baseline permissions (`ROLE_BASELINE_PERMISSIONS[PLATFORM_MANAGER] = []`) and only receive permissions granted explicitly via `UserRoleAssignment.explicitGrants`.
3. **Audit Log Masking**:
   - Super Admin audit queries return global system mutations. Platform Managers only view audit records matching their delegated city scope.
