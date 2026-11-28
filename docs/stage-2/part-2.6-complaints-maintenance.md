# Stage 2 — Part 2.6: Complaints & Maintenance Management

## 1. Overview & Objectives

Part 2.6 implements the complete operational resolution workflows for resident grievances and physical facility maintenance tasks in AV-Hostel.

### Core Objectives:
- **Tenant Complaint Submission**: Residents submit issues for their active stay categorized across key facilities (`plumbing`, `electrical`, `carpentry`, `cleaning`, `wifi_internet`, `food_mess`, `security`, `noise_disturbance`, `pest_control`, `other`) with severity priority and photo/document attachments.
- **Complaint Lifecycle & State Machine**: `open` → `assigned` → `in_progress` → `resolved` → `closed` (with student `reopen` workflow).
- **Maintenance Task Execution**: Generation of maintenance work orders with category, priority, vendor assignment, estimated/actual cost in integer minor units, and completion proof assets.
- **Inventory Locking & Unlocking**: Linking maintenance tasks to specific rooms or beds automatically updates `bed.status` to `maintenance`, preventing inappropriate booking or allocation. Upon completion/cancellation, the bed is safely returned to `available`.
- **Role Boundaries & Scope**:
  - `student_tenant`: Create complaints, view own complaint history, and reopen resolved complaints within allowed grace period. Cannot resolve or view internal staff notes.
  - `hostel_owner` & `property_manager_warden`: Full management within authorized property scope.

---

## 2. Complaint & Maintenance State Machines

```mermaid
stateDiagram-v2
    [*] --> open: Tenant Submits Complaint
    open --> assigned: Assigned to Staff / Vendor
    assigned --> in_progress: Work Commenced
    in_progress --> resolved: Work Verified with Resolution Notes
    resolved --> closed: Tenant Confirms Resolution
    resolved --> open: Tenant Reopens with Reopen Reason
    closed --> [*]: Terminal State

    [*] --> TaskOpen: Maintenance Task Created (Locks Bed to 'maintenance')
    TaskOpen --> TaskAssigned: Assigned to Vendor
    TaskAssigned --> TaskInProgress: Work Underway
    TaskInProgress --> TaskCompleted: Work Completed with Proof (Restores Bed to 'available')
    TaskOpen --> TaskCancelled: Cancelled with Reason (Restores Bed to 'available')
```

---

## 3. API Endpoints

| Method | Endpoint | Description | Permissions Required |
|---|---|---|---|
| `POST` | `/api/v1/complaints` | Submit tenant complaint with attachments | `complaints:manage` |
| `GET` | `/api/v1/complaints` | List complaints within caller scope | `complaints:view` |
| `GET` | `/api/v1/complaints/:id` | View complaint detail and event timeline | `complaints:view` |
| `PATCH` | `/api/v1/complaints/:id` | Assign, update status, resolve, or reopen complaint | `complaints:manage` |
| `POST` | `/api/v1/complaints/:id/events` | Add progress note or comment to timeline | `complaints:manage` |
| `POST` | `/api/v1/maintenance-tasks` | Create maintenance task (Locks bed to maintenance) | `maintenance:manage` |
| `GET` | `/api/v1/maintenance-tasks` | List maintenance tasks with filters | `maintenance:view` |
| `GET` | `/api/v1/maintenance-tasks/:id` | View maintenance task detail and costs | `maintenance:view` |
| `PATCH` | `/api/v1/maintenance-tasks/:id` | Update status, assign vendor, or mark complete with proof | `maintenance:manage` |
