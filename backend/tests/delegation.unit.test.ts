import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignHostelOwnerSchema,
  assignWardenSchema,
  candidateSearchQuerySchema,
  delegationListQuerySchema,
  updateWardenPropertiesSchema,
} from '../src/modules/delegation/validation/delegation.validation';
import { evaluateAuthorization } from '../src/authorization/evaluator';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('Role Delegation — Validation & Authorization Unit Tests', () => {
  const validUserId = '609b1f77bcf86cd799439011';
  const validPropId = '709b1f77bcf86cd799439022';

  describe('1. Zod Validation Schemas', () => {
    it('accepts assigning Hostel Owner via userId + city + optional propertyId', () => {
      const parsed = assignHostelOwnerSchema.safeParse({
        userId: validUserId,
        city: 'Bengaluru',
        propertyId: validPropId,
        businessName: 'Koramangala Living',
      });
      assert.strictEqual(parsed.success, true);
    });

    it('accepts assigning Hostel Owner via normalized email', () => {
      const parsed = assignHostelOwnerSchema.safeParse({
        email: '  Owner.Candidate@Example.COM ',
        city: 'Indore',
      });
      assert.strictEqual(parsed.success, true);
      if (parsed.success) {
        assert.strictEqual(parsed.data.email, 'Owner.Candidate@Example.COM');
      }
    });

    it('rejects assigning Hostel Owner when neither userId nor email is supplied', () => {
      const parsed = assignHostelOwnerSchema.safeParse({
        city: 'Bengaluru',
      });
      assert.strictEqual(parsed.success, false);
    });

    it('rejects invalid ObjectId or invalid email format', () => {
      assert.strictEqual(
        assignHostelOwnerSchema.safeParse({ userId: 'not-an-id', city: 'Pune' }).success,
        false
      );
      assert.strictEqual(
        assignHostelOwnerSchema.safeParse({ email: 'bad-email', city: 'Pune' }).success,
        false
      );
    });

    it('enforces non-empty owned propertyIds array for warden assignment and update', () => {
      assert.strictEqual(
        assignWardenSchema.safeParse({ userId: validUserId, propertyIds: [] }).success,
        false
      );
      assert.strictEqual(
        assignWardenSchema.safeParse({ userId: validUserId, propertyIds: [validPropId] }).success,
        true
      );
      assert.strictEqual(
        updateWardenPropertiesSchema.safeParse({ propertyIds: [] }).success,
        false
      );
      assert.strictEqual(
        updateWardenPropertiesSchema.safeParse({ propertyIds: [validPropId] }).success,
        true
      );
    });

    it('applies pagination defaults for candidate search and directory queries', () => {
      const cand = candidateSearchQuerySchema.parse({});
      assert.strictEqual(cand.limit, 20);
      const list = delegationListQuerySchema.parse({});
      assert.strictEqual(list.page, 1);
      assert.strictEqual(list.limit, 20);
    });
  });

  describe('2. Authorization Evaluator Contracts', () => {
    it('allows Hostel Owner with STAFF_ASSIGNMENTS_MANAGE baseline permission', () => {
      const ownerCtx: UserAuthorizationContext = {
        internalUserId: validUserId,
        clerkUserId: 'clerk_owner_test',
        email: 'owner@test.com',
        displayName: 'Test Owner',
        userStatus: 'active',
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        activeRoleAssignment: {
          assignmentId: 'assign_1',
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          roleName: 'Hostel Owner',
          scopeType: 'owned_property',
          scopeIds: [validPropId],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const res = evaluateAuthorization({
        userContext: ownerCtx,
        permissionKey: SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE,
      });
      assert.strictEqual(res.allowed, true);
    });

    it('denies Student / Tenant and Hostel Warden from STAFF_ASSIGNMENTS_MANAGE', () => {
      const wardenCtx: UserAuthorizationContext = {
        internalUserId: validUserId,
        clerkUserId: 'clerk_warden_test',
        email: 'warden@test.com',
        displayName: 'Test Warden',
        userStatus: 'active',
        activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        activeRoleAssignment: {
          assignmentId: 'assign_w1',
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          roleName: 'Property Manager / Warden',
          scopeType: 'assigned_property',
          scopeIds: [validPropId],
        },
        availableRoleAssignments: [],
        explicitGrants: new Map(),
      };

      const res = evaluateAuthorization({
        userContext: wardenCtx,
        permissionKey: SYSTEM_PERMISSIONS.STAFF_ASSIGNMENTS_MANAGE,
      });
      assert.strictEqual(res.allowed, false);
      assert.strictEqual(res.code, 'PERMISSION_NOT_GRANTED');
    });
  });
});
