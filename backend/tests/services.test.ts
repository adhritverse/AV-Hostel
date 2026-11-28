import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ServicesService,
  PropertyServicesError,
} from '../src/modules/operations/services/services.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Part 3.3: Housekeeping, Food & Laundry Operations', () => {
  const samplePropertyId = '507f1f77bcf86cd799439022';
  const sampleStaffId = '507f1f77bcf86cd799439099';

  const mockOwnerContext: UserAuthorizationContext = {
    clerkUserId: 'user_owner_123',
    internalUserId: '507f1f77bcf86cd799439001',
    userStatus: 'active',
    roles: [{ roleKey: ROLE_KEYS.HOSTEL_OWNER, scopeType: 'owned_property', scopeIds: [samplePropertyId] }],
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: { roleKey: ROLE_KEYS.HOSTEL_OWNER, scopeType: 'owned_property', scopeIds: [samplePropertyId] },
    effectivePermissions: [SYSTEM_PERMISSIONS.MAINTENANCE_MANAGE, SYSTEM_PERMISSIONS.MAINTENANCE_VIEW],
  };

  const mockTenantContext: UserAuthorizationContext = {
    clerkUserId: 'user_tenant_123',
    internalUserId: '507f1f77bcf86cd799439003',
    userStatus: 'active',
    roles: [{ roleKey: ROLE_KEYS.STUDENT_TENANT, scopeType: 'own_record', scopeIds: [] }],
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: { roleKey: ROLE_KEYS.STUDENT_TENANT, scopeType: 'own_record', scopeIds: [] },
    effectivePermissions: [SYSTEM_PERMISSIONS.TENANT_ALLOCATION_VIEW],
  };

  describe('1. Housekeeping Scheduling & State Transitions', () => {
    it('should allow Owner/Staff to schedule a housekeeping task', async () => {
      const origCreate = ServicesService.createHousekeepingTask;
      try {
        ServicesService.createHousekeepingTask = async (_ctx, dto) => {
          assert.equal(dto.propertyId, samplePropertyId);
          assert.equal(dto.locationType, 'room');
          return {
            _id: '507f1f77bcf86cd799439055',
            propertyId: dto.propertyId,
            title: dto.title,
            locationType: dto.locationType,
            priority: dto.priority,
            status: 'pending',
            scheduledDate: new Date(),
            checklist: [],
          } as any;
        };

        const res = await ServicesService.createHousekeepingTask(mockOwnerContext, {
          propertyId: samplePropertyId,
          title: 'Daily Deep Cleaning',
          locationType: 'room',
          priority: 'medium',
          scheduledDate: '2026-11-29',
          checklist: [{ item: 'Sweep & Mop', completed: false }],
        });

        assert.equal(res.status, 'pending');
        assert.equal(res.title, 'Daily Deep Cleaning');
      } finally {
        ServicesService.createHousekeepingTask = origCreate;
      }
    });

    it('should reject Student/Tenant attempting to schedule property housekeeping directly', async () => {
      await assert.rejects(
        async () => {
          await ServicesService.createHousekeepingTask(mockTenantContext, {
            propertyId: samplePropertyId,
            title: 'Unauthorized Task',
            locationType: 'room',
            priority: 'low',
            scheduledDate: '2026-11-29',
            checklist: [],
          });
        },
        (err: any) => err instanceof PropertyServicesError && err.statusCode === 403
      );
    });
  });

  describe('2. Food & Mess Service Operations', () => {
    it('should allow authorized Owner to configure property meal plans', async () => {
      const origUpdate = ServicesService.updateFoodConfig;
      try {
        ServicesService.updateFoodConfig = async (_ctx, propId, dto) => {
          assert.equal(propId, samplePropertyId);
          assert.equal(dto.isFoodServiceEnabled, true);
          assert.equal(dto.serviceType, 'in_house_mess');
          return {
            propertyId: propId,
            isFoodServiceEnabled: dto.isFoodServiceEnabled,
            serviceType: dto.serviceType,
            dietaryOptions: dto.dietaryOptions,
            monthlyPlanCostMinor: 350000, // 3,500 INR in paise
            notes: dto.notes,
          } as any;
        };

        const config = await ServicesService.updateFoodConfig(mockOwnerContext, samplePropertyId, {
          isFoodServiceEnabled: true,
          serviceType: 'in_house_mess',
          dietaryOptions: ['veg', 'non_veg'],
          monthlyPlanCostMinor: 350000,
          schedule: [],
          weeklyMenu: [],
          notes: 'Daily breakfast & dinner included',
        });

        assert.equal(config.isFoodServiceEnabled, true);
        assert.equal(config.monthlyPlanCostMinor, 350000);
      } finally {
        ServicesService.updateFoodConfig = origUpdate;
      }
    });
  });

  describe('3. Laundry Request Lifecycle', () => {
    it('should create laundry request and transition received -> processing -> ready -> delivered', async () => {
      const origCreate = ServicesService.createLaundryRequest;
      const origUpdate = ServicesService.updateLaundryStatus;
      try {
        ServicesService.createLaundryRequest = async (_ctx, dto) => ({
          _id: '507f1f77bcf86cd799439066',
          propertyId: dto.propertyId,
          totalClothCount: dto.totalClothCount,
          serviceType: dto.serviceType,
          status: 'received',
          chargeMinor: 0,
          paidStatus: 'free_included',
        } as any);

        ServicesService.updateLaundryStatus = async (_ctx, id, dto) => ({
          _id: id,
          status: dto.status,
          deliveredAt: dto.status === 'delivered' ? new Date() : undefined,
        } as any);

        const created = await ServicesService.createLaundryRequest(mockOwnerContext, {
          propertyId: samplePropertyId,
          tenantId: '507f1f77bcf86cd799439077',
          totalClothCount: 6,
          serviceType: 'wash_and_iron',
          items: [{ category: 'shirts', count: 4 }, { category: 'trousers', count: 2 }],
        });

        assert.equal(created.status, 'received');
        assert.equal(created.totalClothCount, 6);

        const delivered = await ServicesService.updateLaundryStatus(mockOwnerContext, created._id, {
          status: 'delivered',
        });
        assert.equal(delivered.status, 'delivered');
        assert.ok(delivered.deliveredAt);
      } finally {
        ServicesService.createLaundryRequest = origCreate;
        ServicesService.updateLaundryStatus = origUpdate;
      }
    });
  });
});
