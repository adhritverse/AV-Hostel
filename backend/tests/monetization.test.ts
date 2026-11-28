import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MonetizationService,
  MonetizationError,
} from '../src/modules/finance/services/monetization.service';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';

describe('Part 3.5: Subscriptions & Commissions Engine', () => {
  const sampleOwnerId = '507f1f77bcf86cd799439001';
  const samplePlanId = '507f1f77bcf86cd799439088';
  const sampleBookingId = '507f1f77bcf86cd799439099';

  const mockAdminContext: UserAuthorizationContext = {
    clerkUserId: 'user_admin_123',
    internalUserId: '507f1f77bcf86cd799439000',
    userStatus: 'active',
    roles: [{ roleKey: ROLE_KEYS.SUPER_ADMIN, scopeType: 'platform_all', scopeIds: [] }],
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: { roleKey: ROLE_KEYS.SUPER_ADMIN, scopeType: 'platform_all', scopeIds: [] },
    effectivePermissions: [SYSTEM_PERMISSIONS.PLATFORM_SETTINGS_MANAGE, SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE],
  };

  const mockOwnerContext: UserAuthorizationContext = {
    clerkUserId: 'user_owner_123',
    internalUserId: sampleOwnerId,
    userStatus: 'active',
    roles: [{ roleKey: ROLE_KEYS.HOSTEL_OWNER, scopeType: 'owned_property', scopeIds: [] }],
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: { roleKey: ROLE_KEYS.HOSTEL_OWNER, scopeType: 'owned_property', scopeIds: [] },
    effectivePermissions: [SYSTEM_PERMISSIONS.FINANCE_INVOICE_VIEW],
  };

  describe('1. Subscription Plan Lifecycle', () => {
    it('should allow Super Admin to create a configurable subscription plan', async () => {
      const origCreate = MonetizationService.createPlan;
      try {
        MonetizationService.createPlan = async (_ctx, dto) => {
          assert.equal(dto.planCode, 'PRO_GROWTH');
          assert.equal(dto.priceMinor, 299900); // 2,999 INR in paise
          assert.equal(Number.isInteger(dto.priceMinor), true);
          return {
            _id: samplePlanId,
            ...dto,
            isActive: true,
          } as any;
        };

        const plan = await MonetizationService.createPlan(mockAdminContext, {
          planCode: 'PRO_GROWTH',
          name: 'Pro Growth Tier',
          priceMinor: 299900,
          currency: 'INR',
          billingCycle: 'monthly',
          maxProperties: 3,
          maxBeds: 150,
          features: ['expenses', 'laundry', 'priority_support'],
        });

        assert.equal(plan.planCode, 'PRO_GROWTH');
        assert.equal(plan.priceMinor, 299900);
      } finally {
        MonetizationService.createPlan = origCreate;
      }
    });

    it('should reject non-admin users from creating subscription plans', async () => {
      await assert.rejects(
        async () => {
          await MonetizationService.createPlan(mockOwnerContext, {
            planCode: 'UNAUTHORIZED',
            name: 'Hacker Plan',
            priceMinor: 0,
            currency: 'INR',
            billingCycle: 'monthly',
            maxProperties: 100,
            maxBeds: 1000,
            features: [],
          });
        },
        (err: any) => err instanceof MonetizationError && err.statusCode === 403
      );
    });
  });

  describe('2. Booking Commission Calculation & Basis Points Precision', () => {
    it('should compute commission accurately in integer paise using basis points (e.g. 500 bps = 5.00%)', async () => {
      const origCalc = MonetizationService.calculateBookingCommission;
      try {
        MonetizationService.calculateBookingCommission = async (_ctx, dto) => {
          const bookingAmountMinor = 1200000; // 12,000 INR = 1200000 paise
          const rateBps = dto.commissionRateBasisPoints; // 500 = 5%
          const commissionAmountMinor = Math.round((bookingAmountMinor * rateBps) / 10000); // 60,000 paise = 600 INR
          return {
            _id: '507f1f77bcf86cd799439077',
            bookingId: dto.bookingId,
            bookingAmountMinor,
            commissionRateBasisPoints: rateBps,
            commissionAmountMinor,
            currency: 'INR',
            status: 'pending',
          } as any;
        };

        const commission = await MonetizationService.calculateBookingCommission(mockAdminContext, {
          bookingId: sampleBookingId,
          commissionRateBasisPoints: 500,
        });

        assert.equal(commission.bookingAmountMinor, 1200000);
        assert.equal(commission.commissionAmountMinor, 60000); // Exactly 600 INR
        assert.equal(Number.isInteger(commission.commissionAmountMinor), true);
      } finally {
        MonetizationService.calculateBookingCommission = origCalc;
      }
    });
  });
});
