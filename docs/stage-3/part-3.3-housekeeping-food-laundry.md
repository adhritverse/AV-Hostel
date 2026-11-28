# AV-Hostel — Stage 3 Part 3.3: Housekeeping, Food, and Laundry

## 1. Overview & Operational Scope
Part 3.3 adds operational service management across occupied properties for Housekeeping, Food & Mess, and Laundry. All actions enforce strict role and property scopes (`owned_property`, `assigned_property`, `own_record`).

## 2. Component Workflows
### A. Housekeeping Operations
- **Task Management**: Cleaning schedules linked to `propertyId`, optional `roomId` or `floorId`, and location type (`room`, `floor`, `common_area`, `washroom`, `dining`).
- **Assignment & Lifecycle**:
  - `pending` → `assigned` → `in_progress` → `completed` / `cancelled`.
  - Supports staff assignment with completion notes, timestamps, and task checklists.
  - Authorized actors: Staff / Warden, Owner, Super Admin. Residents cannot create property housekeeping schedules directly.

### B. Food & Dining Services
- **Configuration**:
  - `isFoodServiceEnabled`: Boolean flag per property.
  - `serviceType`: `in_house_mess` | `catering_partner` | `none`.
  - `dietaryOptions`: Veg, Non-Veg, Jain, Egg.
  - `monthlyPlanCostMinor`: Integer minor units (paise).
  - Schedule & Menu: Meal timings (`breakfast`, `lunch`, `dinner`, `snacks`) and weekly rotation menu.
- **Access**: Viewable by residents, configured by Owners/Wardens.

### C. Laundry Operations
- **Request Lifecycle**:
  - Resident creates laundry request with itemized breakdown and cloth count.
  - State machine: `received` → `processing` → `ready` → `delivered` / `cancelled`.
  - Residents can cancel requests while still in `received` state.
  - Integer minor units for optional service charges (`chargeMinor`).

## 3. API Endpoints
- `POST /api/v1/services/housekeeping`: Schedule housekeeping task.
- `GET /api/v1/services/housekeeping`: List tasks with property, status, priority, and date filters.
- `PATCH /api/v1/services/housekeeping/:id`: Update status, assignee, completion notes.
- `GET /api/v1/services/food-config/:propertyId`: Retrieve food & mess configuration.
- `PUT /api/v1/services/food-config/:propertyId`: Update meal configuration (Owner/Warden).
- `POST /api/v1/services/laundry`: Log laundry request.
- `GET /api/v1/services/laundry`: List laundry requests scoped to property or resident.
- `PATCH /api/v1/services/laundry/:id`: Update status (processing, ready, delivered, cancelled).

## 4. Frontend Workspaces
- Workspace: `/workspace/operations/services`
- Linked tab from `/workspace/operations` main navigation.
- Tabbed interface: Housekeeping tasks, Food & mess config, Laundry request pipeline.
