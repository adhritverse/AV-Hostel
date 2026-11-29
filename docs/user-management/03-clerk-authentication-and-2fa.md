# Clerk Authentication, Email OTP & Two-Factor Authentication (2FA)

## 1. Authentication Authority Principle

Clerk serves as the single source of truth for:
- Identity verification and credentials.
- Email verification via OTP.
- Multi-factor authentication (MFA / 2FA) challenges.
- Password complexity, brute-force protection, and reset workflows.

The application backend never stores plaintext passwords, raw OTP tokens, or credential secrets.

---

## 2. Public Registration Flow

1. User submits registration details via Clerk `SignUp` component.
2. Clerk dispatches an email OTP verification challenge.
3. User verifies the 6-digit OTP code.
4. On successful completion, Clerk issues an authenticated session token with `email_verified: true`.
5. Upon the first API request to the backend (`loadUserContextMiddleware`), `UserService.reconcileOrCreateUser` reads the verified Clerk claims.
6. The user is registered locally with:
   - Unique `clerkUserId`.
   - Strictly normalized email (`normalizedEmail`).
   - Default role `student_tenant` with `own_record` scope.
7. Any client-sent role parameters (`super_admin`, `hostel_owner`, etc.) are ignored.

---

## 3. Two-Factor Authentication (2FA) & Privileged Access

- **Clerk Configuration:** Second factor authentication (Email OTP or Authenticator App TOTP) is managed via Clerk Dashboard settings.
- **Account Recovery:** Super Admin can trigger administrative account recovery (`POST /api/v1/admin/users/:id/recovery`), which dispatches a verified password reset procedure to the user's registered email via Clerk's verified workflow.
