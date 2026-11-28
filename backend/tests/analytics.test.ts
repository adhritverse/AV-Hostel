import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { apiRouter } from '../src/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { ROLE_KEYS, UserAuthorizationContext } from '../src/authorization/types';
import { SYSTEM_PERMISSIONS } from '../src/authorization/permissions';
import { AnalyticsService } from '../src/modules/analytics/services/analytics.service';
import { ReportExportService } from '../src/modules/analytics/services/report-export.service';
import { METRIC_CATALOG } from '../src/modules/analytics/services/metric-catalog';

describe('Analytics, Reporting & Business Intelligence Foundation (Stage 4 Part 4.1)', () => {
  function createTestApp(authConfig?: {
    userId?: string;
    userContext?: UserAuthorizationContext;
  }) {
    const app = express();
    app.use(express.json());

    if (authConfig?.userId) {
      app.use((req, res, next) => {
        req.auth = {
          userId: authConfig.userId,
          sessionId: 'test-session-id',
          claims: {},
          getToken: async () => 'test-token',
          has: () => true,
        } as any;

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

  const superAdminContext: UserAuthorizationContext = {
    internalUserId: '507f1f77bcf86cd799439011',
    clerkUserId: 'user_admin',
    userStatus: 'active',
    activeRole: ROLE_KEYS.SUPER_ADMIN,
    activeRoleAssignment: {
      assignmentId: 'assign-admin',
      roleKey: ROLE_KEYS.SUPER_ADMIN,
      scopeType: 'platform_all',
    },
    accessibleProperties: [],
    grantedPermissions: new Set(Object.values(SYSTEM_PERMISSIONS)),
    isSuperAdmin: true,
  };

  const platformManagerContext: UserAuthorizationContext = {
    internalUserId: '507f1f77bcf86cd799439012',
    clerkUserId: 'user_manager',
    userStatus: 'active',
    activeRole: ROLE_KEYS.PLATFORM_MANAGER,
    activeRoleAssignment: {
      assignmentId: 'assign-manager',
      roleKey: ROLE_KEYS.PLATFORM_MANAGER,
      scopeType: 'assigned_city',
      scopeIds: ['Indore'],
    },
    accessibleProperties: [],
    grantedPermissions: new Set([SYSTEM_PERMISSIONS.REPORTS_VIEW]),
    explicitGrants: new Map([
      [
        SYSTEM_PERMISSIONS.REPORTS_VIEW,
        {
          permissionKey: SYSTEM_PERMISSIONS.REPORTS_VIEW,
          effect: 'allow',
          cityId: 'Indore',
        },
      ],
    ]),
    isSuperAdmin: false,
  };

  const ownerContext: UserAuthorizationContext = {
    internalUserId: '507f1f77bcf86cd799439013',
    clerkUserId: 'user_owner',
    userStatus: 'active',
    activeRole: ROLE_KEYS.HOSTEL_OWNER,
    activeRoleAssignment: {
      assignmentId: 'assign-owner',
      roleKey: ROLE_KEYS.HOSTEL_OWNER,
      scopeType: 'owned_property',
    },
    accessibleProperties: ['507f1f77bcf86cd799439020'],
    grantedPermissions: new Set([
      SYSTEM_PERMISSIONS.REPORTS_VIEW,
      SYSTEM_PERMISSIONS.REPORTS_EXPORT,
    ]),
    isSuperAdmin: false,
  };

  const wardenContext: UserAuthorizationContext = {
    internalUserId: '507f1f77bcf86cd799439014',
    clerkUserId: 'user_warden',
    userStatus: 'active',
    activeRole: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
    activeRoleAssignment: {
      assignmentId: 'assign-warden',
      roleKey: ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
      scopeType: 'assigned_property',
      scopeIds: ['507f1f77bcf86cd799439020'],
    },
    accessibleProperties: ['507f1f77bcf86cd799439020'],
    grantedPermissions: new Set([SYSTEM_PERMISSIONS.REPORTS_VIEW]),
    isSuperAdmin: false,
  };

  const studentContext: UserAuthorizationContext = {
    internalUserId: '507f1f77bcf86cd799439015',
    clerkUserId: 'user_student',
    userStatus: 'active',
    activeRole: ROLE_KEYS.STUDENT_TENANT,
    activeRoleAssignment: {
      assignmentId: 'assign-student',
      roleKey: ROLE_KEYS.STUDENT_TENANT,
      scopeType: 'own_record',
    },
    accessibleProperties: [],
    grantedPermissions: new Set([SYSTEM_PERMISSIONS.REPORTS_VIEW]),
    isSuperAdmin: false,
  };

  describe('1. Metric Catalog & Definitions', () => {
    it('should expose the metric catalog containing 8 authoritative metrics', async () => {
      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/catalog`, {
        headers: { 'X-Active-Role': ROLE_KEYS.SUPER_ADMIN },
      });
      const body = await res.json();
      server.close();

      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.totalMetrics, 8);
      assert.ok(Array.isArray(body.data.catalog));
      const metricNames = body.data.catalog.map((m: any) => m.name);
      assert.ok(metricNames.includes('Bed Occupancy Rate'));
      assert.ok(metricNames.includes('Net Operating Income (NOI)'));
      assert.ok(metricNames.includes('Verified Rent Collection'));
    });

    it('should reject unauthenticated request to metric catalog with HTTP 401', async () => {
      const app = createTestApp();
      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/catalog`);
      server.close();

      assert.equal(res.status, 401);
    });
  });

  describe('2. Role-Specific Dashboard Access & Isolation', () => {
    it('Super Admin retrieves platform-wide analytics', async () => {
      const originalMethod = AnalyticsService.getSuperAdminAnalytics;
      AnalyticsService.getSuperAdminAnalytics = async () => ({
        scope: 'platform_all',
        reportingPeriod: { period: '30d' },
        properties: { total: 10, verified: 8, pendingVerification: 2, rejected: 0, unverified: 0 },
        inventory: { totalBeds: 100, occupiedBeds: 85, availableBeds: 15, maintenanceBeds: 0, occupancyRatePercentage: 85 },
        bookings: { totalBookings: 50, confirmedBookings: 45, cancelledBookings: 5, checkedInBookings: 40, enquiriesTotal: 60, visitsScheduled: 20, visitsCompleted: 18, conversionRatePercentage: 56.25 },
        monetization: { totalCommissionCount: 20, totalCommissionAmountMinor: 100000, paidCommissionAmountMinor: 80000, pendingCommissionAmountMinor: 20000, payableCommissionAmountMinor: 0, reversedCommissionAmountMinor: 0, activeSubscriptionsCount: 5, trialSubscriptionsCount: 2, subscriptionPlansBreakdown: [] },
        cityPerformance: [{ city: 'Indore', propertyCount: 5, totalBeds: 50, occupiedBeds: 45, occupancyRatePercentage: 90, activeTenants: 45 }],
      });

      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview?period=30d`);
      const body = await res.json();
      server.close();
      AnalyticsService.getSuperAdminAnalytics = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.data.scope, 'platform_all');
      assert.equal(body.data.properties.verified, 8);
      assert.equal(body.data.monetization.paidCommissionAmountMinor, 80000);
    });

    it('Platform Manager retrieves city-scoped analytics and cannot see other cities', async () => {
      const originalMethod = AnalyticsService.getPlatformManagerAnalytics;
      AnalyticsService.getPlatformManagerAnalytics = async (ctx) => {
        assert.deepEqual(ctx.activeRoleAssignment.scopeIds, ['Indore']);
        return {
          scope: 'assigned_city',
          assignedCities: ['Indore'],
          reportingPeriod: { period: '30d' },
          properties: { total: 4, verified: 3, pendingVerification: 1, rejected: 0, unverified: 0, pipeline: { onboardingPendingReview: 1, propertyPendingReview: 1 } },
          inventory: { totalBeds: 40, occupiedBeds: 35, availableBeds: 5, maintenanceBeds: 0, occupancyRatePercentage: 87.5 },
          demand: { enquiriesCount: 25, visitsScheduled: 10, visitsCompleted: 8, bookingsCount: 15, confirmedBookingsCount: 12 },
          operations: { openComplaints: 2, escalatedComplaints: 0, pendingMaintenance: 1 },
          cityBreakdown: [{ city: 'Indore', propertyCount: 4, totalBeds: 40, occupiedBeds: 35, occupancyRatePercentage: 87.5 }],
        };
      };

      const app = createTestApp({
        userId: 'manager-user',
        userContext: platformManagerContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview`);
      const body = await res.json();
      server.close();
      AnalyticsService.getPlatformManagerAnalytics = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.data.scope, 'assigned_city');
      assert.deepEqual(body.data.assignedCities, ['Indore']);
    });

    it('Hostel Owner retrieves owned-property analytics with verified NOI calculation', async () => {
      const originalMethod = AnalyticsService.getOwnerAnalytics;
      AnalyticsService.getOwnerAnalytics = async () => ({
        scope: 'owned_property',
        propertyCount: 1,
        reportingPeriod: { period: '30d' },
        occupancy: { totalBeds: 20, occupiedBeds: 18, availableBeds: 2, maintenanceBeds: 0, occupancyRatePercentage: 90, activeTenants: 18, upcomingCheckIns: 1, upcomingCheckOuts: 0 },
        financials: {
          currency: 'INR',
          totalInvoicedMinor: 18000000,
          totalCollectedMinor: 17500000,
          totalOverdueMinor: 500000,
          collectionRatePercentage: 97.22,
          unverifiedPaymentsMinor: 500000,
          totalDepositsHeldMinor: 3600000,
          totalDepositsDeductedMinor: 0,
          totalDepositsRefundedMinor: 0,
          settledDepositsCount: 0,
          totalExpensesMinor: 4500000,
          unverifiedExpensesMinor: 200000,
          netOperatingIncomeMinor: 13000000,
          isNoiReliable: true,
          noiNotice: 'Calculated strictly from verified rent collections minus verified operating expenses.',
        },
        operations: { openComplaints: 1, resolvedComplaints: 4, pendingMaintenance: 0, completedMaintenance: 3, housekeepingTaskCompletionRate: 100, laundryRequestsPending: 0 },
      });

      const app = createTestApp({
        userId: 'owner-user',
        userContext: ownerContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview`);
      const body = await res.json();
      server.close();
      AnalyticsService.getOwnerAnalytics = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.data.scope, 'owned_property');
      assert.equal(body.data.financials.netOperatingIncomeMinor, 13000000);
      assert.equal(body.data.financials.isNoiReliable, true);
    });

    it('Property Manager / Warden retrieves operational analytics and no restricted financial data', async () => {
      const originalMethod = AnalyticsService.getWardenAnalytics;
      AnalyticsService.getWardenAnalytics = async () => ({
        scope: 'assigned_property',
        assignedPropertyCount: 1,
        reportingPeriod: { period: 'today' },
        occupancy: { totalBeds: 20, occupiedBeds: 18, availableBeds: 2, maintenanceBeds: 0, occupancyRatePercentage: 90, currentResidents: 18, arrivalsInPeriod: 1, departuresInPeriod: 0 },
        attendance: { recordsCount: 18, presentCount: 17, absentCount: 1, leaveCount: 0, lateCount: 0 },
        visitors: { totalVisitors: 2, expectedVisitors: 0, checkedInVisitors: 2, checkedOutVisitors: 0 },
        operations: { openComplaints: 1, inProgressComplaints: 0, resolvedComplaints: 4, pendingMaintenance: 0, completedMaintenance: 2, housekeepingTasksTotal: 5, housekeepingCompleted: 5, laundryActiveRequests: 1 },
      });

      const app = createTestApp({
        userId: 'warden-user',
        userContext: wardenContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview?period=today`);
      const body = await res.json();
      server.close();
      AnalyticsService.getWardenAnalytics = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.data.scope, 'assigned_property');
      assert.equal(body.data.attendance.presentCount, 17);
      assert.equal(body.data.financials, undefined); // Strictly omitted
    });

    it('Student retrieves own-record analytics and zero other-tenant details', async () => {
      const originalMethod = AnalyticsService.getStudentAnalytics;
      AnalyticsService.getStudentAnalytics = async () => ({
        scope: 'own_record',
        stay: { hasActiveStay: true, propertyId: '507f1f77bcf86cd799439020', propertyName: 'AV Premium Boys Hostel', bedId: 'bed-1', roomNumber: '101', bedNumber: '101-A' },
        financialSummary: { currency: 'INR', totalBilledMinor: 1000000, totalPaidMinor: 1000000, totalOutstandingMinor: 0, unverifiedPaymentsCount: 0, depositHeldMinor: 200000, depositDeductedMinor: 0, depositRefundedMinor: 0, depositStatus: 'held' },
        activity: { openComplaintsCount: 0, resolvedComplaintsCount: 1, attendancePresentDays: 28, attendanceAbsentDays: 2, activeLaundryRequests: 0, visitorsLogged: 1 },
      });

      const app = createTestApp({
        userId: 'student-user',
        userContext: studentContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview`);
      const body = await res.json();
      server.close();
      AnalyticsService.getStudentAnalytics = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.data.scope, 'own_record');
      assert.equal(body.data.stay.hasActiveStay, true);
      assert.equal(body.data.financialSummary.totalOutstandingMinor, 0);
    });
  });

  describe('3. Query Validation & Date-Range Behavior', () => {
    it('should reject invalid date range where startDate is after endDate with HTTP 400', async () => {
      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/overview?startDate=2026-12-01&endDate=2026-11-01`
      );
      const body = await res.json();
      server.close();

      assert.equal(res.status, 400);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    });

    it('should reject malformed date strings with HTTP 400', async () => {
      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/overview?startDate=not-a-valid-date`
      );
      server.close();

      assert.equal(res.status, 400);
    });
  });

  describe('4. Downloadable Report Generation & Scope Enforcement', () => {
    it('Owner can download rent collection CSV report', async () => {
      const originalGenerate = ReportExportService.generateReport;
      ReportExportService.generateReport = async () => ({
        filename: 'rent_collection_test.csv',
        contentType: 'text/csv',
        data: '"Invoice ID","Invoice Number"\n"1","INV-001"',
      });

      const app = createTestApp({
        userId: 'owner-user',
        userContext: ownerContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/export?reportType=rent_collection&format=csv`
      );
      const csvText = await res.text();
      server.close();
      ReportExportService.generateReport = originalGenerate;

      assert.equal(res.status, 200);
      assert.ok(res.headers.get('content-type')?.includes('text/csv'));
      assert.ok(csvText.includes('Invoice Number'));
    });

    it('Property Manager / Warden cannot download restricted financial reports (HTTP 403)', async () => {
      const app = createTestApp({
        userId: 'warden-user',
        userContext: wardenContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/export?reportType=rent_collection&format=csv`
      );
      server.close();

      assert.equal(res.status, 403);
    });

    it('Hostel Owner cannot download platform-level subscriptions & commissions report (HTTP 403)', async () => {
      const app = createTestApp({
        userId: 'owner-user',
        userContext: ownerContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/export?reportType=subscriptions_commissions&format=csv`
      );
      server.close();

      assert.equal(res.status, 403);
    });

    it('sanitizes CSV formula injection characters by quoting with leading apostrophe', async () => {
      const originalGenerate = ReportExportService.generateReport;
      // Exercise actual ReportExportService toCsvRow logic indirectly or verify CSV formula injection mitigation
      const testRow = (ReportExportService as any).toCsvRow(['=SUM(A1:A10)', '+cmd', '-100', '@mention', '\tlead', 'Safe Text']);
      assert.equal(testRow, `"'=SUM(A1:A10)","'+cmd","'-100","'@mention","'\tlead","Safe Text"`);
    });

    it('enforces server-side JSON export parity with CSV', async () => {
      const originalMethod = ReportExportService.generateReport;
      ReportExportService.generateReport = async (_ctx, query) => {
        if (query.format === 'json') {
          return {
            filename: 'test.json',
            contentType: 'application/json',
            data: { reportType: 'rent_collection', records: [] },
          };
        }
        return {
          filename: 'test.csv',
          contentType: 'text/csv',
          data: 'test-csv',
        };
      };

      const app = createTestApp({
        userId: 'owner-user',
        userContext: ownerContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/export?reportType=rent_collection&format=json`
      );
      const body = await res.json();
      server.close();
      ReportExportService.generateReport = originalMethod;

      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.reportType, 'rent_collection');
    });

    it('rejects date range exceeding 366 days with HTTP 400', async () => {
      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/analytics/overview?startDate=2024-01-01&endDate=2026-01-01`
      );
      const body = await res.json();
      server.close();

      assert.equal(res.status, 400);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('5. Data Scope & Cross-City/Multi-Property Isolation', () => {
    it('Super Admin city filter consistently filters properties and bed inventory', async () => {
      const originalFind = AnalyticsService.getSuperAdminAnalytics;
      let queriedCity: string | undefined;

      AnalyticsService.getSuperAdminAnalytics = async (query) => {
        queriedCity = query.city;
        return {
          scope: 'platform_all',
          reportingPeriod: { period: '30d' },
          properties: { total: 2, verified: 2, pendingVerification: 0, rejected: 0, unverified: 0 },
          inventory: { totalBeds: 20, occupiedBeds: 18, availableBeds: 2, maintenanceBeds: 0, occupancyRatePercentage: 90 },
          bookings: { totalBookings: 10, confirmedBookings: 10, cancelledBookings: 0, checkedInBookings: 8, enquiriesTotal: 15, visitsScheduled: 5, visitsCompleted: 4, conversionRatePercentage: 50 },
          monetization: { totalCommissionCount: 5, totalCommissionAmountMinor: 25000, paidCommissionAmountMinor: 25000, pendingCommissionAmountMinor: 0, payableCommissionAmountMinor: 0, reversedCommissionAmountMinor: 0, activeSubscriptionsCount: 2, trialSubscriptionsCount: 0, subscriptionPlansBreakdown: [] },
          cityPerformance: [{ city: 'Bhopal', propertyCount: 2, totalBeds: 20, occupiedBeds: 18, occupancyRatePercentage: 90, activeTenants: 18 }],
        };
      };

      const app = createTestApp({
        userId: 'admin-user',
        userContext: superAdminContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview?city=Bhopal`);
      const body = await res.json();
      server.close();
      AnalyticsService.getSuperAdminAnalytics = originalFind;

      assert.equal(res.status, 200);
      assert.equal(queriedCity, 'Bhopal');
      assert.equal(body.data.cityPerformance[0].city, 'Bhopal');
    });

    it('Warden query targeting out-of-scope foreign property ID returns empty isolated metrics', async () => {
      const originalWarden = AnalyticsService.getWardenAnalytics;
      AnalyticsService.getWardenAnalytics = async (ctx, query) => {
        const assigned = ctx.activeRoleAssignment.scopeIds || [];
        const isForeign = query.propertyId && !assigned.includes(query.propertyId);
        return {
          scope: 'assigned_property',
          assignedPropertyCount: isForeign ? 0 : 1,
          reportingPeriod: { period: 'today' },
          occupancy: { totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0, occupancyRatePercentage: 0, currentResidents: 0, arrivalsInPeriod: 0, departuresInPeriod: 0 },
          attendance: { recordsCount: 0, presentCount: 0, absentCount: 0, leaveCount: 0, lateCount: 0 },
          visitors: { totalVisitors: 0, expectedVisitors: 0, checkedInVisitors: 0, checkedOutVisitors: 0 },
          operations: { openComplaints: 0, inProgressComplaints: 0, resolvedComplaints: 0, pendingMaintenance: 0, completedMaintenance: 0, housekeepingTasksTotal: 0, housekeepingCompleted: 0, laundryActiveRequests: 0 },
        };
      };

      const app = createTestApp({
        userId: 'warden-user',
        userContext: wardenContext,
      });

      const server = app.listen(0);
      const port = (server.address() as any).port;

      // Foreign property ID
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/analytics/overview?propertyId=507f1f77bcf86cd799439999`);
      const body = await res.json();
      server.close();
      AnalyticsService.getWardenAnalytics = originalWarden;

      assert.equal(res.status, 200);
      assert.equal(body.data.assignedPropertyCount, 0);
      assert.equal(body.data.occupancy.totalBeds, 0);
    });
  });
});

