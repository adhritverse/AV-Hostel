# Single Active Session Enforcement Architecture

## 1. Single-Session Policy

**Policy:** The latest successful authentication replaces any prior active device/browser sessions.
Multiple tabs within the same browser session share the same Clerk session token and remain valid.

---

## 2. Server-Side Session Registry (`UserSessionModel`)

Fields:
- `userId`: Reference to local `UserModel`.
- `clerkUserId`: Stable identity key.
- `clerkSessionId`: Unique Clerk session identifier.
- `sessionVersion`: Monotonically increasing version counter.
- `deviceLabel`: Device / client identifier.
- `browser`: Detected browser.
- `operatingSystem`: Client operating system.
- `ipAddressHash`: Anonymized SHA-256 IP hash prefix.
- `lastSeenAt`: Timestamp of latest API touch.
- `revokedAt`: Timestamp of session termination.
- `revocationReason`: Reason for revocation (e.g. `REPLACED_BY_NEW_LOGIN`, `USER_LOGOUT`, `ADMIN_MANUAL_REVOCATION`).
- `isActive`: Boolean flag for fast indexing.

---

## 3. Enforcement Workflow

1. **Session Touch / Registration:**
   - Frontend invokes `POST /api/v1/sessions/touch` on login or initial workspace load.
   - Any previous active sessions for the same `clerkUserId` with a differing `clerkSessionId` are updated to `isActive: false`, `revocationReason: 'REPLACED_BY_NEW_LOGIN'`.
   - If `@clerk/express` has a configured secret key, remote session revocation is requested via Clerk SDK.
2. **Request Interception (`loadUserContextMiddleware`):**
   - For every protected request with `req.auth.sessionId`, `SessionService.validateActiveSession` verifies active status in MongoDB.
   - If session is marked revoked with reason `REPLACED_BY_NEW_LOGIN`, the request is terminated with HTTP 401 `SESSION_REPLACED`.
3. **Frontend Handling:**
   - Replaced sessions present user feedback: *"Your account was signed in on another device. This session has been securely signed out."*
