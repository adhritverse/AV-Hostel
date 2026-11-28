import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { apiRouter } from '../src/routes';
import {
  TenantService,
  TenantNotFoundError,
  IneligiblePropertyError,
  InvalidBookingAssociationError,
  DuplicateTenantError,
  UnauthorizedTenantAccessError,
} from '../src/modules/tenants/services/tenant.service';
import {
  AllocationService,
  AllocationNotFoundError,
  BedAlreadyAllocatedError,
  TenantAlreadyAllocatedError,
  BedUnavailableError,
  InvalidAllocationStateError,
  UnauthorizedAllocationAccessError,
} from '../src/modules/tenants/services/allocation.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { errorHandler } from '../src/middleware/errorHandler';

describe('Tenant & Bed Allocation Foundation (Task 4.1)', () => {
  function createTestApp(authConfig?: {
    userId?: string;
    userContext?: UserAuthorizationContext;
  }) {
    const app = express();
    app.use(express.json());

    if (authConfig?.userId) {
      app.use((req, res, next) => {
        req.auth = {
          userId: authConfig.userId!,
          sessionId: 'test_session_tenant',
          claims: {},
        };
        if (authConfig.userContext) {
          req.userContext = authConfig.userContext;
        }
        next();
      });
    }

    app.use('/api/v1', apiRouter);
    app.use(errorHandler);
    return app;
  }

  const studentUserId = '507f1f77bcf86cd799439011';
  const studentClerkId = 'clerk_student_tenant_1';
  const ownerUserId = '609b1f77bcf86cd799439022';
  const ownerClerkId = 'clerk_owner_tenant_1';
  const validPropertyId = '709b1f77bcf86cd799439033';
  const validBedId = '809b1f77bcf86cd799439044';
  const newBedId = '809b1f77bcf86cd799439045';
  const validTenantId = '909b1f77bcf86cd799439055';
  const validAllocationId = '909b1f77bcf86cd799439066';
  const validBookingId = '909b1f77bcf86cd799439077';

  function createStudentContext(
    overrides?: Partial<UserAuthorizationContext>
  ): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW, { effect: 'allow' });

    return {
      internalUserId: studentUserId,
      clerkUserId: studentClerkId,
      email: 'student@example.com',
      displayName: 'Student User',
      userStatus: 'active',
      activeRole: ROLE_KEYS.STUDENT_TENANT,
      activeRoleAssignment: {
        assignmentId: 'assign_student_ten',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record',
        scopeIds: [],
      },
      availableRoleAssignments: [
        {
          assignmentId: 'assign_student_ten',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student / Tenant',
          scopeType: 'own_record',
          scopeIds: [],
        },
      ],
      explicitGrants: grants,
      ...overrides,
    };
  }

  function createOwnerContext(
    overrides?: Partial<UserAuthorizationContext>
  ): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW, { effect: 'allow' });

    return {
      internalUserId: ownerUserId,
      clerkUserId: ownerClerkId,
      email: 'owner@example.com',
      displayName: 'Hostel Owner',
      userStatus: 'active',
      activeRole: ROLE_KEYS.HOSTEL_OWNER,
      activeRoleAssignment: {
        assignmentId: 'assign_owner_ten',
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        roleName: 'Hostel Owner',
        scopeType: 'owned_property',
        scopeIds: [],
      },
      availableRoleAssignments: [],
      explicitGrants: grants,
      ...overrides,
    };
  }

  const sampleTenant = {
    id: validTenantId,
    userId: studentUserId,
    propertyId: validPropertyId,
    bookingId: validBookingId,
    profileSnapshot: {
      fullName: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
      phone: '+919876543210',
      idProofType: 'college_id',
      idProofNumber: 'COL2026-88',
    },
    emergencyContact: {
      name: 'Anil Sharma',
      relationship: 'Father',
      phone: '+919876543211',
    },
    status: 'active' as const,
    property: {
      id: validPropertyId,
      name: 'Sunrise Luxury PG',
      slug: 'sunrise-luxury-pg-bengaluru',
      city: 'Bengaluru',
      locality: 'Koramangala',
      address: '100 Feet Road, 4th Block',
    },
    createdAt: new Date('2026-11-22T10:00:00.000Z'),
    updatedAt: new Date('2026-11-22T10:00:00.000Z'),
  };

  const sampleAllocation = {
    id: validAllocationId,
    tenantId: validTenantId,
    propertyId: validPropertyId,
    bedId: validBedId,
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    endDate: new Date('2027-05-31T00:00:00.000Z'),
    status: 'active' as const,
    checkInAt: new Date('2026-12-01T10:00:00.000Z'),
    notes: 'Standard academic semester bed allocation.',
    bed: {
      id: validBedId,
      bedCode: 'B-101-A',
      roomId: 'room_101',
      rentAmountMinor: 1200000,
      depositAmountMinor: 2400000,
    },
    tenant: {
      id: validTenantId,
      fullName: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
      phone: '+919876543210',
      status: 'active',
    },
    createdAt: new Date('2026-11-22T10:30:00.000Z'),
    updatedAt: new Date('2026-11-22T10:30:00.000Z'),
  };

  // =========================================================================
  // 1. TENANT CREATION & CONVERSION (SRS §4.4, §9.1, Table 23)
  // =========================================================================
  describe('1. Create Tenant API: POST /api/v1/tenants', () => {
    it('should allow Owner to create a tenant record with profile snapshot (HTTP 201)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = TenantService.createTenant;
      TenantService.createTenant = async (ctx, dto) => {
        assert.strictEqual(dto.propertyId, validPropertyId);
        assert.strictEqual(dto.profileSnapshot.fullName, 'Rahul Sharma');
        return sampleTenant;
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            profileSnapshot: {
              fullName: 'Rahul Sharma',
              email: 'rahul.sharma@example.com',
              phone: '+919876543210',
              idProofType: 'college_id',
              idProofNumber: 'COL2026-88',
            },
            emergencyContact: {
              name: 'Anil Sharma',
              relationship: 'Father',
              phone: '+919876543211',
            },
            status: 'active',
          }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.tenant.id, validTenantId);
        assert.strictEqual(body.data.tenant.status, 'active');
      } finally {
        server.close();
        TenantService.createTenant = originalCreate;
      }
    });

    it('should reject unauthenticated request with HTTP 401', async () => {
      const app = createTestApp();

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            profileSnapshot: {
              fullName: 'Rahul Sharma',
              email: 'rahul@example.com',
            },
          }),
        });

        assert.strictEqual(res.status, 401);
      } finally {
        server.close();
      }
    });

    it('should reject unauthorized role (e.g. Student) with HTTP 403', async () => {
      const studentCtx = createStudentContext();
      const app = createTestApp({ userId: studentClerkId, userContext: studentCtx });

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            profileSnapshot: {
              fullName: 'Rahul Sharma',
              email: 'rahul@example.com',
            },
          }),
        });

        assert.strictEqual(res.status, 403);
      } finally {
        server.close();
      }
    });

    it('should reject duplicate tenant creation for the same booking with HTTP 409 DUPLICATE_TENANT', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = TenantService.createTenant;
      TenantService.createTenant = async () => {
        throw new DuplicateTenantError();
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            bookingId: validBookingId,
            profileSnapshot: {
              fullName: 'Rahul Sharma',
              email: 'rahul@example.com',
            },
          }),
        });

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'DUPLICATE_TENANT');
      } finally {
        server.close();
        TenantService.createTenant = originalCreate;
      }
    });

    it('should reject unconfirmed booking association with HTTP 400 INVALID_BOOKING_ASSOCIATION', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = TenantService.createTenant;
      TenantService.createTenant = async () => {
        throw new InvalidBookingAssociationError('Booking must be accepted or confirmed.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            bookingId: validBookingId,
            profileSnapshot: {
              fullName: 'Rahul Sharma',
              email: 'rahul@example.com',
            },
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'INVALID_BOOKING_ASSOCIATION');
      } finally {
        server.close();
        TenantService.createTenant = originalCreate;
      }
    });

    it('Validation: rejects missing required profile snapshot fields with HTTP 400', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            profileSnapshot: {
              fullName: '', // empty name
              email: 'invalid-email',
            },
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });
  });

  // =========================================================================
  // 2. TENANT RETRIEVAL & SCOPE ISOLATION (SRS Table 11, Table 23)
  // =========================================================================
  describe('2. Tenant Retrieval API: GET /api/v1/tenants and /:id', () => {
    it('Owner retrieves tenant list for owned properties', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalList = TenantService.listTenants;
      TenantService.listTenants = async (ctx, q) => {
        assert.strictEqual(ctx.activeRole, ROLE_KEYS.HOSTEL_OWNER);
        return {
          tenants: [sampleTenant],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants`, {
          method: 'GET',
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.length, 1);
        assert.strictEqual(body.meta.pagination.total, 1);
      } finally {
        server.close();
        TenantService.listTenants = originalList;
      }
    });

    it('Anti-probing 404: returns HTTP 404 for foreign or out-of-scope tenant ID (SRS §5.3)', async () => {
      const studentCtx = createStudentContext();
      const app = createTestApp({ userId: studentClerkId, userContext: studentCtx });

      const originalGet = TenantService.getTenantById;
      TenantService.getTenantById = async () => {
        throw new TenantNotFoundError();
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants/507f1f77bcf86cd799439099`, {
          method: 'GET',
        });

        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'TENANT_NOT_FOUND');
      } finally {
        server.close();
        TenantService.getTenantById = originalGet;
      }
    });
  });

  // =========================================================================
  // 3. TENANT UPDATES (SRS Table 23)
  // =========================================================================
  describe('3. Update Tenant API: PATCH /api/v1/tenants/:id', () => {
    it('Owner updates tenant status and emergency contact', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalUpdate = TenantService.updateTenant;
      TenantService.updateTenant = async (tId, dto, ctx) => {
        assert.strictEqual(tId, validTenantId);
        return {
          ...sampleTenant,
          status: 'inactive',
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants/${validTenantId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'inactive',
          }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.tenant.status, 'inactive');
      } finally {
        server.close();
        TenantService.updateTenant = originalUpdate;
      }
    });

    it('Rejects Student attempting to modify privileged status field with HTTP 403', async () => {
      const studentCtx = createStudentContext();
      const app = createTestApp({ userId: studentClerkId, userContext: studentCtx });

      const originalUpdate = TenantService.updateTenant;
      TenantService.updateTenant = async () => {
        throw new UnauthorizedTenantAccessError('Students cannot modify tenant status.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants/${validTenantId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'active',
          }),
        });

        assert.strictEqual(res.status, 403);
      } finally {
        server.close();
        TenantService.updateTenant = originalUpdate;
      }
    });

    it('Owner updates tenant move-in and expected move-out dates with HTTP 200', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const moveIn = '2026-12-01T00:00:00.000Z';
      const expectedMoveOut = '2027-05-31T00:00:00.000Z';

      const originalUpdate = TenantService.updateTenant;
      TenantService.updateTenant = async (tId, dto, ctx) => {
        assert.strictEqual(tId, validTenantId);
        assert.strictEqual(dto.moveInDate, moveIn);
        assert.strictEqual(dto.expectedMoveOutDate, expectedMoveOut);
        return {
          ...sampleTenant,
          moveInDate: new Date(moveIn),
          expectedMoveOutDate: new Date(expectedMoveOut),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/tenants/${validTenantId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            moveInDate: moveIn,
            expectedMoveOutDate: expectedMoveOut,
          }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.ok(body.data.tenant.moveInDate);
      } finally {
        server.close();
        TenantService.updateTenant = originalUpdate;
      }
    });
  });

  // =========================================================================
  // 4. BED ALLOCATION CREATION (SRS §9.1, §9.2, Table 23)
  // =========================================================================
  describe('4. Create Bed Allocation API: POST /api/v1/allocations', () => {
    it('should allocate bed to tenant and mark bed occupied (HTTP 201)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = AllocationService.createAllocation;
      AllocationService.createAllocation = async (ctx, dto) => {
        assert.strictEqual(dto.tenantId, validTenantId);
        assert.strictEqual(dto.bedId, validBedId);
        return sampleAllocation;
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: validTenantId,
            bedId: validBedId,
            startDate: '2026-12-01T00:00:00.000Z',
            endDate: '2027-05-31T00:00:00.000Z',
            notes: 'Standard academic semester bed allocation.',
          }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.allocation.id, validAllocationId);
        assert.strictEqual(body.data.allocation.status, 'active');
      } finally {
        server.close();
        AllocationService.createAllocation = originalCreate;
      }
    });

    it('should reject allocating already actively allocated bed with HTTP 409 BED_ALREADY_ALLOCATED (SRS §9.1)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = AllocationService.createAllocation;
      AllocationService.createAllocation = async () => {
        throw new BedAlreadyAllocatedError();
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: validTenantId,
            bedId: validBedId,
            startDate: '2026-12-01T00:00:00.000Z',
          }),
        });

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'BED_ALREADY_ALLOCATED');
      } finally {
        server.close();
        AllocationService.createAllocation = originalCreate;
      }
    });

    it('should reject allocating tenant who already has active allocation with HTTP 409 TENANT_ALREADY_ALLOCATED', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = AllocationService.createAllocation;
      AllocationService.createAllocation = async () => {
        throw new TenantAlreadyAllocatedError();
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: validTenantId,
            bedId: validBedId,
            startDate: '2026-12-01T00:00:00.000Z',
          }),
        });

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'TENANT_ALREADY_ALLOCATED');
      } finally {
        server.close();
        AllocationService.createAllocation = originalCreate;
      }
    });
  });

  // =========================================================================
  // 5. BED TRANSFER API (SRS Table 23)
  // =========================================================================
  describe('5. Bed Transfer API: POST /api/v1/allocations/:id/transfer', () => {
    it('should transfer bed preserving allocation history (HTTP 200)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalTransfer = AllocationService.transferAllocation;
      AllocationService.transferAllocation = async (aId, dto, ctx) => {
        assert.strictEqual(aId, validAllocationId);
        assert.strictEqual(dto.newBedId, newBedId);
        return {
          ...sampleAllocation,
          id: 'new_alloc_123',
          bedId: newBedId,
          previousAllocationId: validAllocationId,
          status: 'active',
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations/${validAllocationId}/transfer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            newBedId,
            notes: 'Transferred to single room on 2nd floor.',
          }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.allocation.previousAllocationId, validAllocationId);
      } finally {
        server.close();
        AllocationService.transferAllocation = originalTransfer;
      }
    });

    it('should reject transfer on non-active allocation with HTTP 400', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalTransfer = AllocationService.transferAllocation;
      AllocationService.transferAllocation = async () => {
        throw new InvalidAllocationStateError(
          "Cannot transfer allocation in status 'completed'. Only active allocations can be transferred."
        );
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations/${validAllocationId}/transfer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            newBedId,
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'INVALID_ALLOCATION_STATE');
      } finally {
        server.close();
        AllocationService.transferAllocation = originalTransfer;
      }
    });
  });

  // =========================================================================
  // 6. ALLOCATION END / CHECKOUT (SRS §4.7, Table 23)
  // =========================================================================
  describe('6. End Allocation API: POST /api/v1/allocations/:id/end', () => {
    it('should end active allocation upon checkout and release bed (HTTP 200)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalEnd = AllocationService.endAllocation;
      AllocationService.endAllocation = async (aId, dto, ctx) => {
        assert.strictEqual(aId, validAllocationId);
        return {
          ...sampleAllocation,
          status: 'completed',
          checkOutAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations/${validAllocationId}/end`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            notes: 'Checkout completed; room keys handed over.',
          }),
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.allocation.status, 'completed');
      } finally {
        server.close();
        AllocationService.endAllocation = originalEnd;
      }
    });
  });

  // =========================================================================
  // 7. ALLOCATION RETRIEVAL & SCOPE ISOLATION (SRS Table 11, Table 23)
  // =========================================================================
  describe('7. Allocation Retrieval API: GET /api/v1/allocations and /:id', () => {
    it('Owner lists allocations within owned property scope', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalList = AllocationService.listAllocations;
      AllocationService.listAllocations = async (ctx, q) => {
        assert.strictEqual(ctx.activeRole, ROLE_KEYS.HOSTEL_OWNER);
        return {
          allocations: [sampleAllocation],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations`, {
          method: 'GET',
        });

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.length, 1);
      } finally {
        server.close();
        AllocationService.listAllocations = originalList;
      }
    });

    it('Anti-probing 404: returns HTTP 404 for foreign allocation ID (SRS §5.3)', async () => {
      const studentCtx = createStudentContext();
      const app = createTestApp({ userId: studentClerkId, userContext: studentCtx });

      const originalGet = AllocationService.getAllocationById;
      AllocationService.getAllocationById = async () => {
        throw new AllocationNotFoundError();
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/allocations/507f1f77bcf86cd799439099`, {
          method: 'GET',
        });

        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error.code, 'ALLOCATION_NOT_FOUND');
      } finally {
        server.close();
        AllocationService.getAllocationById = originalGet;
      }
    });
  });
});
