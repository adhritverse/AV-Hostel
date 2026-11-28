import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { propertyRouter } from '../src/modules/properties/routes/property.routes';
import {
  InventoryService,
  InventoryNotFoundError,
  HierarchyConflictError,
  DeletionIntegrityError,
} from '../src/modules/properties/services/inventory.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { errorHandler } from '../src/middleware/errorHandler';

describe('Property Inventory Structure Foundation (Task 2.5)', () => {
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
          sessionId: 'test_session_inventory',
          claims: {},
        };
        if (authConfig.userContext) {
          req.userContext = authConfig.userContext;
        }
        next();
      });
    }

    app.use('/api/v1/properties', propertyRouter);
    app.use(errorHandler);
    return app;
  }

  const ownerUserId = '507f1f77bcf86cd799439011';
  const ownerClerkId = 'clerk_owner_inv';
  const otherOwnerUserId = '609b1f77bcf86cd799439022';
  const validPropertyId = '709b1f77bcf86cd799439033';
  const foreignPropertyId = '709b1f77bcf86cd799439099';
  const validBuildingId = '809b1f77bcf86cd799439044';
  const validFloorId = '809b1f77bcf86cd799439055';
  const validRoomId = '809b1f77bcf86cd799439066';
  const validBedId = '809b1f77bcf86cd799439077';

  function createOwnerContext(overrides?: Partial<UserAuthorizationContext>): UserAuthorizationContext {
    return {
      internalUserId: ownerUserId,
      clerkUserId: ownerClerkId,
      email: 'owner@example.com',
      displayName: 'Hostel Owner',
      userStatus: 'active',
      activeRole: ROLE_KEYS.HOSTEL_OWNER,
      activeRoleAssignment: {
        assignmentId: 'assign_owner_inv',
        roleKey: ROLE_KEYS.HOSTEL_OWNER,
        roleName: 'Hostel Owner',
        scopeType: 'owned_property',
        scopeIds: [],
      },
      availableRoleAssignments: [],
      explicitGrants: new Map(),
      ...overrides,
    };
  }

  // =========================================================================
  // BUILDINGS
  // =========================================================================
  describe('Building API', () => {
    it('POST /:propertyId/buildings: creates building for authorized owner', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createBuilding;
      InventoryService.createBuilding = async (propId, dto) => {
        return {
          id: validBuildingId,
          propertyId: propId,
          name: dto.name,
          code: dto.code,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/buildings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Tower A', code: 'T-A' }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.building.name, 'Tower A');
        assert.strictEqual(body.data.building.code, 'T-A');
      } finally {
        server.close();
        InventoryService.createBuilding = originalCreate;
      }
    });

    it('POST /:propertyId/buildings: returns 404 for unowned property (ID probing protection)', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createBuilding;
      InventoryService.createBuilding = async () => {
        throw new InventoryNotFoundError('Property not found.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${foreignPropertyId}/buildings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Tower B' }),
        });

        assert.strictEqual(res.status, 404);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'NOT_FOUND');
      } finally {
        server.close();
        InventoryService.createBuilding = originalCreate;
      }
    });

    it('GET /:propertyId/buildings: lists buildings with pagination', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalList = InventoryService.listBuildings;
      InventoryService.listBuildings = async (propId) => {
        return {
          buildings: [
            {
              id: validBuildingId,
              propertyId: propId,
              name: 'Tower A',
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          ],
          pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/buildings`);
        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.length, 1);
        assert.strictEqual(body.data[0].name, 'Tower A');
      } finally {
        server.close();
        InventoryService.listBuildings = originalList;
      }
    });

    it('DELETE /:propertyId/buildings/:id: rejects deletion with 409 if active floors exist', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalDelete = InventoryService.deleteBuilding;
      InventoryService.deleteBuilding = async () => {
        throw new DeletionIntegrityError('Cannot delete building: floors are attached to this building.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/buildings/${validBuildingId}`,
          { method: 'DELETE' }
        );

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'DELETION_INTEGRITY_CONFLICT');
      } finally {
        server.close();
        InventoryService.deleteBuilding = originalDelete;
      }
    });
  });

  // =========================================================================
  // FLOORS
  // =========================================================================
  describe('Floor API', () => {
    it('POST /:propertyId/floors: creates floor for authorized owner and valid building', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createFloor;
      InventoryService.createFloor = async (propId, dto) => {
        return {
          id: validFloorId,
          propertyId: propId,
          buildingId: dto.buildingId,
          name: dto.name,
          level: dto.level,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/floors`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingId: validBuildingId,
            name: '1st Floor',
            level: 1,
          }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.floor.name, '1st Floor');
        assert.strictEqual(body.data.floor.level, 1);
      } finally {
        server.close();
        InventoryService.createFloor = originalCreate;
      }
    });

    it('POST /:propertyId/floors: rejects floor creation with 400 when buildingId does not belong to property', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createFloor;
      InventoryService.createFloor = async () => {
        throw new HierarchyConflictError('Building does not belong to the specified property or does not exist.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/floors`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingId: '909b1f77bcf86cd799439099', // foreign building
            name: '1st Floor',
            level: 1,
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'HIERARCHY_CONFLICT');
      } finally {
        server.close();
        InventoryService.createFloor = originalCreate;
      }
    });

    it('DELETE /:propertyId/floors/:id: rejects deletion with 409 if active rooms exist', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalDelete = InventoryService.deleteFloor;
      InventoryService.deleteFloor = async () => {
        throw new DeletionIntegrityError('Cannot delete floor: rooms are attached to this floor.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/floors/${validFloorId}`,
          { method: 'DELETE' }
        );

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'DELETION_INTEGRITY_CONFLICT');
      } finally {
        server.close();
        InventoryService.deleteFloor = originalDelete;
      }
    });
  });

  // =========================================================================
  // ROOMS
  // =========================================================================
  describe('Room API', () => {
    it('POST /:propertyId/rooms: creates room with capacity and amenities', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createRoom;
      InventoryService.createRoom = async (propId, dto) => {
        return {
          id: validRoomId,
          propertyId: propId,
          buildingId: dto.buildingId,
          floorId: dto.floorId,
          roomNumber: dto.roomNumber,
          sharingType: dto.sharingType || 'single',
          capacity: dto.capacity,
          amenities: dto.amenities || [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/rooms`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingId: validBuildingId,
            floorId: validFloorId,
            roomNumber: '101',
            sharingType: 'double',
            capacity: 2,
            amenities: ['attached_bathroom', 'ac'],
          }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.room.roomNumber, '101');
        assert.strictEqual(body.data.room.capacity, 2);
      } finally {
        server.close();
        InventoryService.createRoom = originalCreate;
      }
    });

    it('POST /:propertyId/rooms: rejects invalid capacity (0 or negative) with HTTP 400', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/rooms`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingId: validBuildingId,
            floorId: validFloorId,
            roomNumber: '102',
            capacity: 0, // Invalid!
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('DELETE /:propertyId/rooms/:id: rejects deletion with 409 if active beds exist', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalDelete = InventoryService.deleteRoom;
      InventoryService.deleteRoom = async () => {
        throw new DeletionIntegrityError('Cannot delete room: beds are attached to this room.');
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/rooms/${validRoomId}`,
          { method: 'DELETE' }
        );

        assert.strictEqual(res.status, 409);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'DELETION_INTEGRITY_CONFLICT');
      } finally {
        server.close();
        InventoryService.deleteRoom = originalDelete;
      }
    });
  });

  // =========================================================================
  // BEDS
  // =========================================================================
  describe('Bed API', () => {
    it('POST /:propertyId/beds: creates bed with integer minor units for rent and deposit', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalCreate = InventoryService.createBed;
      InventoryService.createBed = async (propId, dto) => {
        return {
          id: validBedId,
          propertyId: propId,
          roomId: dto.roomId,
          bedCode: dto.bedCode,
          status: dto.status || 'available',
          rentAmountMinor: dto.rentAmountMinor,
          depositAmountMinor: dto.depositAmountMinor,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/beds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: validRoomId,
            bedCode: '101-A',
            status: 'available',
            rentAmountMinor: 1200000, // 12,000 INR
            depositAmountMinor: 2000000, // 20,000 INR
          }),
        });

        assert.strictEqual(res.status, 201);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
        assert.strictEqual(body.data.bed.bedCode, '101-A');
        assert.strictEqual(body.data.bed.rentAmountMinor, 1200000);
        assert.strictEqual(body.data.bed.depositAmountMinor, 2000000);
      } finally {
        server.close();
        InventoryService.createBed = originalCreate;
      }
    });

    it('POST /:propertyId/beds: rejects floating point rent amount with HTTP 400', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/beds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: validRoomId,
            bedCode: '101-B',
            rentAmountMinor: 12000.5, // Float not allowed!
            depositAmountMinor: 2000000,
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('POST /:propertyId/beds: rejects invalid bed status with HTTP 400', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/beds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: validRoomId,
            bedCode: '101-C',
            status: 'unsupported_status_xyz', // Not a supported bed status enum!
            rentAmountMinor: 1000000,
            depositAmountMinor: 2000000,
          }),
        });

        assert.strictEqual(res.status, 400);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'VALIDATION_ERROR');
      } finally {
        server.close();
      }
    });

    it('DELETE /:propertyId/beds/:id: soft deletes bed successfully', async () => {
      const ownerCtx = createOwnerContext();
      const app = createTestApp({ userId: ownerClerkId, userContext: ownerCtx });

      const originalDelete = InventoryService.deleteBed;
      InventoryService.deleteBed = async () => {
        return { success: true, message: 'Bed deleted successfully.' };
      };

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/beds/${validBedId}`,
          { method: 'DELETE' }
        );

        assert.strictEqual(res.status, 200);
        const body = (await res.json()) as any;
        assert.strictEqual(body.success, true);
      } finally {
        server.close();
        InventoryService.deleteBed = originalDelete;
      }
    });
  });

  // =========================================================================
  // SECURITY & SCOPE REGRESSION
  // =========================================================================
  describe('Security & Scope Regression', () => {
    it('rejects unauthorized roles (e.g. Student) from inventory creation with HTTP 403', async () => {
      const studentCtx: UserAuthorizationContext = {
        internalUserId: '507f1f77bcf86cd799439099',
        clerkUserId: 'clerk_student',
        email: 'student@example.com',
        displayName: 'Student',
        userStatus: 'active',
        activeRole: ROLE_KEYS.STUDENT_TENANT,
        activeRoleAssignment: {
          assignmentId: 'assign_student',
          roleKey: ROLE_KEYS.STUDENT_TENANT,
          roleName: 'Student / Tenant',
          scopeType: 'own_record',
          scopeIds: [],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const app = createTestApp({ userId: 'clerk_student', userContext: studentCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/buildings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Unauthorized Tower' }),
        });

        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'FORBIDDEN');
      } finally {
        server.close();
      }
    });

    it('rejects suspended accounts with HTTP 403 USER_INACTIVE', async () => {
      const suspendedCtx = createOwnerContext({ userStatus: 'suspended' });
      const app = createTestApp({ userId: ownerClerkId, userContext: suspendedCtx });
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/v1/properties/${validPropertyId}/buildings`);
        assert.strictEqual(res.status, 403);
        const body = (await res.json()) as any;
        assert.strictEqual(body.error?.code, 'USER_INACTIVE');
      } finally {
        server.close();
      }
    });
  });
});
