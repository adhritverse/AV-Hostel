# Stage 4 Part 4.1: Performance & Aggregation Scalability Audit

## 1. MongoDB Query & Aggregation Pipeline Analysis

### 1.1 Index Support & Recommendations
1. **BedModel**:
   - Existing compound index: `{ propertyId: 1, status: 1 }`
   - Optimal for: Scoped bed status aggregations (`$match: { propertyId: { $in: propertyIds } }, $group: { _id: '$status' }`).
2. **PropertyModel**:
   - Existing indexes: `{ city: 1 }`, `{ ownerId: 1 }`, `{ isDeleted: 1 }`.
   - Optimal for: Filtering properties by owner, city, and verification status.
3. **InvoiceModel & ManualPaymentModel**:
   - Recommended compound indexes: `{ propertyId: 1, status: 1, paymentDate: 1 }` and `{ propertyId: 1, status: 1, createdAt: 1 }`.
   - Allows index-covered aggregation for rent collection and invoice totals.
4. **AllocationModel & TenantModel**:
   - Indexes on `{ propertyId: 1, status: 1 }` and `{ tenantId: 1, status: 1 }` ensure immediate lookups for resident counts and student allocations.

### 1.2 Unbounded Query Protections
- **Report Export Limits**: All queries in `ReportExportService` enforce a query limit (`limit <= 5000`, default `1000`) preventing server memory exhaustion.
- **Date Range Cap**: Maximum custom query range capped at 366 days, eliminating multi-year unbounded table scans.
- **Parallel Query Dispatch**: Aggregation queries across independent collections (beds, bookings, complaints, maintenance, invoices) are executed concurrently using `Promise.all` to minimize HTTP request latency.

## 2. Caching Strategy Advisory
- As mandated by the Stage 4.1 protocol, caching has deliberately not been added until cache invalidation triggers and role-specific cache isolation are fully established in future milestones.
