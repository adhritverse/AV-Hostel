# API & Permission Matrix: User Management & Authentication

## 1. Administrative User Management APIs (`/api/v1/admin`)

| Endpoint | Method | Required Role | Scope | Description |
|---|---|---|---|---|
| `/api/v1/admin/dashboard` | `GET` | `super_admin` | `platform_all` | Aggregated platform metrics and KPIs. |
| `/api/v1/admin/users` | `GET` | `super_admin` | `platform_all` | Search, filter, and paginate platform users. |
| `/api/v1/admin/users` | `POST` | `super_admin` | `platform_all` | Provision user administratively with initial role. |
| `/api/v1/admin/users/:id` | `GET` | `super_admin` | `platform_all` | Detailed user inspection with role assignments. |
| `/api/v1/admin/users/:id` | `PATCH` | `super_admin` | `platform_all` | Administrative update of profile fields. |
| `/api/v1/admin/users/:id` | `DELETE` | `super_admin` | `platform_all` | Safe deletion or soft-deactivation (preserving financial history). |
| `/api/v1/admin/users/:id/status` | `PATCH` | `super_admin` | `platform_all` | Suspend or reactivate user (with self-lockout guard). |
| `/api/v1/admin/users/:id/roles` | `POST` | `super_admin` | `platform_all` | Assign role with scope parameters. |
| `/api/v1/admin/users/:id/roles/:roleKey` | `DELETE` | `super_admin` | `platform_all` | Revoke role assignment (with self-lockout guard). |
| `/api/v1/admin/users/:id/sessions` | `GET` | `super_admin` | `platform_all` | List active and historical sessions for user. |
| `/api/v1/admin/users/:id/sessions/revoke-all` | `POST` | `super_admin` | `platform_all` | Revoke all active sessions for user. |
| `/api/v1/admin/users/:id/recovery` | `POST` | `super_admin` | `platform_all` | Trigger password recovery procedure via Clerk. |

---

## 2. Session Management APIs (`/api/v1/sessions`)

| Endpoint | Method | Required Auth | Description |
|---|---|---|---|
| `/api/v1/sessions/me` | `GET` | Authenticated | List calling user's active/recent sessions. |
| `/api/v1/sessions/touch` | `POST` | Authenticated | Register device metadata and enforce single active session. |
| `/api/v1/sessions/revoke-current` | `POST` | Authenticated | Logout current device session. |
