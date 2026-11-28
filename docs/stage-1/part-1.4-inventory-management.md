# Stage 1 Part 1.4: Inventory Management (Buildings, Floors, Rooms & Beds)

## 1. Executive Summary

Stage 1 Part 1.4 implements and validates the authoritative, bed-level inventory hierarchy across the AV-Hostel platform:
**Hostel Owner Account → Property → Building (optional/multi-building) → Floor → Room → Bed**.

In accordance with the AV-Hostel blueprint and SRS specification, bed-level inventory is authoritative. A bed possesses its own unique identifier, code, status lifecycle, integer minor-unit pricing (rent & security deposit), and historical allocation associations. Non-owners and out-of-scope wardens are strictly prevented from viewing or modifying inventory assets through anti-probing 404 security barriers and parent-child hierarchy validation.

---

## 2. Architecture & Data Model Integrity

### 2.1 Hierarchy Entities & Constraints

1. **Property (`PropertyModel`)**:
   - Belongs to an authoritative `ownerId` (`hostel_owner`).
   - Supports verification and publishing status (`draft`, `active`, etc.).
2. **Building (`BuildingModel`)**:
   - Foreign key: `propertyId`.
   - Name and code attributes. Deletion integrity prevents deleting buildings with active floors.
3. **Floor (`FloorModel`)**:
   - Foreign keys: `propertyId`, `buildingId`.
   - Name and level attributes. Deletion integrity prevents deleting floors with active rooms.
4. **Room (`RoomModel`)**:
   - Foreign keys: `propertyId`, `buildingId`, `floorId`.
   - Attributes: `roomNumber`, `sharingType`, `capacity`, and `amenities`.
   - Deletion integrity prevents deleting rooms with active beds.
5. **Bed (`BedModel`)**:
   - Foreign keys: `propertyId`, `roomId`.
   - Attributes: `bedCode`, `status`, `rentAmountMinor`, `depositAmountMinor`.
   - Hard deletion is prevented; records use soft-deletion (`isDeleted: true`) to preserve historical tenant allocations, bookings, and financial ledger integrity.

### 2.2 Authoritative Bed Status Lifecycle

The bed status enum adheres strictly to the blueprint:
- `available`: Eligible for student discovery, enquiry, visit selection, and booking.
- `held`: Temporarily locked during active checkout/reservation flow.
- `reserved`: Held with approved reservation awaiting payment completion.
- `booked`: Confirmed future booking.
- `occupied`: Tenant checked in with active allocation.
- `notice_period`: Active tenant has submitted move-out notice.
- `maintenance`: Offline for repair/sanitation.
- `blocked`: Manually disabled by property owner or warden.

---

## 3. Security & Access Control

1. **Owner Isolation**: Owners can only manage inventory for properties they own (`property.ownerId === userContext.internalUserId`).
2. **Anti-Probing Defense**: Foreign property IDs or out-of-scope inventory queries return `HTTP 404 NOT_FOUND` rather than `403` to prevent ID enumeration.
3. **Warden Scoping**: Wardens (`property_manager_warden`) can view and manage inventory only within their assigned property scopes (`scopeIds`). Owner-only actions (such as verification submission or publishing) are blocked.
4. **Platform Manager Oversight**: Platform Managers can inspect inventory within their assigned cities.
5. **Parent-Child Hierarchy Integrity**: Rooms cannot be created with a floor that belongs to a different building or property; beds cannot be created with a room belonging to a different property.

---

## 4. Frontend Inventory Builder Interface

The interactive inventory builder is accessible at `/workspace/properties/[propertyId]/inventory`:
- Pure white background (`#ffffff`), hairline borders (`border-slate-200/80`), and squircle cards (`rounded-xl`).
- Real-time drill-down through Buildings → Floors → Rooms → Beds.
- Modal dialogs for creating buildings, floors, rooms (with sharing type & capacity), and individual beds.
- Bed status badges displaying status: `Available` (green), `Held` (lime), `Reserved` (amber), `Booked` (purple), `Occupied` (blue), `Notice Period` (orange), `Maintenance` (amber), and `Blocked` (rose).
- Edit bed modal allowing in-place status adjustments and pricing configuration in minor units.
