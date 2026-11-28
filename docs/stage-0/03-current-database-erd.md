# AV Hostel — Stage 0: Current Database ERD (Part 0.2 Supplement)

**Document Reference**: `docs/stage-0/03-current-database-erd.md`  
**System**: AV Hostel Database Entity Relationship Diagram  
**Auditor**: Database Architect & Senior Backend Engineer  
**Date**: November 2026  
**Status**: Verified Stage 0 Baseline  

---

## 1. Entity Relationship Overview

The diagram below reflects the verified 35-model architecture deployed in `backend/src/database/models/`:

```mermaid
erDiagram
    User ||--o{ UserRoleAssignment : has
    Role ||--o{ UserRoleAssignment : assigned_to
    UserRoleAssignment ||--o{ PermissionGrant : contains
    Permission ||--o{ PermissionGrant : referenced_in

    User ||--o| OwnerProfile : owns
    User ||--o{ Property : owns
    Property ||--o{ Building : contains
    Building ||--o{ Floor : divides
    Floor ||--o{ Room : contains
    Room ||--o{ Bed : houses

    User ||--o{ SavedProperty : saves
    Property ||--o{ SavedProperty : saved_in

    User ||--o{ Enquiry : submits
    Property ||--o{ Enquiry : receives
    User ||--o{ Visit : schedules
    Property ||--o{ Visit : receives

    User ||--o{ Booking : books
    Property ||--o{ Booking : hosts
    Bed ||--o{ Booking : reserves
    Booking ||--o{ BookingEvent : tracks

    User ||--o{ Tenant : profiles
    Property ||--o{ Tenant : houses
    Booking ||--o| Tenant : converts_to
    Tenant ||--o{ Allocation : occupies
    Bed ||--o{ Allocation : allocated_to
    Tenant ||--o{ Agreement : signs
    Tenant ||--o{ TenantDocument : uploads

    Tenant ||--o{ Invoice : billed
    Property ||--o{ Invoice : issues
    Invoice ||--o{ ManualPayment : pays
    ManualPayment ||--o{ PaymentEvent : tracks
    Tenant ||--o{ Deposit : deposits
    Bed ||--o{ Deposit : secures
    Deposit ||--o{ DepositEvent : tracks

    Tenant ||--o{ Complaint : files
    Property ||--o{ Complaint : registers
    Complaint ||--o{ ComplaintEvent : logs
    Complaint ||--o| MaintenanceTask : triggers

    Property ||--o{ Notice : publishes
    Tenant ||--o{ Visitor : invites
    Tenant ||--o{ Attendance : logged
    Tenant ||--o{ MoveOutRequest : requests

    User ||--o{ Notification : receives
    User ||--o{ SupportTicket : opens
    User ||--o{ AuditLog : audits
```

---

## 2. Relational Keys & Field Types

### 2.1 Identity & Access Control Layer
```mermaid
classDiagram
    class User {
        +ObjectId _id
        +string clerkUserId (unique)
        +string email (index)
        +string displayName
        +string phone
        +string status (active|suspended|pending)
        +Date lastSeenAt
        +Date createdAt
    }

    class Role {
        +ObjectId _id
        +string key (unique)
        +string name
        +string description
        +string[] allowedScopes
    }

    class UserRoleAssignment {
        +ObjectId _id
        +ObjectId userId (ref: User)
        +ObjectId roleId (ref: Role)
        +string scopeType (platform_all|assigned_city|owned_property|assigned_property|own_record)
        +string[] scopeIds
        +boolean isActive
    }

    class Permission {
        +ObjectId _id
        +string key (unique)
        +string module
        +string name
    }

    class PermissionGrant {
        +ObjectId _id
        +ObjectId assignmentId
        +ObjectId permissionId
        +string effect (allow|deny)
        +string scopeType
        +string[] scopeIds
    }

    User --> UserRoleAssignment
    Role --> UserRoleAssignment
    UserRoleAssignment --> PermissionGrant
    Permission --> PermissionGrant
```

### 2.2 Property & Physical Inventory Hierarchy
```mermaid
classDiagram
    class Property {
        +ObjectId _id
        +ObjectId ownerId (ref: User)
        +string name
        +string slug (unique)
        +string propertyType (hostel|pg|coliving)
        +string genderCategory (male|female|unisex)
        +string verificationStatus (unverified|pending|verified|rejected)
        +string status (draft|active|inactive|suspended)
        +string city (index)
        +string locality (index)
        +Media[] media
        +boolean isDeleted
    }

    class Building {
        +ObjectId _id
        +ObjectId propertyId (ref: Property)
        +string name
        +string buildingCode
        +number floorsCount
    }

    class Floor {
        +ObjectId _id
        +ObjectId propertyId (ref: Property)
        +ObjectId buildingId (ref: Building)
        +number floorNumber
        +string name
    }

    class Room {
        +ObjectId _id
        +ObjectId propertyId (ref: Property)
        +ObjectId floorId (ref: Floor)
        +string roomNumber
        +string roomType (single|double|triple|four_plus)
        +string sharingType
        +number capacity
        +number baseRentMinor
    }

    class Bed {
        +ObjectId _id
        +ObjectId propertyId (ref: Property)
        +ObjectId roomId (ref: Room)
        +string bedCode
        +string status (available|held|occupied|maintenance|blocked)
        +number rentAmountMinor (integer)
        +number depositAmountMinor (integer)
        +boolean isDeleted
    }

    Property --> Building
    Building --> Floor
    Floor --> Room
    Room --> Bed
```

### 2.3 Tenancy, Booking & Financial Chains
```mermaid
classDiagram
    class Booking {
        +ObjectId _id
        +ObjectId studentId (ref: User)
        +ObjectId ownerId (ref: User)
        +ObjectId propertyId (ref: Property)
        +ObjectId bedId (ref: Bed)
        +Date requestedStart
        +Date requestedEnd
        +string status (requested|accepted|rejected|confirmed|cancelled|checked_in)
        +string idempotencyKey (unique/sparse)
    }

    class Tenant {
        +ObjectId _id
        +ObjectId userId (ref: User)
        +ObjectId ownerId (ref: User)
        +ObjectId propertyId (ref: Property)
        +ObjectId bookingId (ref: Booking)
        +string status (active|moved_out|suspended)
        +Object emergencyContact
    }

    class Allocation {
        +ObjectId _id
        +ObjectId tenantId (ref: Tenant)
        +ObjectId bedId (ref: Bed)
        +ObjectId propertyId (ref: Property)
        +Date checkInDate
        +Date checkOutDate
        +string status (active|ended|transferred)
    }

    class Invoice {
        +ObjectId _id
        +ObjectId tenantId (ref: Tenant)
        +ObjectId propertyId (ref: Property)
        +string invoiceNumber
        +number amountMinor
        +number balanceMinor
        +string status (issued|paid|overdue|cancelled)
    }

    class ManualPayment {
        +ObjectId _id
        +ObjectId invoiceId (ref: Invoice)
        +ObjectId tenantId (ref: Tenant)
        +number amountMinor
        +string referenceNumber
        +string status (pending|verified|rejected|reversed)
    }

    class Deposit {
        +ObjectId _id
        +ObjectId tenantId (ref: Tenant)
        +ObjectId propertyId (ref: Property)
        +number amountMinor
        +number heldMinor
        +number refundedMinor
        +string status (held|partially_refunded|refunded|forfeited)
    }

    Booking --> Tenant
    Tenant --> Allocation
    Tenant --> Invoice
    Invoice --> ManualPayment
    Tenant --> Deposit
```
