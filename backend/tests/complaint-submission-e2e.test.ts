import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ClientSession, Types } from 'mongoose';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { ComplaintModel } from '../src/database/models/operations/Complaint';
import { ComplaintEventModel } from '../src/database/models/operations/ComplaintEvent';
import { AuditLogModel } from '../src/database/models/audit/AuditLog';
import { setRequiredTransactionRunnerForTesting } from '../src/database/transaction';
import { MaintenanceTaskModel } from '../src/database/models/operations/MaintenanceTask';
import { PropertyModel } from '../src/database/models/properties/Property';
import { TenantModel } from '../src/database/models/tenants/Tenant';
import { AllocationModel } from '../src/database/models/tenants/Allocation';
import { BedModel } from '../src/database/models/inventory/Bed';
import { RoomModel } from '../src/database/models/inventory/Room';
import { UserModel } from '../src/database/models/users/User';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { NotificationService } from '../src/modules/notifications/services/notification.service';
import {
  COMPLAINT_CATEGORY_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  createComplaintSchema,
} from '../src/modules/operations/validation/complaint.validation';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Complaint Form Validation, Persistence & End-to-End Integration', () => {
  before(() => {
    setRequiredTransactionRunnerForTesting(async (op) =>
      op(undefined as unknown as ClientSession)
    );
  });

  after(() => {
    setRequiredTransactionRunnerForTesting(null);
  });

  const studentUserId = new Types.ObjectId('507f1f77bcf86cd799439011').toString();
  const ownerUserId = new Types.ObjectId('609b1f77bcf86cd799439022').toString();
  const wardenUserId = new Types.ObjectId('609b1f77bcf86cd799439088').toString();

  const property1Id = new Types.ObjectId('709b1f77bcf86cd799439033').toString();
  const property2Id = new Types.ObjectId('709b1f77bcf86cd799439034').toString();
  const foreignPropertyId = new Types.ObjectId('709b1f77bcf86cd799439099').toString();

  const tenant1Id = new Types.ObjectId('809b1f77bcf86cd799439044').toString();
  const tenant2Id = new Types.ObjectId('809b1f77bcf86cd799439045').toString();

  const roomId = new Types.ObjectId('809b1f77bcf86cd799439055').toString();
  const bedId = new Types.ObjectId('909b1f77bcf86cd799439066').toString();

  function createStudentContext(): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, { effect: 'allow' });
    return {
      internalUserId: studentUserId,
      clerkUserId: 'clerk_student_complaint_1',
      email: 'rahul.resident@example.com',
      displayName: 'Rahul Sharma',
      userStatus: 'active',
      activeRole: ROLE_KEYS.STUDENT_TENANT,
      activeRoleAssignment: {
        assignmentId: 'assign_student_1',
        roleKey: ROLE_KEYS.STUDENT_TENANT,
        roleName: 'Student / Tenant',
        scopeType: 'own_record',
        scopeIds: [],
      },
      availableRoleAssignments: [],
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
      clerkUserId: 'clerk_owner_complaint_1',
      email: 'owner@klivings.com',
      displayName: 'K Livings Owner',
      userStatus: 'active',
      activeRole: ROLE_KEYS.HOSTEL_OWNER,
      activeRoleAssignment: {
        assignmentId: 'assign_owner_1',
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        roleName: 'Hostel Owner',
        scopeType: 'owned_property',
        scopeIds: [property1Id],
      },
      availableRoleAssignments: [],
      explicitGrants: grants,
    };
  }

  function createWardenContext(): UserAuthorizationContext {
    const grants = new Map<string, any>();
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.COMPLAINTS_MANAGE, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_VIEW, { effect: 'allow' });
    grants.set(SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, { effect: 'allow' });
    return {
      internalUserId: wardenUserId,
      clerkUserId: 'clerk_warden_complaint_1',
      email: 'warden@klivings.com',
      displayName: 'K Livings Warden',
      userStatus: 'active',
      activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      activeRoleAssignment: {
        assignmentId: 'assign_warden_1',
        roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        roleName: 'Property Manager / Warden',
        scopeType: 'assigned_property',
        scopeIds: [property1Id],
      },
      availableRoleAssignments: [],
      explicitGrants: grants,
    };
  }

  function createTestApp(authConfig?: { userId?: string; userContext?: UserAuthorizationContext }) {
    const app = express();
    app.use(express.json());
    if (authConfig?.userId) {
      app.use((req, _res, next) => {
        req.auth = {
          userId: authConfig.userId!,
          sessionId: 'test_session_complaints',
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

  // =========================================================================
  // 1. DTO VALIDATION TESTS (Categories, Priorities, Required, Whitespace)
  // =========================================================================
  describe('DTO Validation & Enum Contracts', () => {
    it('Case 1, 6, 7: accepts exact 4-field student payload without propertyId and preserves multiline description', () => {
      const parsed = createComplaintSchema.parse({
        title: '  Bathroom faucet leaking continuously  ',
        category: 'plumbing',
        priority: 'medium',
        description: '  Started yesterday morning.\nLocated in Room 101 washroom.  ',
      });

      assert.strictEqual(parsed.title, 'Bathroom faucet leaking continuously');
      assert.strictEqual(parsed.description, 'Started yesterday morning.\nLocated in Room 101 washroom.');
      assert.strictEqual(parsed.category, 'plumbing');
      assert.strictEqual(parsed.priority, 'medium');
      assert.strictEqual(parsed.propertyId, undefined);
    });

    it('Case 2, 4: rejects empty and whitespace-only Issue Summary', () => {
      const emptyResult = createComplaintSchema.safeParse({
        title: '',
        category: 'plumbing',
        priority: 'medium',
        description: 'Valid detailed description text.',
      });
      assert.strictEqual(emptyResult.success, false);
      if (!emptyResult.success) {
        assert.strictEqual(emptyResult.error.issues[0].path[0], 'title');
        assert.strictEqual(emptyResult.error.issues[0].message, 'Issue Summary is required.');
      }

      const wsResult = createComplaintSchema.safeParse({
        title: '     \t  ',
        category: 'plumbing',
        priority: 'medium',
        description: 'Valid detailed description text.',
      });
      assert.strictEqual(wsResult.success, false);
      if (!wsResult.success) {
        assert.strictEqual(wsResult.error.issues[0].path[0], 'title');
        assert.strictEqual(wsResult.error.issues[0].message, 'Issue Summary is required.');
      }
    });

    it('Case 3, 5: rejects empty and whitespace-only Detailed Description', () => {
      const emptyResult = createComplaintSchema.safeParse({
        title: 'Leaky pipe',
        category: 'plumbing',
        priority: 'medium',
        description: '',
      });
      assert.strictEqual(emptyResult.success, false);
      if (!emptyResult.success) {
        assert.strictEqual(emptyResult.error.issues[0].path[0], 'description');
        assert.strictEqual(emptyResult.error.issues[0].message, 'Detailed Description is required.');
      }

      const wsResult = createComplaintSchema.safeParse({
        title: 'Leaky pipe',
        category: 'plumbing',
        priority: 'medium',
        description: '  \n\n   ',
      });
      assert.strictEqual(wsResult.success, false);
      if (!wsResult.success) {
        assert.strictEqual(wsResult.error.issues[0].path[0], 'description');
        assert.strictEqual(wsResult.error.issues[0].message, 'Detailed Description is required.');
      }
    });

    it('Case 8: validates every canonical category enum value', () => {
      for (const category of COMPLAINT_CATEGORY_VALUES) {
        const res = createComplaintSchema.safeParse({
          title: 'Test issue summary',
          description: 'Detailed test issue description here.',
          category,
          priority: 'medium',
        });
        assert.strictEqual(res.success, true, `Expected category ${category} to be valid`);
      }
    });

    it('Case 9: validates every canonical priority enum value', () => {
      for (const priority of COMPLAINT_PRIORITY_VALUES) {
        const res = createComplaintSchema.safeParse({
          title: 'Test issue summary',
          description: 'Detailed test issue description here.',
          category: 'plumbing',
          priority,
        });
        assert.strictEqual(res.success, true, `Expected priority ${priority} to be valid`);
      }
    });

    it('Case 10 & 11: rejects invalid category and invalid priority enum values with useful messages', () => {
      const badCat = createComplaintSchema.safeParse({
        title: 'Valid title',
        description: 'Valid detailed description.',
        category: 'Plumbing', // wrong casing
        priority: 'medium',
      });
      assert.strictEqual(badCat.success, false);
      if (!badCat.success) {
        assert.strictEqual(badCat.error.issues[0].path[0], 'category');
        assert.match(badCat.error.issues[0].message, /Unsupported complaint category/i);
      }

      const badPrio = createComplaintSchema.safeParse({
        title: 'Valid title',
        description: 'Valid detailed description.',
        category: 'plumbing',
        priority: 'NORMAL',
      });
      assert.strictEqual(badPrio.success, false);
      if (!badPrio.success) {
        assert.strictEqual(badPrio.error.issues[0].path[0], 'priority');
        assert.match(badPrio.error.issues[0].message, /Unsupported complaint priority/i);
      }
    });
  });

  // =========================================================================
  // 2. END-TO-END HTTP + SERVICE + RBAC + NOTIFICATION LIFECYCLE
  // =========================================================================
  describe('End-to-End Student -> Owner -> Warden -> Student Lifecycle', () => {
    it('Case 14 & 16: rejects unauthenticated submission (401) and empty summary via HTTP (400 field error)', async () => {
      const unauthApp = createTestApp();
      const s1 = unauthApp.listen(0);
      await new Promise((r) => s1.once('listening', r));
      const p1 = (s1.address() as any).port;
      try {
        const res = await fetch(`http://127.0.0.1:${p1}/api/v1/complaints`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Leak in bathroom',
            description: 'Continuous water dripping',
            category: 'plumbing',
            priority: 'medium',
          }),
        });
        assert.strictEqual(res.status, 401);
      } finally {
        s1.close();
      }

      const studentApp = createTestApp({
        userId: studentUserId,
        userContext: createStudentContext(),
      });
      const s2 = studentApp.listen(0);
      await new Promise((r) => s2.once('listening', r));
      const p2 = (s2.address() as any).port;
      try {
        const res = await fetch(`http://127.0.0.1:${p2}/api/v1/complaints`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: '   ',
            description: 'Valid issue description',
            category: 'plumbing',
            priority: 'medium',
          }),
        });
        assert.strictEqual(res.status, 400);
        const body: any = await res.json();
        assert.strictEqual(body.error.code, 'VALIDATION_ERROR');
        assert.ok(Array.isArray(body.error.details));
        assert.strictEqual(body.error.details[0].field, 'title');
        assert.strictEqual(body.error.details[0].message, 'Issue Summary is required.');
      } finally {
        s2.close();
      }
    });

    it('Case 12: rejects student complaint with 400 NO_ACTIVE_STAY when no stay/tenancy exists', async () => {
      const origTenantFind = TenantModel.find;
      const origUserFindById = UserModel.findById;

      try {
        (TenantModel as any).find = () => ({
          sort: () => ({
            lean: async () => [],
          }),
        });
        (UserModel as any).findById = () => ({
          lean: async () => null,
        });

        const app = createTestApp({
          userId: studentUserId,
          userContext: createStudentContext(),
        });
        const server = app.listen(0);
        await new Promise((r) => server.once('listening', r));
        const port = (server.address() as any).port;

        try {
          const res = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Bathroom faucet leaking continuously',
              description: 'Started today morning in bathroom.',
              category: 'plumbing',
              priority: 'medium',
            }),
          });
          assert.strictEqual(res.status, 400);
          const body: any = await res.json();
          assert.strictEqual(body.error.code, 'NO_ACTIVE_STAY');
        } finally {
          server.close();
        }
      } finally {
        TenantModel.find = origTenantFind;
        UserModel.findById = origUserFindById;
      }
    });

    it('Case 13: rejects ambiguous multiple-property context without propertyId (400 AMBIGUOUS_PROPERTY_CONTEXT) and blocks unauthorized cross-property spoof', async () => {
      const origTenantFind = TenantModel.find;

      try {
        (TenantModel as any).find = () => ({
          sort: () => ({
            lean: async () => [
              { _id: new Types.ObjectId(tenant1Id), propertyId: new Types.ObjectId(property1Id), status: 'active' },
              { _id: new Types.ObjectId(tenant2Id), propertyId: new Types.ObjectId(property2Id), status: 'active' },
            ],
          }),
        });

        const app = createTestApp({
          userId: studentUserId,
          userContext: createStudentContext(),
        });
        const server = app.listen(0);
        await new Promise((r) => server.once('listening', r));
        const port = (server.address() as any).port;

        try {
          // Omitting propertyId with 2 active properties
          const res1 = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Fan regulator broken',
              description: 'Ceiling fan stuck on highest speed.',
              category: 'electrical',
              priority: 'medium',
            }),
          });
          assert.strictEqual(res1.status, 400);
          const body1: any = await res1.json();
          assert.strictEqual(body1.error.code, 'AMBIGUOUS_PROPERTY_CONTEXT');

          // Attempting to spoof foreign propertyId
          const res2 = await fetch(`http://127.0.0.1:${port}/api/v1/complaints`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: foreignPropertyId,
              title: 'Fan regulator broken',
              description: 'Ceiling fan stuck on highest speed.',
              category: 'electrical',
              priority: 'medium',
            }),
          });
          assert.strictEqual(res2.status, 400);
          const body2: any = await res2.json();
          assert.strictEqual(body2.error.code, 'INELIGIBLE_TENANT');
        } finally {
          server.close();
        }
      } finally {
        TenantModel.find = origTenantFind;
      }
    });

    it('Cases 15, 17, 18, 19, 20: persists complaint cleanly without propertyId, prevents duplicates, notifies Owner & Warden, updates status, and syncs back to Student', async () => {
      const origTenantFind = TenantModel.find;
      const origPropertyFindOne = PropertyModel.findOne;
      const origPropertyFind = PropertyModel.find;
      const origAllocFindOne = AllocationModel.findOne;
      const origBedFindById = BedModel.findById;
      const origRoomFindById = RoomModel.findById;
      const origComplaintFindOne = ComplaintModel.findOne;
      const origComplaintCreate = ComplaintModel.create;
      const origComplaintFind = ComplaintModel.find;
      const origComplaintCount = ComplaintModel.countDocuments;
      const origEventCreate = ComplaintEventModel.create;
      const origEventFind = ComplaintEventModel.find;
      const origAuditCreate = AuditLogModel.create;
      const origRoleAssignFind = UserRoleAssignmentModel.find;
      const origNotifyUser = NotificationService.notifyUser;

      const storedComplaints: any[] = [];
      const storedEvents: any[] = [];
      const sentNotifications: any[] = [];

      const propertyDoc = {
        _id: new Types.ObjectId(property1Id),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'K Livings',
        slug: 'k-livings-indore',
        city: 'Indore',
      };

      const tenantDoc = {
        _id: new Types.ObjectId(tenant1Id),
        userId: new Types.ObjectId(studentUserId),
        propertyId: new Types.ObjectId(property1Id),
        status: 'active',
        profileSnapshot: {
          fullName: 'Rahul Sharma',
          email: 'rahul.resident@example.com',
          phone: '9876543210',
        },
      };

      const roomDoc = { _id: new Types.ObjectId(roomId), roomNumber: '101' };
      const bedDoc = { _id: new Types.ObjectId(bedId), bedCode: 'b01', roomId: new Types.ObjectId(roomId) };

      try {
        (TenantModel as any).find = () => ({
          sort: () => ({
            lean: async () => [tenantDoc],
          }),
          select: () => ({
            lean: async () => [tenantDoc],
          }),
        });

        (PropertyModel as any).findOne = () => ({
          lean: async () => propertyDoc,
        });

        (PropertyModel as any).find = () => ({
          select: () => ({
            lean: async () => [propertyDoc],
          }),
        });

        (AllocationModel as any).findOne = () => ({
          lean: async () => ({
            _id: new Types.ObjectId(),
            tenantId: tenantDoc._id,
            propertyId: propertyDoc._id,
            bedId: bedDoc._id,
            status: 'active',
          }),
        });

        (BedModel as any).findById = () => ({
          select: () => ({
            lean: async () => bedDoc,
          }),
        });

        (RoomModel as any).findById = () => ({
          select: () => ({
            lean: async () => roomDoc,
          }),
        });

        (UserRoleAssignmentModel as any).find = () => ({
          select: () => ({
            lean: async () => [{ userId: new Types.ObjectId(wardenUserId) }],
          }),
        });

        (NotificationService as any).notifyUser = async (
          recipientUserId: any,
          type: string,
          title: string,
          body: string
        ) => {
          sentNotifications.push({ recipientUserId: recipientUserId.toString(), type, title, body });
          return null;
        };

        (ComplaintModel as any).findOne = (query: any) => {
          // Duplicate check query uses createdAt.$gte; single-record lookup uses _id
          if (query._id) {
            const found = storedComplaints.find((c) => c._id.equals(query._id));
            return {
              populate() { return this; },
              async exec() { return found || null; },
              then(resolve: any, reject: any) {
                return Promise.resolve(found || null).then(resolve, reject);
              },
            };
          }
          const dup = storedComplaints.find(
            (c) =>
              c.createdBy.equals(query.createdBy) &&
              (c.propertyId?._id ? c.propertyId._id.equals(query.propertyId) : c.propertyId.equals(query.propertyId)) &&
              c.title === query.title &&
              c.description === query.description
          );
          return {
            lean: async () => dup || null,
          };
        };

        (ComplaintModel as any).create = async (data: any) => {
          const doc: any = {
            ...data,
            _id: new Types.ObjectId(),
            createdAt: new Date(),
            updatedAt: new Date(),
            toObject() {
              return { ...this, propertyId: propertyDoc, tenantId: tenantDoc, roomId: roomDoc, bedId: bedDoc };
            },
            async save() {
              this.updatedAt = new Date();
              return this;
            },
          };
          // Keep raw ObjectId-compatible helpers
          const stored = {
            ...doc,
            propertyId: propertyDoc,
            tenantId: tenantDoc,
            roomId: roomDoc,
            bedId: bedDoc,
          };
          storedComplaints.push(stored);
          return {
            ...doc,
            toObject: () => ({ ...data, _id: doc._id, createdAt: doc.createdAt, updatedAt: doc.updatedAt }),
          };
        };

        (ComplaintEventModel as any).create = async (data: any) => {
          const item = Array.isArray(data) ? data[0] : data;
          const ev = { ...item, _id: new Types.ObjectId() };
          storedEvents.push(ev);
          const result = {
            ...ev,
            toObject: () => ev,
          };
          return Array.isArray(data) ? [result] : result;
        };

        (AuditLogModel as any).create = async () => [{}];

        (ComplaintEventModel as any).find = (query: any) => ({
          sort: () => ({
            lean: async () => storedEvents.filter((e) => e.complaintId.equals(query.complaintId)),
          }),
        });

        (ComplaintModel as any).find = () => ({
          sort() { return this; },
          skip() { return this; },
          limit() { return this; },
          populate() { return this; },
          lean: async () => storedComplaints,
        });

        (ComplaintModel as any).countDocuments = async () => storedComplaints.length;

        // 1. Student submits exact 4-field form (no propertyId needed!)
        const studentApp = createTestApp({ userId: studentUserId, userContext: createStudentContext() });
        const studentServer = studentApp.listen(0);
        await new Promise((r) => studentServer.once('listening', r));
        const studentPort = (studentServer.address() as any).port;

        let createdComplaintId = '';
        let createdTicketNumber = '';

        try {
          const createRes = await fetch(`http://127.0.0.1:${studentPort}/api/v1/complaints`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Bathroom faucet leaking continuously',
              category: 'plumbing',
              priority: 'medium',
              description: 'Hot water faucet drips nonstop.\nFloor near sink gets wet.',
            }),
          });

          assert.strictEqual(createRes.status, 201);
          const createJson: any = await createRes.json();
          assert.strictEqual(createJson.success, true);
          const c = createJson.data.complaint;
          createdComplaintId = c.id;
          createdTicketNumber = c.complaintNumber;

          assert.ok(c.complaintNumber.startsWith('CMP-'));
          assert.strictEqual(c.propertyId, property1Id);
          assert.strictEqual(c.tenantId, tenant1Id);
          assert.strictEqual(c.roomId, roomId);
          assert.strictEqual(c.bedId, bedId);
          assert.strictEqual(c.tenant?.roomNumber, '101');
          assert.strictEqual(c.tenant?.bedCode, 'b01');
          assert.strictEqual(c.category, 'plumbing');
          assert.strictEqual(c.priority, 'medium');
          assert.strictEqual(c.status, 'open');

          // Owner & Warden both notified
          assert.ok(sentNotifications.some((n) => n.recipientUserId === ownerUserId && n.type === 'complaint'));
          assert.ok(sentNotifications.some((n) => n.recipientUserId === wardenUserId && n.type === 'complaint'));

          // Duplicate rapid submission blocked (HTTP 409)
          const dupRes = await fetch(`http://127.0.0.1:${studentPort}/api/v1/complaints`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Bathroom faucet leaking continuously',
              category: 'plumbing',
              priority: 'medium',
              description: 'Hot water faucet drips nonstop.\nFloor near sink gets wet.',
            }),
          });
          assert.strictEqual(dupRes.status, 409);
          const dupJson: any = await dupRes.json();
          assert.strictEqual(dupJson.error.code, 'DUPLICATE_COMPLAINT');
        } finally {
          studentServer.close();
        }

        // 2. Owner sees complaint in Owner complaints list
        const ownerApp = createTestApp({ userId: ownerUserId, userContext: createOwnerContext() });
        const ownerServer = ownerApp.listen(0);
        await new Promise((r) => ownerServer.once('listening', r));
        const ownerPort = (ownerServer.address() as any).port;

        try {
          const ownerListRes = await fetch(`http://127.0.0.1:${ownerPort}/api/v1/complaints`);
          assert.strictEqual(ownerListRes.status, 200);
          const ownerListJson: any = await ownerListRes.json();
          assert.strictEqual(ownerListJson.data.length, 1);
          assert.strictEqual(ownerListJson.data[0].complaintNumber, createdTicketNumber);
        } finally {
          ownerServer.close();
        }

        // 3. Warden sees complaint AND updates status to resolved -> notifies student
        const wardenApp = createTestApp({ userId: wardenUserId, userContext: createWardenContext() });
        const wardenServer = wardenApp.listen(0);
        await new Promise((r) => wardenServer.once('listening', r));
        const wardenPort = (wardenServer.address() as any).port;

        try {
          const wardenListRes = await fetch(`http://127.0.0.1:${wardenPort}/api/v1/complaints`);
          assert.strictEqual(wardenListRes.status, 200);
          const wardenListJson: any = await wardenListRes.json();
          assert.strictEqual(wardenListJson.data[0].id, createdComplaintId);

          const patchRes = await fetch(`http://127.0.0.1:${wardenPort}/api/v1/complaints/${createdComplaintId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'resolved',
              resolutionNotes: 'Replaced faucet washer and verified zero leakage.',
            }),
          });
          assert.strictEqual(patchRes.status, 200);
          const patchJson: any = await patchRes.json();
          assert.strictEqual(patchJson.data.complaint.status, 'resolved');
          assert.ok(
            sentNotifications.some(
              (n) => n.recipientUserId === studentUserId && n.title.includes(createdTicketNumber)
            )
          );
        } finally {
          wardenServer.close();
        }

        // 4. Student sees synchronized resolved status & timeline events
        const studentApp2 = createTestApp({ userId: studentUserId, userContext: createStudentContext() });
        const studentServer2 = studentApp2.listen(0);
        await new Promise((r) => studentServer2.once('listening', r));
        const studentPort2 = (studentServer2.address() as any).port;

        try {
          const detailRes = await fetch(`http://127.0.0.1:${studentPort2}/api/v1/complaints/${createdComplaintId}`);
          assert.strictEqual(detailRes.status, 200);
          const detailJson: any = await detailRes.json();
          assert.strictEqual(detailJson.data.complaint.status, 'resolved');
          assert.strictEqual(
            detailJson.data.complaint.resolutionNotes,
            'Replaced faucet washer and verified zero leakage.'
          );
          assert.strictEqual(detailJson.data.complaint.events.length, 2);
        } finally {
          studentServer2.close();
        }
      } finally {
        TenantModel.find = origTenantFind;
        PropertyModel.findOne = origPropertyFindOne;
        PropertyModel.find = origPropertyFind;
        AllocationModel.findOne = origAllocFindOne;
        BedModel.findById = origBedFindById;
        RoomModel.findById = origRoomFindById;
        ComplaintModel.findOne = origComplaintFindOne;
        ComplaintModel.create = origComplaintCreate;
        ComplaintModel.find = origComplaintFind;
        ComplaintModel.countDocuments = origComplaintCount;
        ComplaintEventModel.create = origEventCreate;
        ComplaintEventModel.find = origEventFind;
        AuditLogModel.create = origAuditCreate;
        UserRoleAssignmentModel.find = origRoleAssignFind;
        NotificationService.notifyUser = origNotifyUser;
      }
    });

    it('Case 21: Maintenance task created from Student complaint is visible to Student and synchronizes status (assigned -> in_progress -> completed/resolved)', async () => {
      const origTenantFind = TenantModel.find;
      const origTenantFindById = TenantModel.findById;
      const origPropertyFindOne = PropertyModel.findOne;
      const origComplaintFindOne = ComplaintModel.findOne;
      const origComplaintFind = ComplaintModel.find;
      const origEventCreate = ComplaintEventModel.create;
      const origTaskCreate = MaintenanceTaskModel.create;
      const origTaskFind = MaintenanceTaskModel.find;
      const origTaskCount = MaintenanceTaskModel.countDocuments;
      const origTaskFindOne = MaintenanceTaskModel.findOne;
      const origNotifyUser = NotificationService.notifyUser;

      const propertyDoc = {
        _id: new Types.ObjectId(property1Id),
        ownerId: new Types.ObjectId(ownerUserId),
        name: 'K Livings',
        slug: 'k-livings-indore',
        city: 'Indore',
      };
      const tenantDoc = {
        _id: new Types.ObjectId(tenant1Id),
        userId: new Types.ObjectId(studentUserId),
        propertyId: new Types.ObjectId(property1Id),
        status: 'active',
      };
      const complaintDoc: any = {
        _id: new Types.ObjectId('909b1f77bcf86cd799439077'),
        complaintNumber: 'CMP-202612-80242943',
        title: 'BATHROOM',
        description: 'BATHROOM TAP IS LEAKING',
        category: 'plumbing',
        priority: 'high',
        status: 'open',
        propertyId: propertyDoc._id,
        tenantId: tenantDoc._id,
        createdBy: new Types.ObjectId(studentUserId),
        async save() {
          return this;
        },
      };
      const storedTasks: any[] = [];
      const storedEvents: any[] = [];
      const sentNotifications: any[] = [];

      try {
        (TenantModel as any).find = () => ({
          select: () => ({
            lean: async () => [tenantDoc],
          }),
        });
        (TenantModel as any).findById = () => ({
          select: () => ({
            lean: async () => tenantDoc,
          }),
        });
        (PropertyModel as any).findOne = () => ({
          lean: async () => propertyDoc,
        });
        (ComplaintModel as any).findOne = (query: any) => {
          const matches =
            query._id && complaintDoc._id.equals(query._id)
              ? complaintDoc
              : null;
          return {
            populate() {
              return {
                lean: async () =>
                  matches
                    ? { ...matches, tenantId: tenantDoc }
                    : null,
              };
            },
            then(resolve: any, reject: any) {
              return Promise.resolve(matches).then(resolve, reject);
            },
          };
        };
        (ComplaintModel as any).find = () => ({
          select: () => ({
            lean: async () => [complaintDoc],
          }),
        });
        (ComplaintEventModel as any).create = async (data: any) => {
          const ev = { ...data, _id: new Types.ObjectId() };
          storedEvents.push(ev);
          return ev;
        };
        (NotificationService as any).notifyUser = async (
          recipientUserId: any,
          type: string,
          title: string,
          body: string
        ) => {
          sentNotifications.push({ recipientUserId: recipientUserId.toString(), type, title, body });
          return null;
        };
        (MaintenanceTaskModel as any).create = async (data: any) => {
          const taskObj: any = {
            ...data,
            _id: new Types.ObjectId(),
            createdAt: new Date(),
            updatedAt: new Date(),
            toObject() {
              return { ...this };
            },
            async save() {
              this.updatedAt = new Date();
              return this;
            },
          };
          storedTasks.push(taskObj);
          return taskObj;
        };
        (MaintenanceTaskModel as any).find = () => ({
          sort() { return this; },
          skip() { return this; },
          limit() { return this; },
          populate() { return this; },
          lean: async () =>
            storedTasks.map((t) => ({ ...t, propertyId: propertyDoc })),
        });
        (MaintenanceTaskModel as any).countDocuments = async () => storedTasks.length;
        (MaintenanceTaskModel as any).findOne = (query: any) => {
          const found = storedTasks.find((t) => query._id && t._id.equals(query._id));
          return {
            populate() { return this; },
            then(resolve: any, reject: any) {
              return Promise.resolve(
                found ? Object.assign(found, { propertyId: propertyDoc }) : null
              ).then(resolve, reject);
            },
          };
        };

        // 1. Owner converts complaint into maintenance task assigned to RAMESH
        const ownerApp = createTestApp({ userId: ownerUserId, userContext: createOwnerContext() });
        const ownerServer = ownerApp.listen(0);
        await new Promise((r) => ownerServer.once('listening', r));
        const ownerPort = (ownerServer.address() as any).port;

        let createdTaskId = '';
        try {
          const createTaskRes = await fetch(`http://127.0.0.1:${ownerPort}/api/v1/maintenance-tasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              propertyId: property1Id,
              complaintId: complaintDoc._id.toString(),
              title: 'Resolve CMP-202612-80242943: BATHROOM',
              description: 'BATHROOM TAP IS LEAKING',
              priority: 'high',
              assigneeName: 'RAMESH',
              status: 'open',
            }),
          });
          assert.strictEqual(createTaskRes.status, 201);
          const createTaskJson: any = await createTaskRes.json();
          createdTaskId = createTaskJson.data.task.id;

          // Assigning RAMESH transitions task to 'assigned' and syncs complaint to 'assigned'
          assert.strictEqual(createTaskJson.data.task.status, 'assigned');
          assert.strictEqual(complaintDoc.status, 'assigned');
          assert.ok(sentNotifications.some((n) => n.recipientUserId === studentUserId));
        } finally {
          ownerServer.close();
        }

        // 2. Student lists Maintenance Tasks -> SEES the Owner-created task linked to their complaint!
        const studentApp = createTestApp({ userId: studentUserId, userContext: createStudentContext() });
        const studentServer = studentApp.listen(0);
        await new Promise((r) => studentServer.once('listening', r));
        const studentPort = (studentServer.address() as any).port;

        try {
          const listRes = await fetch(
            `http://127.0.0.1:${studentPort}/api/v1/maintenance-tasks?complaintId=${complaintDoc._id.toString()}`
          );
          assert.strictEqual(listRes.status, 200);
          const listJson: any = await listRes.json();
          assert.strictEqual(listJson.data.length, 1);
          assert.strictEqual(listJson.data[0].title, 'Resolve CMP-202612-80242943: BATHROOM');
          assert.strictEqual(listJson.data[0].assigneeName, 'RAMESH');
          assert.strictEqual(listJson.data[0].status, 'assigned');
        } finally {
          studentServer.close();
        }

        // 3. Owner updates Maintenance Task status to completed -> syncs Complaint to resolved & notifies Student
        const ownerApp2 = createTestApp({ userId: ownerUserId, userContext: createOwnerContext() });
        const ownerServer2 = ownerApp2.listen(0);
        await new Promise((r) => ownerServer2.once('listening', r));
        const ownerPort2 = (ownerServer2.address() as any).port;

        try {
          const patchRes = await fetch(
            `http://127.0.0.1:${ownerPort2}/api/v1/maintenance-tasks/${createdTaskId}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                status: 'completed',
                notes: 'Tap spindle replaced by Ramesh.',
              }),
            }
          );
          assert.strictEqual(patchRes.status, 200);
          assert.strictEqual(complaintDoc.status, 'resolved');
          assert.strictEqual(complaintDoc.resolutionNotes, 'Tap spindle replaced by Ramesh.');
          assert.ok(storedEvents.some((e) => e.eventType === 'resolved' && e.toStatus === 'resolved'));
        } finally {
          ownerServer2.close();
        }

        // 4. Student checks Maintenance Tasks again -> sees status 'completed'
        const studentApp2 = createTestApp({ userId: studentUserId, userContext: createStudentContext() });
        const studentServer2 = studentApp2.listen(0);
        await new Promise((r) => studentServer2.once('listening', r));
        const studentPort2 = (studentServer2.address() as any).port;

        try {
          const listRes2 = await fetch(`http://127.0.0.1:${studentPort2}/api/v1/maintenance-tasks`);
          assert.strictEqual(listRes2.status, 200);
          const listJson2: any = await listRes2.json();
          assert.strictEqual(listJson2.data.length, 1);
          assert.strictEqual(listJson2.data[0].status, 'completed');
        } finally {
          studentServer2.close();
        }
      } finally {
        TenantModel.find = origTenantFind;
        TenantModel.findById = origTenantFindById;
        PropertyModel.findOne = origPropertyFindOne;
        ComplaintModel.findOne = origComplaintFindOne;
        ComplaintModel.find = origComplaintFind;
        ComplaintEventModel.create = origEventCreate;
        MaintenanceTaskModel.create = origTaskCreate;
        MaintenanceTaskModel.find = origTaskFind;
        MaintenanceTaskModel.countDocuments = origTaskCount;
        MaintenanceTaskModel.findOne = origTaskFindOne;
        NotificationService.notifyUser = origNotifyUser;
      }
    });
  });
});
