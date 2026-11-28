# Stage 1 Part 1.3: Owner Onboarding, Property Management & Verification

## 1. Executive Summary

Stage 1 Part 1.3 establishes the complete Hostel Owner onboarding journey, property management foundation, and multi-tier verification lifecycle. This implementation enforces strict role boundaries (`hostel_owner`, `platform_manager`, `super_admin`), multi-step verification status transitions with an immutable review audit trail, dual-mode KYC document uploads (direct secure Cloudinary file uploads with pre-signed authorization and manual asset fallback), anti-probing 404 security barriers, and city-scoped managerial verification oversight.

---

## 2. Architecture & Design Principles

### 2.1 Role & Authority Model
- **Authoritative Roles**:
  - `super_admin`: Global platform scope (`platform_all`). Authority to approve, reject, or request changes on any property worldwide, and audit all owner profiles.
  - `platform_manager`: Geographically scoped (`assigned_city`). Review and verification authority strictly restricted to properties located in manager's assigned cities. Rejects out-of-city access with `403 FORBIDDEN (CITY_SCOPE_VIOLATION)`.
  - `hostel_owner`: Scoped to `owned_property` and `own_record`. Can create owner profile, upload KYC documents, create/edit owned properties, configure inventory hierarchy, submit/resubmit properties for verification, and publish verified properties.
  - `property_manager_warden`: Operational wardens scoped to `assigned_property`.
  - `student_tenant`: Consumer/tenant role scoped to `own_record`.
- **Anti-Probing & Ownership Guard**:
  - Non-owners or foreign owners attempting to fetch or modify a property receive `404 NOT_FOUND (PROPERTY_NOT_FOUND)` instead of `403` to prevent enumeration and probing of private hostel assets.

---

## 3. Core Implementation Details

### 3.1 Owner Profile & KYC Onboarding
- **Backend Service**: `backend/src/modules/owners/services/owner-profile.service.ts`
  - `initializeProfile`: Creates empty profile scoped to active `hostel_owner` or `super_admin` role. Rejects non-owner roles with `403 FORBIDDEN` and prevents duplicate profile collisions.
  - `updateProfile`: Validates business details, contact email/phone, address, and city using Zod schema.
  - `attachKycDocument`: Adds KYC document metadata (`pan_card`, `aadhaar_card`, `business_registration`, `property_tax_receipt`, `utility_bill`, `trade_license`) with secure Cloudinary asset references.
  - `submitProfileForReview`: Advances KYC status from `unsubmitted` or `rejected` to `under_review`.
- **Frontend Experience**: `frontend/src/app/workspace/owner/profile/page.tsx`
  - Built with pure white base (`#ffffff`), hairline borders (`border-slate-200/80`), and macOS squircle cards (`rounded-xl`).
  - Dual-mode KYC document management:
    1. **Direct File Upload**: Uploads directly to Cloudinary using temporary upload signatures fetched from `/api/v1/uploads/signature` with client-side file size (<10MB) and MIME type validation (PDF, JPG, PNG, WebP).
    2. **Asset ID Fallback**: Allows attaching pre-uploaded or verified Cloudinary public IDs.

### 3.2 Property Lifecycle & Verification Audit Trail
- **Property Model**: `backend/src/database/models/properties/Property.ts`
  - Added `verificationHistory` array capturing all verification events:
    ```typescript
    interface IPropertyVerificationHistoryItem {
      status: 'unverified' | 'submitted' | 'under_review' | 'verified' | 'rejected' | 'changes_requested';
      decision: 'submit' | 'approve' | 'reject' | 'request_changes';
      reason?: string;
      actorId?: Types.ObjectId;
      occurredAt: Date;
    }
    ```
- **State Transition Matrix**:
  - `unverified` -> `submitted` (via `/api/v1/properties/:id/submit`)
  - `submitted` -> `under_review` (when Platform Manager / Super Admin opens review)
  - `under_review` -> `verified` / `rejected` / `changes_requested` (via `/api/v1/operations/verification/:propertyId/decision`)
  - `changes_requested` or `rejected` -> `submitted` (resubmission after corrections)
  - `verified` -> `published` (via `/api/v1/properties/:id/publish` once readiness criteria pass)
- **Immutable Operations & Audit**:
  - Every decision automatically appends to the property's `verificationHistory` and writes an immutable entry in the `AuditLogModel` collection.

### 3.3 Frontend Property Overview & Readiness Hub
- **Property Detail Page**: `frontend/src/app/workspace/properties/[propertyId]/page.tsx`
  - Complete hostel overview: property header with address, status pills, and publication toggle.
  - **Readiness Checklist**: Evaluates checklist progress (basic info, address, rules, photos, inventory) and displays readiness status.
  - **Verification Status Card**: Highlights official reviewer feedback, rejection/changes-requested notes, and provides one-click submission/resubmission controls.
  - **Verification Audit Trail**: Chronological event history showing all previous submissions, review decisions, reviewer notes, and timestamps.
  - **Photo Gallery & Inventory Navigation**: Fast shortcuts to manage rooms, beds, and media.
- **Owner Dashboard Section**: `frontend/src/components/dashboard/OwnerDashboardSection.tsx`
  - Embeds directly into `/workspace` for `hostel_owner` role.
  - Displays summary metrics: total hostels, verified hostels, pending reviews, action required, and KYC compliance status with an onboarding action checklist.

---

## 4. Security & Compliance Controls

1. **Role Verification Guard**: Privilege escalation prevented via strict role checks on owner profile initialization (`ROLE_KEYS.HOSTEL_OWNER`).
2. **City-Scope Isolation**: Platform Managers cannot inspect or verify properties outside their assigned cities.
3. **Anti-Probing**: Property retrieval and modification strictly scoped by owner identity. Foreign property requests return 404 rather than 403.
4. **Resubmission Audit Trail**: Previous reviewer decisions and reasons are preserved across resubmissions, preventing historical erasure.
5. **Direct Signed Uploads**: Files upload straight to Cloudinary without exposing cloud credentials or routing heavy binary files through the Node backend.
