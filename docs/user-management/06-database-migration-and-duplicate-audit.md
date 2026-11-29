# Database Migration & Duplicate Email Audit

## 1. Migration Script

Location: `backend/scripts/migrate-normalized-emails.ts`

### Execution Modes
- **Dry-run audit (default):**
  ```bash
  npm run tsx backend/scripts/migrate-normalized-emails.ts
  ```
- **Live backfill:**
  ```bash
  npm run tsx backend/scripts/migrate-normalized-emails.ts --execute
  ```

---

## 2. Integrity & Conflict Resolution Strategy

1. **Non-Destructive Guarantee:** Conflicting accounts sharing duplicate normalized emails are flagged for review and never automatically deleted or merged.
2. **Backfill:** Any existing user without `normalizedEmail` has the field populated via `normalizeEmail(user.email)`.
3. **Database Unique Index:** Enforces unique constraint on `normalizedEmail: 1`, preventing race conditions at the database level.
