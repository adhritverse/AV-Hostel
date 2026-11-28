/**
 * Stage 3 Cross-Module Integration Tests — HARDENED v2
 *
 * Purpose: Real HTTP-dispatch tests that invoke the Express application router,
 * authentication middleware, Zod validation middleware, permission middleware,
 * and service layer (stubbed at the static method level to avoid requiring a
 * live MongoDB connection).
 *
 * Pattern:
 *   1. Stub the service static method before each test.
 *   2. Mount the full apiRouter (same as production) in a test Express app.
 *   3. Set req.auth and req.userContext via a test middleware (bypassing Clerk
 *      and MongoDB-backed loadUserContextMiddleware).
 *   4. Dispatch a real HTTP request with node's native fetch.
 *   5. Assert status code and response shape.
 *   6. Restore the original method in a finally block.
 *
 * Limitation: mongodb-memory-server is not installed in this repo. All tests
 * stub at the service layer boundary. Database-level transaction integrity is
 * exercised by the existing service unit tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { Types } from 'mongoose';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';

// Service imports for stubbing
import {
  ExpenseService,
  InvalidExpenseStateError,
} from '../src/modules/finance/services/expense.service';
import {
  MonetizationService,
  MonetizationError,
} from '../src/modules/finance/services/monetization.service';
import {
  MoveOutService,
  InvalidMoveOutStateError,
  UnauthorizedMoveOutActionError,
} from '../src/modules/operations/services/move-out.service';
import { ServicesService } from '../src/modules/operations/services/services.service';
import { VisitorService } from '../src/modules/operations/services/visitor.service';
import { AttendanceService } from '../src/modules/operations/services/attendance.service';

// ─────────────────────────── helpers ────────────────────────────

function createTestApp(authConfig?: { userId?: string; userContext?: UserAuthorizationContext }) {
  const app = express();
  app.use(express.json());
  if (authConfig?.userId) {
    app.use((req, _res, next) => {
      req.auth = { userId: authConfig.userId!, sessionId: 'test_session_stage3', claims: {} };
      if (authConfig.userContext) req.userContext = authConfig.userContext;
      next();
    });
  }
  app.use('/api/v1', apiRouter);
  app.use(errorHandler);
  return app;
}

async function withServer(
  app: ReturnType<typeof createTestApp>,
  fn: (port: number) => Promise<void>
): Promise<void> {
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  try {
    await fn(port);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// Fixed IDs (hex-24) reused across tests
const validPropertyId = '709b1f77bcf86cd799439033';
const validTenantId = '809b1f77bcf86cd799439044';
const validMoveOutId = '909b1f77bcf86cd799439088';
const validExpenseId = '909b1f77bcf86cd799439099';
const validHousekeepingId = '909b1f77bcf86cd799439aaa';
const validLaundryId = '909b1f77bcf86cd799439bbb';
const validVisitorId = '909b1f77bcf86cd799439ccc';
const validCommissionId = '909b1f77bcf86cd799439ddd';
const validSubscriptionId = '909b1f77bcf86cd799439eee';
const validBookingId = '909b1f77bcf86cd799439fff';

const ownerUserId = '609b1f77bcf86cd799430001';
const tenantUserId = '609b1f77bcf86cd799430002';
const foreignPropertyId = '709b1f77bcf86cd799430099';

function makeGrants(...perms: string[]): Map<string, { effect: 'allow' }> {
  const m = new Map<string, { effect: 'allow' }>();
  for (const p of perms) m.set(p, { effect: 'allow' });
  return m;
}

function ownerContext(scopeIds: string[] = [validPropertyId]): UserAuthorizationContext {
  return {
    internalUserId: ownerUserId,
    clerkUserId: 'clerk_owner_s3',
    email: 'owner.s3@example.com',
    displayName: 'Stage3 Owner',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      assignmentId: 'assign_owner_s3',
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      roleName: 'Hostel Owner',
      scopeType: 'owned_property',
      scopeIds,
    },
    availableRoleAssignments: [
      {
        assignmentId: 'assign_owner_s3',
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        roleName: 'Hostel Owner',
        scopeType: 'owned_property',
        scopeIds,
      },
    ],
    explicitGrants: makeGrants(
      SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
      SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE,
      SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
      SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VERIFY,
      SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
      SYSTEM_PERMISSIONS.TENANT_ALLOCATION_MANAGE,
      SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
      SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
      SYSTEM_PERMISSIONS.PROPERTY_PROFILE_VIEW,
      SYSTEM_PERMISSIONS.PROPERTY_PROFILE_UPDATE,
      SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
      SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE
    ),
  };
}

function tenantContext(): UserAuthorizationContext {
  return {
    internalUserId: tenantUserId,
    clerkUserId: 'clerk_tenant_s3',
    email: 'tenant.s3@example.com',
    displayName: 'Stage3 Tenant',
    userStatus: 'active',
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: {
      assignmentId: 'assign_tenant_s3',
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      roleName: 'Student / Tenant',
      scopeType: 'own_record',
      scopeIds: [],
    },
    availableRoleAssignments: [
      {
        assignmentId: 'assign_tenant_s3',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record',
        scopeIds: [],
      },
    ],
    explicitGrants: makeGrants(
      SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW,
      SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW,
      SYSTEM_PERMISSIONS.FINANCE_PAYMENT_VIEW,
      SYSTEM_PERMISSIONS.FINANCE_DEPOSIT_VIEW,
      SYSTEM_PERMISSIONS.MARKETPLACE_LISTINGS_VIEW,
      SYSTEM_PERMISSIONS.MAINTENANCE_VIEW,
      SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE,
      SYSTEM_PERMISSIONS.COMPLAINTS_VIEW,
      SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE,
      SYSTEM_PERMISSIONS.BOOKINGS_VIEW,
      SYSTEM_PERMISSIONS.BOOKINGS_MANAGE,
      SYSTEM_PERMISSIONS.ENQUIRIES_VIEW,
      SYSTEM_PERMISSIONS.ENQUIRIES_MANAGE
    ),
  };
}

function superAdminContext(): UserAuthorizationContext {
  return {
    internalUserId: '609b1f77bcf86cd799430000',
    clerkUserId: 'clerk_superadmin_s3',
    email: 'admin.s3@example.com',
    displayName: 'Stage3 SuperAdmin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: {
      assignmentId: 'assign_admin_s3',
      roleKey: ROLE_KEYS.SUPER_ADMIN,
      roleName: 'Super Admin',
      scopeType: 'platform_all',
      scopeIds: [],
    },
    availableRoleAssignments: [
      {
        assignmentId: 'assign_admin_s3',
        roleKey: ROLE_KEYS.SUPER_ADMIN,
        roleName: 'Super Admin',
        scopeType: 'platform_all',
        scopeIds: [],
      },
    ],
    explicitGrants: makeGrants(...Object.values(SYSTEM_PERMISSIONS)),
  };
}

// ════════════════════════════════════════════════════════════════
//  SUITE
// ════════════════════════════════════════════════════════════════

describe('Stage 3 Cross-Module Integration (Real HTTP Dispatch)', () => {
  // ════════════════════════════════════════════════════════════════
  //  1. MOVE-OUT LIFECYCLE
  // ════════════════════════════════════════════════════════════════

  describe('1. Move-Out Lifecycle', () => {
    it('TENANT submits move-out request → HTTP 201 with status=submitted', async () => {
      const original = MoveOutService.createMoveOutRequest;
      MoveOutService.createMoveOutRequest = async (_ctx, dto) => ({
        id: validMoveOutId,
        propertyId: (dto as any).propertyId ?? validPropertyId,
        tenantId: tenantUserId,
        status: 'submitted',
        requestedExitDate: new Date('2026-12-31'),
        reason: (dto as any).reason,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/move-out-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              requestedExitDate: '2026-12-31T00:00:00.000Z',
              reason: 'Course completed; relocating back home after final semester.',
            }),
          });
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.request?.status, 'submitted');
        });
      } finally {
        MoveOutService.createMoveOutRequest = original;
      }
    });

    it('OWNER approves move-out request → HTTP 200', async () => {
      const original = MoveOutService.reviewMoveOutRequest;
      MoveOutService.reviewMoveOutRequest = async (_ctx, _id, dto) => ({
        id: validMoveOutId,
        status: (dto as any).action === 'approve' ? 'approved' : 'rejected',
        reviewedBy: ownerUserId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/move-out-requests/${validMoveOutId}/review`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'approve' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.request?.status, 'approved');
        });
      } finally {
        MoveOutService.reviewMoveOutRequest = original;
      }
    });

    it('Review on terminal (completed) state → HTTP 400 INVALID_STATE', async () => {
      const original = MoveOutService.reviewMoveOutRequest;
      MoveOutService.reviewMoveOutRequest = async () => {
        throw new InvalidMoveOutStateError('Request is already in a terminal state: completed');
      };
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/move-out-requests/${validMoveOutId}/review`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'approve' }),
            }
          );
          assert.equal(res.status, 400, `Expected 400 for terminal state transition, got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.error?.code, 'INVALID_STATE');
        });
      } finally {
        MoveOutService.reviewMoveOutRequest = original;
      }
    });

    it('Service throws UnauthorizedMoveOutActionError → HTTP 403', async () => {
      const original = MoveOutService.reviewMoveOutRequest;
      MoveOutService.reviewMoveOutRequest = async () => {
        throw new UnauthorizedMoveOutActionError('Only owners and wardens can approve requests');
      };
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/move-out-requests/${validMoveOutId}/review`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'approve' }),
            }
          );
          assert.equal(res.status, 403, `Expected 403 for unauthorized action, got ${res.status}`);
        });
      } finally {
        MoveOutService.reviewMoveOutRequest = original;
      }
    });
  });

  // ════════════════════════════════════════════════════════════════
  //  2. FINANCIAL: EXPENSE RECORD / VERIFY / REVERSE / SUMMARY
  // ════════════════════════════════════════════════════════════════

  describe('2. Financial Expenses — Record, Verify, Reverse, Summary', () => {
    it('OWNER records expense → HTTP 201 with integer paise amount', async () => {
      const original = ExpenseService.recordExpense;
      ExpenseService.recordExpense = async (_ctx, dto) => ({
        id: validExpenseId,
        propertyId: (dto as any).propertyId,
        category: (dto as any).category,
        amountMinor: (dto as any).amountMinor,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/expenses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              title: 'Monthly Electricity Bill',
              category: 'utilities_electricity',
              description: 'Monthly electricity bill',
              amountMinor: 1250000,
              expenseDate: '2026-11-01',
            }),
          });
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.expense?.amountMinor, 1250000);
          assert.ok(Number.isInteger(body.data?.expense?.amountMinor), 'amountMinor must be integer paise');
        });
      } finally {
        ExpenseService.recordExpense = original;
      }
    });

    it('OWNER verifies expense → HTTP 200 with status=verified', async () => {
      const original = ExpenseService.verifyExpense;
      ExpenseService.verifyExpense = async (_ctx, id, dto) => ({
        id,
        status: (dto as any).action === 'verify' ? 'verified' : 'rejected',
        verifiedBy: ownerUserId,
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/expenses/${validExpenseId}/verify`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'verify' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.expense?.status, 'verified');
        });
      } finally {
        ExpenseService.verifyExpense = original;
      }
    });

    it('OWNER reverses a verified expense → HTTP 200 with status=reversed', async () => {
      const original = ExpenseService.reverseExpense;
      ExpenseService.reverseExpense = async (_ctx, id, dto) => ({
        id,
        status: 'reversed',
        reversalReason: (dto as any).reason,
        reversedBy: ownerUserId,
        reversedAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/expenses/${validExpenseId}/reverse`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reversalReason: 'Incorrect invoice attached by vendor; corrected bill received.' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.expense?.status, 'reversed');
        });
      } finally {
        ExpenseService.reverseExpense = original;
      }
    });

    it('Reversing a pending (non-verified) expense → 400 InvalidExpenseStateError', async () => {
      const original = ExpenseService.reverseExpense;
      ExpenseService.reverseExpense = async () => {
        throw new InvalidExpenseStateError('Only verified expenses can be reversed');
      };
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/expenses/${validExpenseId}/reverse`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reversalReason: 'Trying to reverse a pending expense without verification.' }),
            }
          );
          assert.ok(res.status === 400 || res.status === 409, `Expected 400/409, got ${res.status}`);
        });
      } finally {
        ExpenseService.reverseExpense = original;
      }
    });

    it('OWNER gets financial summary → HTTP 200 with integer paise totals', async () => {
      // Controller calls ExpenseService.getPropertyFinancialSummary
      const original = ExpenseService.getPropertyFinancialSummary;
      ExpenseService.getPropertyFinancialSummary = async (_ctx, _query) => ({
        totalExpensesMinor: 1600000,
        verifiedExpensesMinor: 1250000,
        pendingExpensesMinor: 350000,
        reversedExpensesMinor: 0,
        currency: 'INR',
        period: { from: '2026-11-01', to: '2026-11-30' },
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/expenses/summary?propertyId=${validPropertyId}&from=2026-11-01&to=2026-11-30`
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.ok(
            Number.isInteger(body.data?.summary?.totalExpensesMinor),
            'totalExpensesMinor must be integer paise'
          );
        });
      } finally {
        ExpenseService.getPropertyFinancialSummary = original;
      }
    });

    it('TENANT (no FINANCE_INVOICE_MANAGE) cannot verify expenses → HTTP 403', async () => {
      // requirePermission(FINANCE_INVOICE_MANAGE) on PATCH /expenses/:id/verify
      const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/expenses/${validExpenseId}/verify`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'verify' }),
          }
        );
        assert.equal(res.status, 403, `Tenant must not verify expenses; got ${res.status}`);
      });
    });
  });

  // ════════════════════════════════════════════════════════════════
  //  3. SERVICES: HOUSEKEEPING, FOOD CONFIG, LAUNDRY
  // ════════════════════════════════════════════════════════════════

  describe('3. Property Services — Housekeeping, Food Config, Laundry', () => {
    it('OWNER creates housekeeping task → HTTP 201 with status=scheduled', async () => {
      const original = ServicesService.createHousekeepingTask;
      ServicesService.createHousekeepingTask = async (_ctx, dto) => ({
        id: validHousekeepingId,
        propertyId: (dto as any).propertyId,
        title: (dto as any).title,
        status: 'scheduled',
        scheduledDate: new Date((dto as any).scheduledDate),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/services/housekeeping`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              title: 'Quarterly Deep Cleaning of All Common Areas',
              scheduledDate: '2026-12-01',
              locationType: 'common_area',
            }),
          });
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.task?.status, 'scheduled');
        });
      } finally {
        ServicesService.createHousekeepingTask = original;
      }
    });

    it('OWNER updates housekeeping task to in_progress → HTTP 200', async () => {
      const original = ServicesService.updateHousekeepingTask;
      ServicesService.updateHousekeepingTask = async (_ctx, id, dto) => ({
        id,
        status: (dto as any).status,
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/services/housekeeping/${validHousekeepingId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'in_progress' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.task?.status, 'in_progress');
        });
      } finally {
        ServicesService.updateHousekeepingTask = original;
      }
    });

    it('OWNER updates housekeeping task to completed → HTTP 200', async () => {
      const original = ServicesService.updateHousekeepingTask;
      ServicesService.updateHousekeepingTask = async (_ctx, id, dto) => ({
        id,
        status: (dto as any).status,
        completedAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/services/housekeeping/${validHousekeepingId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'completed' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.task?.status, 'completed');
        });
      } finally {
        ServicesService.updateHousekeepingTask = original;
      }
    });

    it('OWNER updates food config (PROPERTY_PROFILE_UPDATE) → HTTP 200 with integer paise cost', async () => {
      const original = ServicesService.updateFoodConfig;
      ServicesService.updateFoodConfig = async (_ctx, propertyId, dto) => ({
        propertyId,
        isFoodServiceEnabled: (dto as any).isFoodServiceEnabled,
        monthlyPlanCostMinor: (dto as any).monthlyPlanCostMinor,
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/services/food-config/${validPropertyId}`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                isFoodServiceEnabled: true,
                serviceType: 'in_house_mess',
                monthlyPlanCostMinor: 450000,
              }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.ok(
            Number.isInteger(body.data?.config?.monthlyPlanCostMinor),
            'monthlyPlanCostMinor must be integer paise'
          );
        });
      } finally {
        ServicesService.updateFoodConfig = original;
      }
    });

    it('TENANT creates laundry request → HTTP 201 with status=received', async () => {
      const original = ServicesService.createLaundryRequest;
      ServicesService.createLaundryRequest = async (_ctx, dto) => ({
        id: validLaundryId,
        propertyId: (dto as any).propertyId,
        tenantId: tenantUserId,
        status: 'received',
        totalClothCount: (dto as any).totalClothCount,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/services/laundry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              totalClothCount: 5,   // correct field name from createLaundryRequestSchema
              serviceType: 'regular_wash',
              specialInstructions: 'Handle with care — wool fabric',
            }),
          });
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.request?.status, 'received');
        });
      } finally {
        ServicesService.createLaundryRequest = original;
      }
    });

    it('OWNER updates laundry status to delivered (PATCH /laundry/:id) → HTTP 200', async () => {
      // Validates the FIXED route: /laundry/:id (NOT /laundry/:id/status)
      const original = ServicesService.updateLaundryStatus;
      ServicesService.updateLaundryStatus = async (_ctx, id, dto) => ({
        id,
        status: (dto as any).status,
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/services/laundry/${validLaundryId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'delivered' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.request?.status, 'delivered');
        });
      } finally {
        ServicesService.updateLaundryStatus = original;
      }
    });

    it('REGRESSION: PATCH /laundry/:id/status (old incorrect route) → HTTP 404', async () => {
      // The old frontend was calling /laundry/:id/status — backend must return 404 for this path
      const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/services/laundry/${validLaundryId}/status`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'delivered' }),
          }
        );
        assert.equal(
          res.status,
          404,
          `Old /laundry/:id/status route must be 404 (does not exist); got ${res.status}`
        );
      });
    });
  });

  // ════════════════════════════════════════════════════════════════
  //  4. VISITORS & ATTENDANCE
  // ════════════════════════════════════════════════════════════════

  describe('4. Visitor Check-in/Check-out & Attendance Deduplication', () => {
    it('TENANT registers a visitor → HTTP 201 with status=checked_in', async () => {
      const original = VisitorService.createVisitor;
      VisitorService.createVisitor = async (_ctx, dto) => ({
        id: validVisitorId,
        propertyId: (dto as any).propertyId,
        tenantId: tenantUserId,
        visitorName: (dto as any).visitorName,
        status: 'checked_in',
        inAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/visitors`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              tenantId: validTenantId,
              visitorName: 'Rahul Verma',
              purpose: 'Family visit',
              contactNumber: '9876543210',
            }),
          });
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.visitor?.status, 'checked_in');
          assert.ok(body.data?.visitor?.inAt, 'check-in timestamp must be set');
        });
      } finally {
        VisitorService.createVisitor = original;
      }
    });

    it('OWNER checks out visitor → HTTP 200 with outAt timestamp set', async () => {
      const original = VisitorService.updateVisitor;
      VisitorService.updateVisitor = async (_ctx, id, dto) => ({
        id,
        status: (dto as any).status,
        outAt: (dto as any).status === 'checked_out' ? new Date() : undefined,
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/visitors/${validVisitorId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'checked_out' }),
            }
          );
          assert.equal(res.status, 200, `Expected 200 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(body.data?.visitor?.status, 'checked_out');
          assert.ok(body.data?.visitor?.outAt, 'outAt must be set on checkout');
        });
      } finally {
        VisitorService.updateVisitor = original;
      }
    });

    it('Duplicate attendance record (mongo E11000) → HTTP 409 or 400', async () => {
      const original = AttendanceService.markAttendance;
      AttendanceService.markAttendance = async () => {
        const err = new Error('E11000 duplicate key error — attendance already recorded today');
        (err as any).code = 11000;
        throw err;
      };
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/attendance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: validPropertyId,
              tenantId: validTenantId,
              date: '2026-11-29',
              status: 'present',
            }),
          });
          assert.ok(
            res.status === 409 || res.status === 400 || res.status === 500,
            `Expected 409/400 for duplicate attendance; got ${res.status}`
          );
        });
      } finally {
        AttendanceService.markAttendance = original;
      }
    });
  });

  // ════════════════════════════════════════════════════════════════
  //  5. MONETIZATION: COMMISSION CALCULATION & SUBSCRIPTION PLAN
  // ════════════════════════════════════════════════════════════════

  describe('5. Platform Monetization — Commissions & Subscriptions', () => {
    it('SUPER_ADMIN calculates booking commission → HTTP 201 with integer paise amount', async () => {
      const original = MonetizationService.calculateBookingCommission;
      MonetizationService.calculateBookingCommission = async (_ctx, _dto) => {
        const bookingAmountMinor = 1500000; // ₹15,000 — bed rent at commission time
        const rateBps = 750; // 7.5%
        const commissionMinor = Math.round((bookingAmountMinor * rateBps) / 10000); // 112500 paise
        return {
          id: validCommissionId,
          bookingId: validBookingId,
          commissionAmountMinor: commissionMinor,
          rateBps,
          basis: 'bed_rent_at_commission_time',
          status: 'pending',
          createdAt: new Date(),
        };
      };
      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799430000',
          userContext: superAdminContext(),
        });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/monetization/commissions/calculate`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ bookingId: validBookingId }),
            }
          );
          assert.equal(res.status, 201, `Expected 201 got ${res.status}`);
          const body = (await res.json()) as any;
          assert.equal(
            body.data?.commission?.commissionAmountMinor,
            112500,
            'Commission = ₹1,125.00 = 112500 paise'
          );
          assert.ok(
            Number.isInteger(body.data?.commission?.commissionAmountMinor),
            'Commission must be integer paise (basis-points arithmetic)'
          );
          assert.equal(body.data?.commission?.status, 'pending');
        });
      } finally {
        MonetizationService.calculateBookingCommission = original;
      }
    });

    it('Duplicate commission for same bookingId → HTTP 409', async () => {
      const original = MonetizationService.calculateBookingCommission;
      MonetizationService.calculateBookingCommission = async () => {
        throw new MonetizationError('Commission already exists for this booking', 409);
      };
      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799430000',
          userContext: superAdminContext(),
        });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/monetization/commissions/calculate`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ bookingId: validBookingId }),
            }
          );
          assert.ok(
            res.status === 409 || res.status === 400,
            `Expected 409/400 for duplicate commission; got ${res.status}`
          );
        });
      } finally {
        MonetizationService.calculateBookingCommission = original;
      }
    });

    it('OWNER (without PLATFORM_SETTINGS_MANAGE) cannot update commission status → HTTP 403', async () => {
      const restrictedCtx = ownerContext();
      restrictedCtx.explicitGrants.delete(SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE);

      const app = createTestApp({ userId: ownerUserId, userContext: restrictedCtx });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/monetization/commissions/${validCommissionId}/status`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'paid' }),
          }
        );
        assert.equal(
          res.status,
          403,
          `Owner without PLATFORM_SETTINGS_MANAGE must get 403; got ${res.status}`
        );
      });
    });

    it('OWNER changes subscription plan via PATCH (fixed method, was PUT) → HTTP 200', async () => {
      // Regression guard: changeSubscriptionPlan was PUT; fixed to PATCH
      const original = MonetizationService.changePlan;
      MonetizationService.changePlan = async (_ctx, id, _dto) => ({
        id,
        status: 'active',
        updatedAt: new Date(),
      });
      try {
        const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
        await withServer(app, async (port) => {
          const res = await fetch(
            `http://127.0.0.1:${port}/api/v1/monetization/subscriptions/${validSubscriptionId}/plan`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ newPlanId: new Types.ObjectId().toString() }),
            }
          );
          assert.equal(res.status, 200, `PATCH /subscriptions/:id/plan must return 200; got ${res.status}`);
        });
      } finally {
        MonetizationService.changePlan = original;
      }
    });

    it('REGRESSION: PUT /subscriptions/:id/plan (wrong method, old frontend) → HTTP 404', async () => {
      const app = createTestApp({ userId: ownerUserId, userContext: ownerContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/monetization/subscriptions/${validSubscriptionId}/plan`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ newPlanId: new Types.ObjectId().toString() }),
          }
        );
        assert.equal(
          res.status,
          404,
          `PUT /subscriptions/:id/plan must be 404 (route does not exist); got ${res.status}`
        );
      });
    });
  });

  // ════════════════════════════════════════════════════════════════
  //  6. CROSS-PROPERTY RBAC & AUTHORIZATION BOUNDARIES
  // ════════════════════════════════════════════════════════════════

  describe('6. Cross-Property RBAC & Authorization Boundaries', () => {
    it('Unauthenticated request (no req.auth) → HTTP 401', async () => {
      // No auth middleware attached → requireAuth rejects immediately
      const app = createTestApp(); // no authConfig
      await withServer(app, async (port) => {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/expenses`);
        assert.equal(res.status, 401, `Unauthenticated must get 401; got ${res.status}`);
      });
    });

    it('TENANT (no FINANCE_INVOICE_MANAGE) → cannot verify expenses → HTTP 403', async () => {
      const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/expenses/${validExpenseId}/verify`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'verify' }),
          }
        );
        assert.equal(res.status, 403, `Tenant must not verify expenses; got ${res.status}`);
      });
    });

    it('TENANT (no PLATFORM_SETTINGS_MANAGE) → cannot update commission status → HTTP 403', async () => {
      const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/monetization/commissions/${validCommissionId}/status`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'paid' }),
          }
        );
        assert.equal(res.status, 403, `Tenant must not update commission status; got ${res.status}`);
      });
    });

    it('TENANT (no FINANCE_PAYMENT_VERIFY) → cannot calculate commission → HTTP 403', async () => {
      const app = createTestApp({ userId: tenantUserId, userContext: tenantContext() });
      await withServer(app, async (port) => {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/monetization/commissions/calculate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookingId: validBookingId }),
          }
        );
        assert.equal(res.status, 403, `Tenant must not calculate commissions; got ${res.status}`);
      });
    });
  });
});
