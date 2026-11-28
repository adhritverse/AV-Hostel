# AV Hostel — Stage 0: Database & Data-Model Audit (Part 0.2)

**Document Reference**: `docs/stage-0/02-database-audit.md`  
**System**: AV Hostel Database & Persistence Layer  
**Auditor**: Database Architect & Senior Backend Engineer  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Existing Model Inventory

The database is built on MongoDB using Mongoose v9.12.3. A total of **35 database models** are implemented and organized across 13 domain namespaces:

| Domain | Model Name | Collection | Key Fields & Relationships |
|---|---|---|---|
| **Users** | `UserModel` | `users` | `clerkUserId` (unique), `email`, `phone`, `displayName`, `status` (`active`, `suspended`, `pending`), `lastSeenAt` |
| **Access Control** | `RoleModel` | `roles` | `key` (`super_admin`, `platform_manager`, etc.), `name`, `description`, `allowedScopes` |
| | `PermissionModel` | `permissions` | `key` (`module.resource.action`), `module`, `name`, `description` |
| | `UserRoleAssignmentModel` | `userRoleAssignments` | `userId` -> `User`, `roleId` -> `Role`, `scopeType`, `scopeIds`, `isActive`, `assignedBy` |
| | `PermissionGrantModel` | `permissionGrants` | `assignmentId`, `permissionId`, `effect` (`allow`/`deny`), `scopeType`, `scopeIds` |
| **Owners** | `OwnerProfileModel` | `ownerProfiles` | `userId` -> `User`, `businessName`, `businessType`, `kycStatus`, `idProofNumber`, `taxNumber`, `bankDetails` |
| **Properties** | `PropertyModel` | `properties` | `ownerId` -> `User`, `name`, `slug` (unique), `propertyType`, `genderCategory`, `verificationStatus`, `status`, `address`, `amenities`, `media` |
| **Inventory** | `BuildingModel` | `buildings` | `propertyId` -> `Property`, `name`, `buildingCode`, `floorsCount` |
| | `FloorModel` | `floors` | `propertyId` -> `Property`, `buildingId` -> `Building`, `floorNumber`, `name` |
| | `RoomModel` | `rooms` | `propertyId`, `floorId`, `roomNumber`, `roomType`, `sharingType`, `capacity`, `baseRentMinor` |
| | `BedModel` | `beds` | `propertyId`, `roomId` -> `Room`, `bedCode`, `status` (`available`, `held`, `occupied`, `maintenance`, `blocked`), `rentAmountMinor`, `depositAmountMinor` |
| **Marketplace** | `SavedPropertyModel` | `savedProperties` | `userId` -> `User`, `propertyId` -> `Property` (compound unique index) |
| **Enquiries** | `EnquiryModel` | `enquiries` | `studentId` -> `User`, `propertyId` -> `Property`, `roomType`, `status`, `message` |
| | `VisitModel` | `visits` | `studentId`, `propertyId`, `visitDate`, `timeSlot`, `visitType` (`in_person`/`virtual`), `status` |
| **Bookings** | `BookingModel` | `bookings` | `studentId`, `ownerId`, `propertyId`, `bedId` -> `Bed`, `requestedStart`, `requestedEnd`, `status`, `idempotencyKey` |
| | `BookingEventModel` | `bookingEvents` | `bookingId` -> `Booking`, `fromStatus`, `toStatus`, `actorId`, `reason`, `occurredAt` |
| **Tenants** | `TenantModel` | `tenants` | `userId` -> `User`, `ownerId`, `propertyId`, `bookingId`, `status` (`active`, `moved_out`, `suspended`), `emergencyContact` |
| | `AllocationModel` | `allocations` | `tenantId` -> `Tenant`, `bedId` -> `Bed`, `propertyId`, `checkInDate`, `checkOutDate`, `status` (`active`, `ended`, `transferred`) |
| | `AgreementModel` | `agreements` | `tenantId`, `propertyId`, `agreementNumber`, `startDate`, `endDate`, `status` (`draft`, `active`, `terminated`, `expired`) |
| | `TenantDocumentModel` | `tenantDocuments` | `tenantId`, `documentType`, `cloudinaryPublicId`, `verificationStatus` |
| **Finance** | `InvoiceModel` | `invoices` | `tenantId`, `propertyId`, `invoiceNumber`, `cycleStart`, `cycleEnd`, `amountMinor`, `balanceMinor`, `status` (`issued`, `paid`, `overdue`, `cancelled`) |
| | `ManualPaymentModel` | `manualPayments` | `invoiceId`, `tenantId`, `propertyId`, `amountMinor`, `paymentMethod`, `referenceNumber`, `status` (`pending`, `verified`, `rejected`, `reversed`) |
| | `PaymentEventModel` | `paymentEvents` | `paymentId` -> `ManualPayment`, `action`, `actorId`, `notes`, `occurredAt` |
| | `DepositModel` | `deposits` | `tenantId`, `propertyId`, `bedId`, `amountMinor`, `heldMinor`, `refundedMinor`, `deductedMinor`, `status` (`held`, `partially_refunded`, `refunded`, `forfeited`) |
| | `DepositEventModel` | `depositEvents` | `depositId` -> `Deposit`, `action`, `amountMinor`, `actorId`, `reason` |
| **Operations** | `ComplaintModel` | `complaints` | `tenantId`, `propertyId`, `category`, `priority`, `status` (`new`, `assigned`, `in_progress`, `resolved`, `closed`, `reopened`), `assignedStaffId` |
| | `ComplaintEventModel` | `complaintEvents` | `complaintId` -> `Complaint`, `fromStatus`, `toStatus`, `actorId`, `notes` |
| | `MaintenanceTaskModel`| `maintenanceTasks` | `propertyId`, `complaintId`, `title`, `costMinor`, `status`, `assignedTo` |
| | `NoticeModel` | `notices` | `propertyId`, `title`, `content`, `audience`, `priority`, `publishedAt`, `expiresAt` |
| | `VisitorModel` | `visitors` | `tenantId`, `propertyId`, `visitorName`, `purpose`, `expectedDate`, `entryTime`, `exitTime`, `status` |
| | `AttendanceModel` | `attendance` | `tenantId`, `propertyId`, `date`, `status` (`present`, `absent`, `leave`), `markedBy` |
| | `MoveOutRequestModel` | `moveOutRequests` | `tenantId`, `propertyId`, `plannedDepartureDate`, `noticeDate`, `reason`, `status`, `depositRefundMinor` |
| **Notifications** | `NotificationModel` | `notifications` | `recipientUserId`, `type`, `title`, `body`, `entityType`, `entityId`, `readAt` |
| **Support** | `SupportTicketModel` | `supportTickets` | `raisedByUserId`, `assignedToUserId`, `category`, `subject`, `status`, `priority` |
| **Audit** | `AuditLogModel` | `auditLogs` | `actorUserId`, `action`, `entityType`, `entityId`, `propertyId`, `diff`, `ipAddress`, `userAgent`, `timestamp` |

---

## 2. Existing vs Expected Blueprint Entities

| Blueprint Expected Entity | Existing Implementation | Audit Status | Analysis & Reusability |
|---|---|---|---|
| **Users & Roles** | `User`, `Role`, `UserRoleAssignment`, `Permission`, `PermissionGrant` | **Fully Implemented** | Exceeds basic roles with full RBAC scope engine (`platform_all`, `assigned_city`, `owned_property`, `assigned_property`, `own_record`). |
| **Hostel & Hierarchy** | `Property`, `Building`, `Floor`, `Room`, `Bed` | **Fully Implemented** | Strict 4-tier physical hierarchy. Bed-level inventory model conforms to blueprint rule. |
| **Verification** | In `Property` & `OwnerProfile` (`verificationStatus`, `kycStatus`) | **Fully Implemented** | Integrated workflow with audit trails and reviewer queue. |
| **Marketplace Discovery** | `Property` (filtered by active/verified), `SavedProperty` | **Fully Implemented** | Indexed by slug, city, locality, price, amenities. |
| **Enquiries & Visits** | `Enquiry`, `Visit` | **Fully Implemented** | Full lifecycle tracking from lead to visit outcome. |
| **Bookings & Timeline** | `Booking`, `BookingEvent` | **Fully Implemented** | Event-sourced state machine with idempotency index and date-overlap guard. |
| **Tenants & Allocation** | `Tenant`, `Allocation`, `Agreement`, `TenantDocument` | **Fully Implemented** | Clean separation of student identity, active tenancy, physical bed allocation, and legal agreement. |
| **Finance & Cash Flow** | `Invoice`, `ManualPayment`, `PaymentEvent`, `Deposit`, `DepositEvent` | **Fully Implemented** | Stored in integer minor units (paisa). Security deposits kept distinct from operational rental income. |
| **Daily Operations** | `Complaint`, `ComplaintEvent`, `MaintenanceTask`, `Notice`, `Visitor`, `Attendance`, `MoveOutRequest` | **Fully Implemented** | Covers warden workflows, roll call, visitor gate passes, and move-out settlements. |
| **SaaS Subscriptions** | None | **Missing** | Blueprint Section 10.6 requires Owner subscription plans, trials, and renewals. |
| **Platform Commissions** | None | **Missing** | Blueprint Section 4.1 & 18.2 requires marketplace booking commission tracking. |
| **Expense Records** | Handled via `MaintenanceTask.costMinor` only | **Partially Implemented** | Blueprint specifies general property operational expenses (electricity, water, supplies). |

---

## 3. Data Integrity & Concurrency Audit

### 3.1 Financial Minor Units Integrity
- **Verified Standard**: All monetary values (`rentAmountMinor`, `depositAmountMinor`, `amountMinor`, `balanceMinor`, `costMinor`) are stored as integers (minor units / paisa), preventing floating-point calculation errors.
- **Mongoose Validation**: Model schemas enforce `Number.isInteger` validator:
  ```ts
  validate: {
    validator: Number.isInteger,
    message: 'amountMinor must be an integer minor unit'
  }
  ```

### 3.2 Booking Concurrency & Overlapping Dates
- **Compound Index**: `bookingSchema.index({ bedId: 1, status: 1, requestedStart: 1, requestedEnd: 1 })`.
- **Query Guard in Service**:
  ```ts
  const conflicting = await BookingModel.findOne({
    bedId: bedObjId,
    status: { $in: ['requested', 'accepted', 'confirmed', 'checked_in'] },
    isDeleted: { $ne: true },
    requestedStart: { $lt: requestedEnd },
    requestedEnd: { $gt: requestedStart },
  });
  ```
- **Concurrency Risk Evaluation**:
  - The check-then-save pattern without MongoDB distributed locks or transactions (`session.startTransaction()`) leaves a small window for concurrent overlapping booking requests if two students book the exact same bed in parallel milliseconds.
  - **Recommendation**: Wrap `BookingService.createBooking` and `AllocationService.createAllocation` in MongoDB client transactions with snapshot isolation when deployed against a replica set.

### 3.3 Soft Deletion & Audit Logging
- **Standardized Field**: `isDeleted: { type: Boolean, default: false, index: true }` across all business entities.
- **Audit Logging**: `AuditLogModel` records actor, target entity, timestamp, before/after diffs, IP address, and correlation `X-Request-Id`.

---

## 4. Recommended Schema Enhancements (Pre-Stage 1)

1. **Subscription Plan Schema (`SubscriptionPlan.ts`)**:
   ```ts
   // To support Owner SaaS billing (Blueprint Section 10.6)
   interface ISubscriptionPlan {
     name: string; // Basic, Pro, Enterprise
     code: string;
     priceMinor: number;
     billingCycle: 'monthly' | 'yearly';
     bedLimit: number;
     features: string[];
     isActive: boolean;
   }
   ```
2. **Owner Subscription Schema (`OwnerSubscription.ts`)**:
   ```ts
   interface IOwnerSubscription {
     ownerId: Types.ObjectId;
     planId: Types.ObjectId;
     status: 'trial' | 'active' | 'past_due' | 'cancelled';
     currentPeriodStart: Date;
     currentPeriodEnd: Date;
   }
   ```
3. **Platform Commission Schema (`CommissionRecord.ts`)**:
   ```ts
   interface ICommissionRecord {
     bookingId: Types.ObjectId;
     propertyId: Types.ObjectId;
     ownerId: Types.ObjectId;
     bookingAmountMinor: number;
     commissionRateBps: number; // e.g. 500 for 5.00%
     commissionAmountMinor: number;
     status: 'pending' | 'collected' | 'waived' | 'refunded';
   }
   ```
4. **General Expense Schema (`Expense.ts`)**:
   - Generalize beyond maintenance tasks to record utility bills, food supplies, and staff wages.
