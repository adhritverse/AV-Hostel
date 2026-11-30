import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectDatabase } from '../src/database';
import { runCompleteSeed, SeedSummary } from '../src/database/seed';
import { OperationsDashboardService } from '../src/modules/operations/services/operations-dashboard.service';
import { AnalyticsService } from '../src/modules/analytics/services/analytics.service';
import { UserModel } from '../src/database/models/users/User';
import { UserRoleAssignmentModel } from '../src/database/models/access-control/UserRoleAssignment';
import { PropertyModel } from '../src/database/models/properties/Property';
import { BedModel } from '../src/database/models/inventory/Bed';
import { InvoiceModel } from '../src/database/models/finance/Invoice';
import { ManualPaymentModel } from '../src/database/models/finance/ManualPayment';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';

describe('AV-Hostel End-to-End Seed Data & Role Journey Verification', () => {
  let summary: SeedSummary;
  let sihkUser: any;
  let superAdminUser: any;
  let pmUser: any;
  let ownerUser: any;
  let studentUser: any;
  let primaryProperty: any;

  before(async () => {
    await connectDatabase();
    summary = await runCompleteSeed();

    sihkUser = await UserModel.findOne({ email: 'sihk350@gmail.com' });
    superAdminUser = await UserModel.findOne({ email: 'tanayagrawal.av@gmail.com' });
    pmUser = await UserModel.findOne({ email: 'connectarox@gmail.com' });
    ownerUser = await UserModel.findOne({ email: 'owner.sharma@avhostel.com' });
    studentUser = await UserModel.findOne({ email: 'student.aarav@avhostel.com' });
    primaryProperty = await PropertyModel.findOne({ slug: 'greenview-luxury-student-living-koramangala' });
  });

  after(async () => {
    const mongoose = await import('mongoose');
    await mongoose.default.disconnect();
  });

  describe('1. Seed Integrity & Relationships', () => {
    it('should seed all 5 primary roles and permissions', () => {
      assert.ok(summary.users.superAdmin);
      assert.strictEqual(summary.users.platformManagersCount, 2);
      assert.strictEqual(summary.users.ownersCount, 3);
      assert.strictEqual(summary.users.propertyManagersCount, 2);
      assert.ok(summary.users.studentsCount >= 15);
    });

    it('should seed realistic properties across multiple cities', () => {
      assert.ok(summary.inventory.propertiesCount >= 5);
      assert.ok(summary.inventory.totalBedsCount >= 30);
    });

    it('should maintain strict financial consistency (Invoice totals and payments)', async () => {
      const invoices = await InvoiceModel.find({ propertyId: primaryProperty._id });
      assert.ok(invoices.length > 0);

      for (const inv of invoices) {
        const computedLineItemSum = inv.lineItems.reduce((acc, item) => acc + item.amountMinor, 0);
        assert.strictEqual(inv.totalMinor, computedLineItemSum, `Invoice ${inv.invoiceNumber} total must match line items`);

        if (inv.status === 'paid') {
          assert.strictEqual(inv.balanceMinor, 0);
        } else if (inv.status === 'partially_paid') {
          assert.ok(inv.balanceMinor > 0 && inv.balanceMinor < inv.totalMinor);
        }
      }
    });
  });

  describe('2. Property Manager / Warden Dashboard for sihk350@gmail.com', () => {
    it('should return live, non-zero operational metrics for sihk350', async () => {
      assert.ok(sihkUser, 'User sihk350@gmail.com must exist');
      const assignment: any = await UserRoleAssignmentModel.findOne({ userId: sihkUser._id, isActive: true }).populate('roleId');
      assert.ok(assignment, 'Active role assignment must exist');
      assert.strictEqual(assignment.roleId.key, ROLE_KEYS.PROPERTY_MANAGER_WARDEN);

      const userContext: UserAuthorizationContext = {
        userId: sihkUser.clerkUserId,
        internalUserId: sihkUser._id.toString(),
        email: sihkUser.email,
        displayName: sihkUser.displayName,
        userStatus: 'active',
        activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        activeRoleAssignment: {
          roleId: assignment.roleId._id.toString(),
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          scopeType: assignment.scopeType,
          scopeIds: assignment.scopeIds,
        },
        permissions: [],
      };

      const opsData = await OperationsDashboardService.getDashboardData(userContext);

      // Verify Non-Zero Dashboard Metrics
      assert.ok(opsData.metrics.totalBeds > 0, 'Total beds must be populated');
      assert.ok(opsData.metrics.occupiedBeds > 0, 'Occupied beds must be > 0');
      assert.ok(opsData.metrics.vacantBeds > 0, 'Vacant beds must be > 0');
      assert.ok(opsData.metrics.occupancyRatePercentage > 0, 'Occupancy rate must be > 0%');
      assert.ok(opsData.metrics.activeTenants > 0, 'Active tenants must be > 0');
      assert.ok(opsData.metrics.openComplaints > 0, 'Open complaints must be > 0');
      assert.ok(opsData.metrics.pendingMaintenanceTasks > 0, 'Pending maintenance tasks must be > 0');
      assert.strictEqual(opsData.metrics.todayArrivals, 1, "Today's arrivals must be 1");
      assert.strictEqual(opsData.metrics.todayDepartures, 1, "Today's departures must be 1");
      assert.ok(opsData.recentComplaints.length > 0, 'Recent complaints list must be populated');
      assert.ok(opsData.recentMaintenanceTasks.length > 0, 'Recent maintenance list must be populated');
    });

    it('should return live warden analytics with attendance, visitors and occupancy', async () => {
      const assignment: any = await UserRoleAssignmentModel.findOne({ userId: sihkUser._id, isActive: true }).populate('roleId');

      const userContext: UserAuthorizationContext = {
        userId: sihkUser.clerkUserId,
        internalUserId: sihkUser._id.toString(),
        email: sihkUser.email,
        displayName: sihkUser.displayName,
        userStatus: 'active',
        activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
        activeRoleAssignment: {
          roleId: assignment.roleId._id.toString(),
          roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
          scopeType: assignment.scopeType,
          scopeIds: assignment.scopeIds,
        },
        permissions: [],
      };

      const analytics = await AnalyticsService.getWardenAnalytics(userContext, { period: '30d' });

      assert.strictEqual(analytics.scope, 'assigned_property');
      assert.ok(analytics.occupancy.totalBeds > 0);
      assert.ok(analytics.occupancy.occupiedBeds > 0);
      assert.ok(analytics.attendance.recordsCount > 0, 'Attendance roll call records must be seeded');
      assert.ok(analytics.visitors.totalVisitors > 0, 'Visitor passes must be seeded');
      assert.ok(analytics.operations.housekeepingTasksTotal > 0, 'Housekeeping tasks must be seeded');
    });
  });

  describe('3. Multi-Role RBAC Scope Isolation', () => {
    it('Platform Manager should only see properties within their assigned city', async () => {
      const assignment: any = await UserRoleAssignmentModel.findOne({ userId: pmUser._id, isActive: true }).populate('roleId');

      const pmContext: UserAuthorizationContext = {
        userId: pmUser.clerkUserId,
        internalUserId: pmUser._id.toString(),
        email: pmUser.email,
        displayName: pmUser.displayName,
        userStatus: 'active',
        activeRole: ROLE_KEYS.PLATFORM_MANAGER,
        activeRoleAssignment: {
          roleId: assignment.roleId._id.toString(),
          roleKey: ROLE_KEYS.PLATFORM_MANAGER,
          scopeType: 'assigned_city',
          scopeIds: ['Bengaluru'],
        },
        permissions: [],
      };

      const pmDashboard = await OperationsDashboardService.getDashboardData(pmContext);
      // All properties in scope must be located in Bengaluru
      const propertiesInScope = await PropertyModel.find({ _id: { $in: pmDashboard.scopeSummary.propertyIds } });
      for (const p of propertiesInScope) {
        assert.strictEqual(p.city, 'Bengaluru');
      }
    });

    it('Hostel Owner should only see properties they own', async () => {
      const assignment: any = await UserRoleAssignmentModel.findOne({ userId: ownerUser._id, isActive: true }).populate('roleId');

      const ownerContext: UserAuthorizationContext = {
        userId: ownerUser.clerkUserId,
        internalUserId: ownerUser._id.toString(),
        email: ownerUser.email,
        displayName: ownerUser.displayName,
        userStatus: 'active',
        activeRole: ROLE_KEYS.HOSTEL_OWNER,
        activeRoleAssignment: {
          roleId: assignment.roleId._id.toString(),
          roleKey: ROLE_KEYS.HOSTEL_OWNER,
          scopeType: 'owned_property',
          scopeIds: [],
        },
        permissions: [],
      };

      const ownerDashboard = await OperationsDashboardService.getDashboardData(ownerContext);
      const propertiesInScope = await PropertyModel.find({ _id: { $in: ownerDashboard.scopeSummary.propertyIds } });
      for (const p of propertiesInScope) {
        assert.strictEqual(p.ownerId.toString(), ownerUser._id.toString());
      }
    });
  });
});
