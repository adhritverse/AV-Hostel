# AV-Hostel User Management, Authentication & Security Architecture

## 1. System Architecture

The AV-Hostel user management system couples Clerk Identity Management with an internal MongoDB authoritative role-based access control (RBAC) engine and active session registry.

### Core Architecture Components

1. **Identity & Authentication Authority:** Clerk handles password policies, email OTP verification, 2FA factors, and session issuance.
2. **Normalized Local Identity:** `UserModel` stores unique `clerkUserId` and `normalizedEmail` (RFC-compliant lowercase, whitespace trimmed, preservation of + aliases).
3. **Internal RBAC Authority:** `UserRoleAssignmentModel` manages role keys (`super_admin`, `platform_manager`, `hostel_owner`, `property_manager_warden`, `student_tenant`) and authority scopes (`platform_all`, `assigned_city`, `owned_property`, `assigned_property`, `own_record`).
4. **Single-Session Registry:** `UserSessionModel` enforces a single active browser/device login per account. When a new login occurs, older sessions are atomically marked revoked (`REPLACED_BY_NEW_LOGIN`) and rejected by backend middleware with HTTP 401 `SESSION_REPLACED`.
5. **Super Admin Command Center:** Re-architected `/workspace/users` utilizing the dedicated `AdminShell` design system with complete CRUD operations, drawers for detailed inspection, role management, session tracking/revocation, and zero full-page reloads.

---

## 2. Security Safeguards

- **Self-Suspension Guard:** Super Admins cannot suspend their own account.
- **Self-Lockout Guard:** Super Admins cannot revoke the `super_admin` role from their own identity.
- **Sole Super Admin Guard:** The system rejects deleting or deactivating the last remaining active Super Admin.
- **Financial & Operational History Integrity:** Accounts with existing bookings, tenants, invoices, or properties cannot be hard deleted. They are safely transitioned to suspended status with inactive roles to preserve financial and audit history.
- **Student-Only Public Registration:** Self-registration via Clerk automatically resolves strictly to `student_tenant`. Client-supplied role claims are rejected.
