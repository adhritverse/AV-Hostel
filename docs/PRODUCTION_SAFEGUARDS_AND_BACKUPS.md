# Production Safeguards & Backup Policy

## 1. GitHub Repository Safeguards (Manual Configuration Required)

YAML workflow declarations (`environment: production`, `permissions: contents: read`) do not enforce repository-level protection on their own. The following settings must be configured in **GitHub Repository → Settings**:

1. **Branch Protection (`main`):**
   - Require a pull request before merging (minimum 1 approval).
   - Require status checks to pass before merging:
     - `Backend CI (Test & Build)`
     - `Frontend CI (Lint, Test & Build)`
   - Do not allow bypassing the above settings (including administrators).
   - Restrict force pushes and branch deletions.

2. **GitHub Environment (`production`):**
   - Navigate to **Settings → Environments → `production`**.
   - Enable **Required reviewers** (minimum 1–2 designated maintainers) so `deploy-backend` and `deploy-frontend` in `.github/workflows/cd.yml` pause for manual approval before deploying.
   - Configure required secrets: `RENDER_DEPLOY_HOOK_URL`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

---

## 2. Production MongoDB Backup & Restore-to-Staging Procedure

### 2.1 Scope & Retention
`backend/scripts/backup-staging.ts` is scoped only to city-migration collections and is **not** a production backup solution. Production must use **MongoDB Atlas Continuous Cloud Backup** (or equivalent managed snapshot service) covering **all** collections:
- **Core:** `users`, `userRoleAssignments`, `permissionGrants`, `sessions`, `auditLogs`, `notifications`
- **Properties & Inventory:** `cities`, `ownerProfiles`, `properties`, `buildings`, `floors`, `rooms`, `beds`
- **Tenants & Bookings:** `enquiries`, `visits`, `bookings`, `tenants`, `allocations`, `agreements`, `tenantDocuments`
- **Finance:** `invoices`, `payments`, `deposits`, `expenses`, `subscriptions`
- **Operations & Support:** `complaints`, `maintenanceTasks`, `notices`, `visitors`, `attendance`, `moveOutRequests`, `supportTickets`

- **Retention:** Daily snapshots retained for 30 days; weekly snapshots for 12 weeks; Point-in-Time Recovery (PITR) oplog window of at least 7 days.
- **Encryption & Access Control:** At-rest AES-256 encryption with KMS-managed keys; in-transit TLS 1.2+; restore/download permissions restricted to designated infrastructure admins.

### 2.2 Tested Restore-to-Staging Procedure
1. Select target snapshot or PITR timestamp in MongoDB Atlas.
2. Restore to the **staging** cluster (never directly to production).
3. Run `cd backend && npm run preflight:staging` to verify connectivity and environment isolation.
4. Run read-only integrity checks (collection counts, recent `auditLogs`, `bookings`, `payments`).
5. Document restore duration (RTO) and data currency (RPO) in the quarterly recovery log.
