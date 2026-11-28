# Stage 1 Part 1.5: Student Discovery & Marketplace

## 1. Executive Summary

Stage 1 Part 1.5 implements the complete Student / Tenant discovery journey for finding, filtering, reviewing, saving, and enquiring about verified student accommodation.

Public discovery is open and unauthenticated for browsing and filtering. Actions requiring personal ownership (bookmarking, scheduling visits, creating enquiries, submitting bookings) require Clerk authentication and are strictly isolated to the student's own record. Unverified, draft, rejected, or suspended properties are strictly excluded by server-side query boundaries.

---

## 2. Listing Eligibility & Publication Boundary

### 2.1 Authoritative Verification Filter
Properties appear in marketplace listings if and only if:
1. `status === 'active'` (must be published by the owner).
2. `verificationStatus === 'verified'` (must be approved by Platform Manager / Super Admin).
3. `isDeleted !== true` (cannot be soft-deleted).

Properties with status `draft`, `unverified`, `submitted`, `under_review`, `rejected`, `changes_requested`, or `suspended` are completely excluded from public search results and return `404 NOT_FOUND` on detail slug lookups.

### 2.2 Live Bed Availability Calculation
- Bed availability is calculated in real time using the authoritative `BedModel` index.
- Only beds with status `available` are counted toward public availability. Beds that are `held`, `reserved`, `booked`, `occupied`, `notice_period`, `maintenance`, or `blocked` are excluded from available bed counts.
- Batch query aggregation groups bed counts across paginated properties in a single database round-trip, preventing N+1 queries.

---

## 3. Marketplace Capabilities & Endpoints

### 3.1 Public Discovery & Search
- **Endpoint**: `GET /api/v1/marketplace/properties`
- **Rate Limiting**: Protected by `publicMarketplaceRateLimiter` (100 requests per 15 minutes per IP).
- **Supported Filtering Dimensions**:
  - `search`: Safe ReDoS-escaped text search across property name, locality, city, and address.
  - `city`: Exact case-insensitive city match.
  - `locality`: Case-insensitive locality filter.
  - `propertyType`: `hostel`, `pg`, `flat`, `apartment`.
  - `genderCategory`: `boys`, `girls`, `coed`.
  - `amenities`: Array of required amenities using MongoDB `$all`.
  - `availableOnly`: Filters properties that currently have at least one `available` bed.
  - `minPrice` / `maxPrice`: Evaluated server-side in integer minor units (paise).
  - `sortBy` & `sortOrder`: Sorting by newest, price, or name.

### 3.2 Property Detail & Room Selection
- **Endpoint**: `GET /api/v1/marketplace/properties/:slug`
- **Exposed Attributes**:
  - Property description, address, amenities, and property rules.
  - Curated public photo gallery (strictly excluding private owner KYC documents).
  - Building/Floor/Room/Bed inventory summary with sharing types, capacities, room numbers, and per-bed pricing in minor units.
  - Verification badge and operational policies.

### 3.3 Saved Properties (Bookmarks)
- **Endpoints**:
  - `POST /api/v1/saved-properties/:propertyId`: Save property to student favorites.
  - `GET /api/v1/saved-properties`: Retrieve paginated saved properties for authenticated student.
  - `GET /api/v1/saved-properties/:propertyId`: Check if a property is currently bookmarked.
  - `DELETE /api/v1/saved-properties/:propertyId`: Remove saved property.
- **Security & Privacy**:
  - Strictly scoped to `ROLE_KEYS.STUDENT_TENANT` with `own_record` scope.
  - Students cannot view or modify another student's saved properties.

---

## 4. Frontend Experience

1. **Marketplace Catalog (`/marketplace`)**:
   - Modern pure white canvas (`#ffffff`), hairline borders, and responsive grid layout.
   - Real-time search and filter controls for city, gender category, accommodation type, and availability.
   - Interactive bookmark toggling directly from listing cards with optimistic feedback.
   - Pagination controls and mobile-friendly filter panel.
2. **Property Details Page (`/marketplace/[slug]`)**:
   - Photo viewer carousel with thumbnails and category tags.
   - Room and bed configuration selector displaying bed codes, sharing types, and prices.
   - Modals for submitting enquiries, requesting property visits, and initiating bookings.
3. **Saved Accommodations Hub (`/workspace/saved`)**:
   - Dedicated bookmark manager for students to track and review shortlisted hostels.
