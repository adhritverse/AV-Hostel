import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { apiRouter } from '../src/routes';
import {
  VerificationOperationsService,
  PropertyNotFoundError as OpsPropertyNotFoundError,
  UnauthorizedReviewerError,
  InvalidPropertyWorkflowStateError as OpsInvalidPropertyWorkflowStateError,
} from '../src/modules/operations/services/operations.service';
import {
  ComplaintService,
  ComplaintNotFoundError,
  InvalidComplaintStateError,
  UnauthorizedComplaintActionError,
} from '../src/modules/operations/services/complaint.service';
import {
  MaintenanceService,
  MaintenanceTaskNotFoundError,
  InvalidMaintenanceTaskStateError,
  UnauthorizedMaintenanceActionError,
} from '../src/modules/operations/services/maintenance.service';
import { OperationsDashboardService } from '../src/modules/operations/services/operations-dashboard.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { errorHandler } from '../src/middleware/errorHandler';

describe('Hostel Operations, Complaints & Maintenance (Phase 6)', () => {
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
          sessionId: 'test_session_operations',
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
  const studentClerkId = 'clerk_student_ops_1';
  const ownerUserId = '609b1f77bcf86cd799439022';
  const ownerClerkId = 'clerk_owner_ops_1';
  const staffUserId = '609b1f77bcf86cd799439088';
  const validPropertyId = '709b1f77bcf86cd799439033';
  const validTenantId = '809b1f77bcf86cd799439044';
  const validComplaintId = '909b1f77bcf86cd799439055';
  const validTaskId = '909b1f77bcf86cd799439066';

  function createStudentContext(): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, { effect: 'allow' });

    return {
      internalUserId: studentUserId,
      clerkUserId: studentClerkId,
      email: 'student.ops@example.com',
      displayName: 'Student Ops User',
      userStatus: 'active',
      activeRole: ROLE_KEYS.STUDENT_TENANT,
      activeRoleAssignment: {
        assignmentId: 'assign_student_ops',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record',
        scopeIds: [],
      },
      availableRoleAssignments: [
        {
          assignmentId: 'assign_student_ops',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student / Tenant',
          scopeType: 'own_record',
          scopeIds: [],
        },
      ],
      explicitGrants: grants,
    };
  }

  function createOwnerContext(): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, { effect: 'allow' });

    return {
      internalUserId: ownerUserId,
      clerkUserId: ownerClerkId,
      email: 'owner.ops@example.com',
      displayName: 'Owner Ops User',
      userStatus: 'active',
      activeRole: ROLE_KEYS.HOSTEL_OWNER,
      activeRoleAssignment: {
        assignmentId: 'assign_owner_ops',
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        roleName: 'Hostel Owner',
        scopeType: 'owned_property',
        scopeIds: [validPropertyId],
      },
      availableRoleAssignments: [
        {
          assignmentId: 'assign_owner_ops',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: [validPropertyId],
        },
      ],
      explicitGrants: grants,
    };
  }

  describe('1. Complaint Creation API (SRS §7.6 Table 23 POST /api/v1/complaints)', () => {
    it('should allow Student to submit a complaint (HTTP 201)', async () => {
      const originalCreate = ComplaintService.createComplaint;
      ComplaintService.createComplaint = async (_ctx, dto) => ({
        id: validComplaintId,
        complaintNumber: 'CMP-202611-1001',
        title: dto.title,
        description: dto.description,
        category: dto.category || 'plumbing',
        priority: dto.priority || 'medium',
        status: 'open',
        propertyId: dto.propertyId,
        tenantId: validTenantId,
        attachments: [],
        createdBy: studentUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: studentUserId,
          userContext: createStudentContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            title: 'Water leakage in bathroom',
            description: 'The pipe under the washbasin is dripping continuously.',
            category: 'plumbing',
            priority: 'high',
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 201);
        assert.equal(data.success, true);
        assert.equal(data.data.complaint.complaintNumber, 'CMP-202611-1001');
        assert.equal(data.data.complaint.status, 'open');
        assert.equal(data.data.complaint.priority, 'high');
      } finally {
        ComplaintService.createComplaint = originalCreate;
      }
    });

    it('should reject unauthenticated complaint submission with HTTP 401', async () => {
      const app = createTestApp();
      const server = app.listen(0);
      const port = (server.address() as any).port;

      const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: validPropertyId,
          title: 'Faulty light switch',
          description: 'Switch in room sparks when turned on.',
        }),
      });

      server.close();
      assert.equal(response.status, 401);
    });

    it('should reject invalid complaint payload missing description with HTTP 400', async () => {
      const app = createTestApp({
        userId: studentUserId,
        userContext: createStudentContext(),
      });
      const server = app.listen(0);
      const port = (server.address() as any).port;

      const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: validPropertyId,
          title: 'Faulty light switch',
          // missing description
        }),
      });

      server.close();
      assert.equal(response.status, 400);
    });
  });

  describe('2. Complaint Listing & Detail APIs (SRS §5.3, §7.6 Table 23)', () => {
    it('should return complaint list for authorized Owner (HTTP 200)', async () => {
      const originalList = ComplaintService.listComplaints;
      ComplaintService.listComplaints = async () => ({
        complaints: [
          {
            id: validComplaintId,
            complaintNumber: 'CMP-202611-1001',
            title: 'Water leakage',
            description: 'Dripping pipe',
            category: 'plumbing',
            priority: 'high',
            status: 'open',
            propertyId: validPropertyId,
            tenantId: validTenantId,
            attachments: [],
            createdBy: studentUserId,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.length, 1);
        assert.equal(data.data[0].id, validComplaintId);
      } finally {
        ComplaintService.listComplaints = originalList;
      }
    });

    it('should return complaint details with event timeline (HTTP 200)', async () => {
      const originalGet = ComplaintService.getComplaintById;
      ComplaintService.getComplaintById = async () => ({
        id: validComplaintId,
        complaintNumber: 'CMP-202611-1001',
        title: 'Water leakage',
        description: 'Dripping pipe',
        category: 'plumbing',
        priority: 'high',
        status: 'open',
        propertyId: validPropertyId,
        tenantId: validTenantId,
        attachments: [],
        createdBy: studentUserId,
        events: [
          {
            id: 'evt_001',
            complaintId: validComplaintId,
            eventType: 'created',
            actorId: studentUserId,
            actorRole: 'student_tenant',
            note: 'Complaint created.',
            occurredAt: new Date(),
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.complaint.id, validComplaintId);
        assert.equal(data.data.complaint.events.length, 1);
      } finally {
        ComplaintService.getComplaintById = originalGet;
      }
    });

    it('should return anti-probing HTTP 404 for out-of-scope complaint ID', async () => {
      const originalGet = ComplaintService.getComplaintById;
      ComplaintService.getComplaintById = async () => {
        throw new ComplaintNotFoundError('Complaint record not found.');
      };

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const foreignId = '909b1f77bcf86cd799439099';
        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${foreignId}`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 404);
        assert.equal(data.success, false);
        assert.equal(data.error.code, 'COMPLAINT_NOT_FOUND');
      } finally {
        ComplaintService.getComplaintById = originalGet;
      }
    });
  });

  describe('3. Complaint Lifecycle & State Transitions (SRS line 354)', () => {
    it('should allow Owner to assign complaint and transition to in_progress (HTTP 200)', async () => {
      const originalUpdate = ComplaintService.updateComplaint;
      ComplaintService.updateComplaint = async (_ctx, id, dto) => ({
        id,
        complaintNumber: 'CMP-202611-1001',
        title: 'Water leakage',
        description: 'Dripping pipe',
        category: 'plumbing',
        priority: 'high',
        status: dto.status || 'in_progress',
        propertyId: validPropertyId,
        tenantId: validTenantId,
        assignedTo: dto.assignedTo ? { id: dto.assignedTo } : undefined,
        attachments: [],
        createdBy: studentUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'in_progress',
            assignedTo: staffUserId,
            note: 'Plumber assigned and dispatch scheduled.',
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.complaint.status, 'in_progress');
        assert.equal(data.data.complaint.assignedTo.id, staffUserId);
      } finally {
        ComplaintService.updateComplaint = originalUpdate;
      }
    });

    it('should allow Owner to resolve complaint with resolutionNotes (HTTP 200)', async () => {
      const originalUpdate = ComplaintService.updateComplaint;
      ComplaintService.updateComplaint = async (_ctx, id, dto) => ({
        id,
        complaintNumber: 'CMP-202611-1001',
        title: 'Water leakage',
        description: 'Dripping pipe',
        category: 'plumbing',
        priority: 'high',
        status: 'resolved',
        resolutionNotes: dto.resolutionNotes,
        propertyId: validPropertyId,
        tenantId: validTenantId,
        attachments: [],
        createdBy: studentUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'resolved',
            resolutionNotes: 'Pipe washer replaced; tested with full water pressure.',
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.complaint.status, 'resolved');
        assert.equal(
          data.data.complaint.resolutionNotes,
          'Pipe washer replaced; tested with full water pressure.'
        );
      } finally {
        ComplaintService.updateComplaint = originalUpdate;
      }
    });

    it('should allow Student to reopen resolved complaint with reopenReason (HTTP 200)', async () => {
      const originalUpdate = ComplaintService.updateComplaint;
      ComplaintService.updateComplaint = async (_ctx, id, dto) => ({
        id,
        complaintNumber: 'CMP-202611-1001',
        title: 'Water leakage',
        description: 'Dripping pipe',
        category: 'plumbing',
        priority: 'high',
        status: 'open',
        reopenReason: dto.reopenReason,
        propertyId: validPropertyId,
        tenantId: validTenantId,
        attachments: [],
        createdBy: studentUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: studentUserId,
          userContext: createStudentContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'open',
            reopenReason: 'Leakage started again after 2 hours.',
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.complaint.status, 'open');
        assert.equal(data.data.complaint.reopenReason, 'Leakage started again after 2 hours.');
      } finally {
        ComplaintService.updateComplaint = originalUpdate;
      }
    });

    it('should reject Student attempting to resolve or assign complaint with HTTP 403', async () => {
      const originalUpdate = ComplaintService.updateComplaint;
      ComplaintService.updateComplaint = async () => {
        throw new UnauthorizedComplaintActionError(
          'Students/Tenants can only reopen resolved or closed complaints.'
        );
      };

      try {
        const app = createTestApp({
          userId: studentUserId,
          userContext: createStudentContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'resolved',
            resolutionNotes: 'Self resolved attempt',
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 403);
        assert.equal(data.error.code, 'FORBIDDEN');
      } finally {
        ComplaintService.updateComplaint = originalUpdate;
      }
    });

    it('should add event note to complaint timeline (HTTP 201)', async () => {
      const originalAddEvent = ComplaintService.addEventNote;
      ComplaintService.addEventNote = async (_ctx, complaintId, dto) => ({
        id: 'evt_002',
        complaintId,
        eventType: 'note_added',
        actorId: ownerUserId,
        actorRole: 'hostel_owner',
        note: dto.note,
        occurredAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/complaints/${validComplaintId}/events`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              note: 'Vendor notified; expected arrival at 3 PM.',
            }),
          }
        );

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 201);
        assert.equal(data.success, true);
        assert.equal(data.data.event.note, 'Vendor notified; expected arrival at 3 PM.');
      } finally {
        ComplaintService.addEventNote = originalAddEvent;
      }
    });
  });

  describe('4. Maintenance Task Management APIs (SRS §7.6 Table 23)', () => {
    it('should allow Owner to create maintenance task linked to a complaint (HTTP 201)', async () => {
      const originalCreate = MaintenanceService.createTask;
      MaintenanceService.createTask = async (_ctx, dto) => ({
        id: validTaskId,
        propertyId: dto.propertyId,
        complaintId: dto.complaintId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority || 'medium',
        status: 'open',
        costMinor: dto.costMinor || 0,
        createdBy: ownerUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/maintenance-tasks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId: validPropertyId,
            complaintId: validComplaintId,
            title: 'Replace Washbasin Drain Pipe',
            description: 'Procure and install new heavy-duty PVC pipe.',
            priority: 'high',
            costMinor: 45000,
          }),
        });

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 201);
        assert.equal(data.success, true);
        assert.equal(data.data.task.title, 'Replace Washbasin Drain Pipe');
        assert.equal(data.data.task.complaintId, validComplaintId);
      } finally {
        MaintenanceService.createTask = originalCreate;
      }
    });

    it('should allow Owner to update task status to completed with proof (HTTP 200)', async () => {
      const originalUpdate = MaintenanceService.updateTask;
      MaintenanceService.updateTask = async (_ctx, id, dto) => ({
        id,
        propertyId: validPropertyId,
        title: 'Replace Washbasin Drain Pipe',
        description: 'Procure and install new heavy-duty PVC pipe.',
        priority: 'high',
        status: 'completed',
        costMinor: 45000,
        proofAssetId: dto.proofAssetId,
        proofUrl: dto.proofUrl,
        completedAt: new Date(),
        completedBy: ownerUserId,
        createdBy: ownerUserId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/maintenance-tasks/${validTaskId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'completed',
              proofAssetId: 'properties/709/maintenance/pipe_replacement_receipt',
              proofUrl: 'https://res.cloudinary.com/avhostel/image/upload/v1/proof.jpg',
            }),
          }
        );

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.task.status, 'completed');
        assert.equal(data.data.task.proofAssetId, 'properties/709/maintenance/pipe_replacement_receipt');
      } finally {
        MaintenanceService.updateTask = originalUpdate;
      }
    });

    it('should reject modifying task in terminal state with HTTP 400 INVALID_TASK_STATE', async () => {
      const originalUpdate = MaintenanceService.updateTask;
      MaintenanceService.updateTask = async () => {
        throw new InvalidMaintenanceTaskStateError(
          'Cannot modify maintenance task in terminal completed status.'
        );
      };

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/maintenance-tasks/${validTaskId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'in_progress',
            }),
          }
        );

        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 400);
        assert.equal(data.error.code, 'INVALID_TASK_STATE');
      } finally {
        MaintenanceService.updateTask = originalUpdate;
      }
    });

    it('should return anti-probing HTTP 404 for out-of-scope maintenance task ID', async () => {
      const originalGet = MaintenanceService.getTaskById;
      MaintenanceService.getTaskById = async () => {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      };

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const foreignId = '909b1f77bcf86cd799439099';
        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/maintenance-tasks/${foreignId}`
        );
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 404);
        assert.equal(data.success, false);
        assert.equal(data.error.code, 'MAINTENANCE_TASK_NOT_FOUND');
      } finally {
        MaintenanceService.getTaskById = originalGet;
      }
    });
  });

  describe('5. Operations Dashboard API (SRS lines 705-707, 854)', () => {
    it('should return operational dashboard metrics for authorized Owner (HTTP 200)', async () => {
      const originalGet = OperationsDashboardService.getDashboardData;
      OperationsDashboardService.getDashboardData = async () => ({
        scopeSummary: {
          propertyCount: 1,
          propertyIds: [validPropertyId],
        },
        metrics: {
          totalBeds: 50,
          occupiedBeds: 42,
          vacantBeds: 8,
          occupancyRatePercentage: 84,
          activeTenants: 42,
          openComplaints: 3,
          pendingMaintenanceTasks: 2,
          todayArrivals: 1,
          todayDepartures: 0,
        },
        recentComplaints: [],
        recentMaintenanceTasks: [],
      });

      try {
        const app = createTestApp({
          userId: ownerUserId,
          userContext: createOwnerContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/dashboard`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.metrics.totalBeds, 50);
        assert.equal(data.data.metrics.occupancyRatePercentage, 84);
        assert.equal(data.data.metrics.openComplaints, 3);
      } finally {
        OperationsDashboardService.getDashboardData = originalGet;
      }
    });

    it('should reject unauthorized Student from accessing operations dashboard with HTTP 403', async () => {
      const app = createTestApp({
        userId: studentUserId,
        userContext: createStudentContext(),
      });
      const server = app.listen(0);
      const port = (server.address() as any).port;

      const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/dashboard`);
      server.close();

      assert.equal(response.status, 403);
    });

    it('should return metrics for authorized Warden within assigned property scope (HTTP 200)', async () => {
      const wardenUserId = '609b1f77bcf86cd799439099';
      const wardenClerkId = 'clerk_warden_ops_1';

      function createWardenContext(): UserAuthorizationContext {
        const grants = new Map<string, any>();
        grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, { effect: 'allow' });
        grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, { effect: 'allow' });
        grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW, { effect: 'allow' });
        grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, { effect: 'allow' });

        return {
          internalUserId: wardenUserId,
          clerkUserId: wardenClerkId,
          email: 'warden.ops@example.com',
          displayName: 'Warden Ops User',
          userStatus: 'active',
          activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          activeRoleAssignment: {
            assignmentId: 'assign_warden_ops',
            roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
            roleName: 'Property Manager / Warden',
            scopeType: 'assigned_property',
            scopeIds: [validPropertyId],
          },
          availableRoleAssignments: [
            {
              assignmentId: 'assign_warden_ops',
              roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
              roleName: 'Property Manager / Warden',
              scopeType: 'assigned_property',
              scopeIds: [validPropertyId],
            },
          ],
          explicitGrants: grants,
        };
      }

      const originalGet = OperationsDashboardService.getDashboardData;
      OperationsDashboardService.getDashboardData = async (ctx) => {
        assert.equal(ctx.activeRole, ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
        return {
          scopeSummary: {
            propertyCount: 1,
            propertyIds: [validPropertyId],
          },
          metrics: {
            totalBeds: 25,
            occupiedBeds: 20,
            vacantBeds: 5,
            occupancyRatePercentage: 80,
            activeTenants: 20,
            openComplaints: 1,
            pendingMaintenanceTasks: 1,
            todayArrivals: 2,
            todayDepartures: 1,
          },
          recentComplaints: [],
          recentMaintenanceTasks: [],
        };
      };

      try {
        const app = createTestApp({
          userId: wardenUserId,
          userContext: createWardenContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/dashboard`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.metrics.totalBeds, 25);
        assert.equal(data.data.metrics.occupancyRatePercentage, 80);
      } finally {
        OperationsDashboardService.getDashboardData = originalGet;
      }
    });

    it('should return operational dashboard metrics for authorized Platform Manager (HTTP 200)', async () => {
      function createPmContext(): UserAuthorizationContext {
        const grants = new Map<string, any>();
        grants.set(SYSTEM_PERMISSIONS.REPORTS_VIEW, { effect: 'allow' });

        return {
          internalUserId: '609b1f77bcf86cd799439099',
          clerkUserId: 'clerk_pm_ops_1',
          email: 'pm.ops@example.com',
          displayName: 'Platform Manager User',
          userStatus: 'active',
          activeRole: ROLE_KEYS.PLATFORM_MANAGER,
          activeRoleAssignment: {
            assignmentId: 'assign_pm_ops',
            roleKey: ROLE_KEYS.PLATFORM_MANAGER,
            roleName: 'Platform Manager / Sub-Super Admin',
            scopeType: 'assigned_city',
            scopeIds: ['Bengaluru'],
          },
          availableRoleAssignments: [
            {
              assignmentId: 'assign_pm_ops',
              roleKey: ROLE_KEYS.PLATFORM_MANAGER,
              roleName: 'Platform Manager / Sub-Super Admin',
              scopeType: 'assigned_city',
              scopeIds: ['Bengaluru'],
            },
          ],
          explicitGrants: grants,
        };
      }

      const originalGet = OperationsDashboardService.getDashboardData;
      OperationsDashboardService.getDashboardData = async (ctx) => {
        assert.equal(ctx.activeRole, ROLE_KEYS.PLATFORM_MANAGER);
        assert.equal(ctx.activeRoleAssignment.scopeIds[0], 'Bengaluru');
        return {
          scopeSummary: {
            propertyCount: 3,
            propertyIds: [validPropertyId],
          },
          metrics: {
            totalBeds: 100,
            occupiedBeds: 75,
            vacantBeds: 25,
            occupancyRatePercentage: 75,
            activeTenants: 75,
            openComplaints: 2,
            pendingMaintenanceTasks: 1,
            todayArrivals: 3,
            todayDepartures: 1,
          },
          recentComplaints: [],
          recentMaintenanceTasks: [],
        };
      };

      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799439099',
          userContext: createPmContext(),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/dashboard`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.metrics.totalBeds, 100);
        assert.equal(data.data.scopeSummary.propertyCount, 3);
      } finally {
        OperationsDashboardService.getDashboardData = originalGet;
      }
    });
  });

  describe('6. Property Verification Queue & Decision APIs (SRS §4.3, §4.7, §7.3)', () => {
    function createPmVerificationContext(options?: {
      city?: string;
      canApprove?: boolean;
      canReject?: boolean;
      canView?: boolean;
    }): UserAuthorizationContext {
      const grants = new Map<string, any>();
      if (options?.canView !== false) {
        grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_VIEW, { effect: 'allow' });
      }
      if (options?.canApprove) {
        grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_APPROVE, { effect: 'allow' });
      }
      if (options?.canReject) {
        grants.set(SYSTEM_PERMISSIONS.PROPERTY_VERIFICATION_REJECT, { effect: 'allow' });
      }

      return {
        internalUserId: '609b1f77bcf86cd799439099',
        clerkUserId: 'clerk_pm_ops_1',
        email: 'pm.ops@example.com',
        displayName: 'Platform Manager User',
        userStatus: 'active',
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          assignmentId: 'assign_pm_ops',
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          roleName: 'Platform Manager / Sub-Super Admin',
          scopeType: 'assigned_city',
          scopeIds: [options?.city || 'Bengaluru'],
        },
        availableRoleAssignments: [
          {
            assignmentId: 'assign_pm_ops',
            roleKey: ROLE_KEYS.PLATFORM_MANAGER,
            roleName: 'Platform Manager / Sub-Super Admin',
            scopeType: 'assigned_city',
            scopeIds: [options?.city || 'Bengaluru'],
          },
        ],
        explicitGrants: grants,
      };
    }

    it('should return verification queue for authorized Platform Manager with view grant (HTTP 200)', async () => {
      const originalQueue = VerificationOperationsService.getVerificationQueue;
      VerificationOperationsService.getVerificationQueue = async (ctx, query) => {
        assert.equal(ctx.activeRole, ROLE_KEYS.PLATFORM_MANAGER);
        assert.equal(query.status, 'submitted');
        return {
          queue: [
            {
              id: validPropertyId,
              name: 'Bengaluru Scholars Hub',
              slug: 'bengaluru-scholars-hub',
              city: 'Bengaluru',
              locality: 'Koramangala',
              propertyType: 'hostel',
              genderCategory: 'coed',
              verificationStatus: 'submitted',
              submittedAt: new Date(),
              owner: {
                id: ownerUserId,
                userId: ownerUserId,
                businessName: 'Scholars Hostels LLC',
              },
            },
          ],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      };

      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799439099',
          userContext: createPmVerificationContext({ canView: true }),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/verifications?status=submitted`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.length, 1);
        assert.equal(data.data[0].verificationStatus, 'submitted');
      } finally {
        VerificationOperationsService.getVerificationQueue = originalQueue;
      }
    });

    it('should return 403 when Platform Manager lacks verification view permission', async () => {
      const originalQueue = VerificationOperationsService.getVerificationQueue;
      VerificationOperationsService.getVerificationQueue = async () => {
        throw new UnauthorizedReviewerError('Missing permission to view property verification queue.');
      };

      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799439099',
          userContext: createPmVerificationContext({ canView: false }),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(`http://127.0.0.1:${port}/api/v1/operations/verifications`);
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 403);
        assert.equal(data.success, false);
        assert.equal(data.error.code, 'FORBIDDEN');
      } finally {
        VerificationOperationsService.getVerificationQueue = originalQueue;
      }
    });

    it('should reject decision on already verified property with HTTP 400 INVALID_WORKFLOW_STATE', async () => {
      const originalDecision = VerificationOperationsService.makeVerificationDecision;
      VerificationOperationsService.makeVerificationDecision = async () => {
        throw new OpsInvalidPropertyWorkflowStateError(
          'Property cannot receive decision from current verification status: verified'
        );
      };

      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799439099',
          userContext: createPmVerificationContext({ canApprove: true }),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/operations/verifications/${validPropertyId}/decision`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              decision: 'approve',
              reason: 'Valid inspection',
            }),
          }
        );
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 400);
        assert.equal(data.success, false);
        assert.equal(data.error.code, 'INVALID_WORKFLOW_STATE');
        assert.match(data.error.message, /Property cannot receive decision from current verification status: verified/);
      } finally {
        VerificationOperationsService.makeVerificationDecision = originalDecision;
      }
    });

    it('should successfully record approval decision for submitted property within assigned city (HTTP 200)', async () => {
      const originalDecision = VerificationOperationsService.makeVerificationDecision;
      VerificationOperationsService.makeVerificationDecision = async (_id, dto, ctx) => {
        assert.equal(ctx.activeRole, ROLE_KEYS.PLATFORM_MANAGER);
        assert.equal(dto.decision, 'approve');
        return {
          property: {
            id: validPropertyId,
            name: 'Bengaluru Scholars Hub',
            verificationStatus: 'verified',
          } as any,
          ownerProfile: null,
          documents: [],
        };
      };

      try {
        const app = createTestApp({
          userId: '609b1f77bcf86cd799439099',
          userContext: createPmVerificationContext({ canApprove: true }),
        });
        const server = app.listen(0);
        const port = (server.address() as any).port;

        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/operations/verifications/${validPropertyId}/decision`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              decision: 'approve',
              reason: 'Meets municipal building and safety standards',
            }),
          }
        );
        const data: any = await response.json();
        server.close();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);
        assert.equal(data.data.reviewDetail.property.verificationStatus, 'verified');
      } finally {
        VerificationOperationsService.makeVerificationDecision = originalDecision;
      }
    });
  });
});
