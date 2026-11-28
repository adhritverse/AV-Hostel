import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express, { Request, Response } from 'express';
import { Types } from 'mongoose';
import {
  ROLE_KEYS,
  UserAuthorizationContext,
} from '../src/authorization/types';
import { PropertyService } from '../src/modules/properties/services/property.service';
import { InventoryService } from '../src/modules/properties/services/inventory.service';
import { PropertyModel } from '../src/database/models/properties/Property';
import { propertyRouter } from '../src/modules/properties/routes/property.routes';

describe('Stage 1 Part 1.1 — Comprehensive Authentication & RBAC Security Verification', () => {
  const propertyIdA = new Types.ObjectId().toString();
  const propertyIdB = new Types.ObjectId().toString();
  const ownerIdA = new Types.ObjectId().toString();
  const ownerIdB = new Types.ObjectId().toString();
  const wardenId = new Types.ObjectId().toString();
  const studentIdA = new Types.ObjectId().toString();

  function createMockUserContext(
    roleKey: any,
    userId: string,
    scopeType: any,
    scopeIds: string[]
  ): UserAuthorizationContext {
    return {
      internalUserId: userId,
      clerkUserId: `clerk_${userId}`,
      email: `${roleKey}@example.com`,
      displayName: `User ${roleKey}`,
      userStatus: 'active',
      activeRole: roleKey,
      activeRoleAssignment: {
        assignmentId: new Types.ObjectId().toString(),
        roleKey,
        roleName: roleKey,
        scopeType,
        scopeIds,
      },
      availableRoleAssignments: [],
      explicitGrants: new Map(),
    };
  }

  describe('1. Cross-Property & Anti-Probing Security (SRS §5.3)', () => {
    it('Hostel Owner cannot view another owner property (returns anti-probing 404)', async () => {
      const ownerCtx = createMockUserContext(ROLE_KEYS.HOSTEL_OWNER, ownerIdA, 'owned_property', [propertyIdA]);

      const originalFindOne = PropertyModel.findOne;
      PropertyModel.findOne = () =>
        ({
          _id: new Types.ObjectId(propertyIdB),
          ownerId: new Types.ObjectId(ownerIdB),
          name: 'Owner B Hostel',
          city: 'Kota',
          isDeleted: false,
        } as any);

      try {
        await assert.rejects(
          async () => {
            await PropertyService.getPropertyById(propertyIdB, ownerCtx);
          },
          (err: any) => {
            assert.strictEqual(err.name, 'PropertyNotFoundError');
            return true;
          }
        );
      } finally {
        PropertyModel.findOne = originalFindOne;
      }
    });

    it('Property Manager / Warden cannot view unassigned property (returns anti-probing 404)', async () => {
      const wardenCtx = createMockUserContext(
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        wardenId,
        'assigned_property',
        [propertyIdA] // Only assigned to propertyIdA
      );

      const originalFindOne = PropertyModel.findOne;
      PropertyModel.findOne = () =>
        ({
          _id: new Types.ObjectId(propertyIdB),
          ownerId: new Types.ObjectId(ownerIdB),
          name: 'Unassigned Property B',
          city: 'Kota',
          isDeleted: false,
        } as any);

      try {
        await assert.rejects(
          async () => {
            await PropertyService.getPropertyById(propertyIdB, wardenCtx);
          },
          (err: any) => {
            assert.strictEqual(err.name, 'PropertyNotFoundError');
            return true;
          }
        );
      } finally {
        PropertyModel.findOne = originalFindOne;
      }
    });

    it('Property Manager / Warden CAN view inventory of assigned property', async () => {
      const wardenCtx = createMockUserContext(
        ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        wardenId,
        'assigned_property',
        [propertyIdA]
      );

      const originalFindOne = PropertyModel.findOne;
      PropertyModel.findOne = () =>
        ({
          _id: new Types.ObjectId(propertyIdA),
          ownerId: new Types.ObjectId(ownerIdA),
          name: 'Assigned Property A',
          city: 'Kota',
          isDeleted: false,
        } as any);

      try {
        const prop = await InventoryService.verifyPropertyAccess(propertyIdA, wardenCtx);
        assert.ok(prop);
        assert.strictEqual(prop.name, 'Assigned Property A');
      } finally {
        PropertyModel.findOne = originalFindOne;
      }
    });
  });

  describe('2. Cross-City Isolation Security (SRS §2.1, §5.3)', () => {
    it('Platform Manager cannot view property in an unassigned city', async () => {
      const managerCtx = createMockUserContext(
        ROLE_KEYS.PLATFORM_MANAGER,
        new Types.ObjectId().toString(),
        'assigned_city',
        ['Kota'] // Only assigned to Kota
      );

      const originalFindOne = PropertyModel.findOne;
      PropertyModel.findOne = () =>
        ({
          _id: new Types.ObjectId(propertyIdA),
          ownerId: new Types.ObjectId(ownerIdA),
          name: 'Jaipur Residency',
          city: 'Jaipur', // Unassigned city
          isDeleted: false,
        } as any);

      try {
        await assert.rejects(
          async () => {
            await PropertyService.getPropertyById(propertyIdA, managerCtx);
          },
          (err: any) => {
            assert.strictEqual(err.name, 'PropertyNotFoundError');
            return true;
          }
        );
      } finally {
        PropertyModel.findOne = originalFindOne;
      }
    });
  });

  describe('3. Role Spoofing & Route Guard Security (SRS §2.1, §7.2)', () => {
    it('Student / Tenant role is rejected from calling Owner property creation with HTTP 403', async () => {
      const studentCtx = createMockUserContext(ROLE_KEYS.STUDENT_TENANT, studentIdA, 'own_record', []);
      const app = express();
      app.use(express.json());
      app.use((req, res, next) => {
        req.auth = { userId: 'clerk_student', sessionId: 'sess_1', claims: {} };
        req.userContext = studentCtx;
        next();
      });
      app.use('/properties', propertyRouter);

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/properties`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Spoofed Property' }),
        });
        assert.strictEqual(res.status, 403);
        const data = (await res.json()) as any;
        assert.strictEqual(data.error.code, 'FORBIDDEN');
      } finally {
        server.close();
      }
    });

    it('Suspended user is rejected with HTTP 403 USER_INACTIVE before reaching controller', async () => {
      const suspendedCtx = createMockUserContext(ROLE_KEYS.HOSTEL_OWNER, ownerIdA, 'owned_property', [propertyIdA]);
      suspendedCtx.userStatus = 'suspended';

      const app = express();
      app.use(express.json());
      app.use((req, res, next) => {
        req.auth = { userId: 'clerk_owner', sessionId: 'sess_1', claims: {} };
        req.userContext = suspendedCtx;
        next();
      });
      app.use('/properties', propertyRouter);

      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const port = (server.address() as any).port;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/properties`);
        assert.strictEqual(res.status, 403);
        const data = (await res.json()) as any;
        assert.strictEqual(data.error.code, 'USER_INACTIVE');
      } finally {
        server.close();
      }
    });
  });
});
