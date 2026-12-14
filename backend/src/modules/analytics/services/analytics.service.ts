import { Types } from 'mongoose';
import { UserModel } from '../../../database/models/users/User';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { EnquiryModel } from '../../../database/models/enquiries/Enquiry';
import { VisitModel } from '../../../database/models/enquiries/Visit';
import { CommissionModel, SubscriptionModel, SubscriptionPlanModel } from '../../../database/models/finance';
import { InvoiceModel } from '../../../database/models/finance/Invoice';
import { ManualPaymentModel } from '../../../database/models/finance/ManualPayment';
import { ExpenseModel } from '../../../database/models/finance/Expense';
import { DepositModel } from '../../../database/models/finance/Deposit';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { ComplaintModel } from '../../../database/models/operations/Complaint';
import { MaintenanceTaskModel } from '../../../database/models/operations/MaintenanceTask';
import { AttendanceModel } from '../../../database/models/operations/Attendance';
import { VisitorModel } from '../../../database/models/operations/Visitor';
import { HousekeepingTaskModel } from '../../../database/models/operations/HousekeepingTask';
import { LaundryRequestModel } from '../../../database/models/operations/LaundryRequest';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import { buildCitiesRegex } from '../../../shared/city-scope.utils';
import {
  SuperAdminAnalytics,
  PlatformManagerAnalytics,
  OwnerAnalytics,
  WardenAnalytics,
  StudentAnalytics,
  AnalyticsQueryFilters,
} from '../types/analytics.types';

export class AnalyticsService {
  /**
   * Helper to resolve start and end dates from period or query filter.
   */
  public static resolvePeriodDates(query: AnalyticsQueryFilters): {
    startDate?: Date;
    endDate?: Date;
    period: string;
  } {
    const period = query.period || '30d';
    const now = new Date();

    if (query.startDate && query.endDate) {
      const start = new Date(query.startDate);
      const end = new Date(query.endDate);
      // Ensure end date includes the full day if no specific time was provided
      if (typeof query.endDate === 'string' && !query.endDate.includes('T')) {
        end.setHours(23, 59, 59, 999);
      }
      return {
        startDate: start,
        endDate: end,
        period: 'custom',
      };
    }

    if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      return { startDate: start, endDate: end, period };
    }

    if (period === '7d') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { startDate: start, endDate: now, period };
    }

    if (period === '30d') {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { startDate: start, endDate: now, period };
    }

    if (period === '90d') {
      const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      return { startDate: start, endDate: now, period };
    }

    if (period === 'all_time') {
      return { startDate: undefined, endDate: now, period };
    }

    return { startDate: undefined, endDate: now, period: '30d' };
  }

  /**
   * 1. Super Admin Platform-Wide Analytics
   */
  public static async getSuperAdminAnalytics(
    query: AnalyticsQueryFilters
  ): Promise<SuperAdminAnalytics> {
    const { startDate, endDate, period } = this.resolvePeriodDates(query);

    const propertyMatch: any = { isDeleted: { $ne: true } };
    if (query.city) {
      propertyMatch.city = new RegExp(`^${query.city}$`, 'i');
    }

    // 1. Property counts and authoritative property IDs for city filter
    const properties = await PropertyModel.find(propertyMatch).select('_id verificationStatus');
    const propertyIds = properties.map((p) => p._id);

    let totalProps = 0;
    let verifiedProps = 0;
    let pendingProps = 0;
    let rejectedProps = 0;
    let unverifiedProps = 0;

    properties.forEach((item) => {
      totalProps += 1;
      if (item.verificationStatus === 'verified') verifiedProps += 1;
      else if (
        item.verificationStatus === 'submitted' ||
        item.verificationStatus === 'under_review' ||
        item.verificationStatus === 'changes_requested'
      )
        pendingProps += 1;
      else if (item.verificationStatus === 'rejected') rejectedProps += 1;
      else if (item.verificationStatus === 'unverified') unverifiedProps += 1;
    });

    // 2. Inventory / Bed counts (Scoped to city propertyIds when query.city is supplied)
    const bedMatch: any = { isDeleted: { $ne: true } };
    if (query.city) {
      bedMatch.propertyId = { $in: propertyIds };
    }
    const bedAgg = await BedModel.aggregate([
      { $match: bedMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    let totalBeds = 0;
    let occupiedBeds = 0;
    let availableBeds = 0;
    let maintenanceBeds = 0;

    bedAgg.forEach((item) => {
      totalBeds += item.count;
      if (item._id === 'occupied') occupiedBeds = item.count;
      else if (item._id === 'available') availableBeds = item.count;
      else if (item._id === 'maintenance' || item._id === 'blocked') maintenanceBeds += item.count;
    });

    const activeRentableBeds = occupiedBeds + availableBeds;
    const occupancyRate = activeRentableBeds > 0
      ? Math.round((occupiedBeds / activeRentableBeds) * 10000) / 100
      : 0;

    // 3. Bookings & Enquiries (Scoped to city propertyIds when query.city is supplied)
    const dateMatch: any = {};
    if (startDate || endDate) {
      dateMatch.createdAt = {};
      if (startDate) dateMatch.createdAt.$gte = startDate;
      if (endDate) dateMatch.createdAt.$lte = endDate;
    }

    const bookingMatch: any = { ...dateMatch, isDeleted: { $ne: true } };
    const enquiryMatch: any = { ...dateMatch, isDeleted: { $ne: true } };
    const visitMatch: any = { ...dateMatch, isDeleted: { $ne: true } };

    if (query.city) {
      bookingMatch.propertyId = { $in: propertyIds };
      enquiryMatch.propertyId = { $in: propertyIds };
      visitMatch.propertyId = { $in: propertyIds };
    }

    const [bookingAgg, enquiryCount, visitAgg] = await Promise.all([
      BookingModel.aggregate([
        { $match: bookingMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      EnquiryModel.countDocuments(enquiryMatch),
      VisitModel.aggregate([
        { $match: visitMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    let totalBookings = 0;
    let confirmedBookings = 0;
    let cancelledBookings = 0;
    let checkedInBookings = 0;

    bookingAgg.forEach((item) => {
      totalBookings += item.count;
      if (item._id === 'confirmed') confirmedBookings = item.count;
      else if (item._id === 'cancelled') cancelledBookings = item.count;
      else if (item._id === 'checked_in') checkedInBookings = item.count;
    });

    let visitsScheduled = 0;
    let visitsCompleted = 0;
    visitAgg.forEach((item) => {
      if (item._id === 'scheduled' || item._id === 'completed') visitsScheduled += item.count;
      if (item._id === 'completed') visitsCompleted = item.count;
    });

    const totalLeads = enquiryCount + visitsScheduled;
    const conversionRate = totalLeads > 0
      ? Math.round((confirmedBookings / totalLeads) * 10000) / 100
      : 0;

    // 4. Commissions & Subscriptions
    const [commissionAgg, subscriptions, plans] = await Promise.all([
      CommissionModel.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amountMinor: { $sum: '$commissionAmountMinor' },
          },
        },
      ]),
      SubscriptionModel.find({}),
      SubscriptionPlanModel.find({}),
    ]);

    let totalCommissionCount = 0;
    let totalCommissionAmountMinor = 0;
    let paidCommissionAmountMinor = 0;
    let pendingCommissionAmountMinor = 0;
    let payableCommissionAmountMinor = 0;
    let reversedCommissionAmountMinor = 0;

    commissionAgg.forEach((item) => {
      totalCommissionCount += item.count;
      totalCommissionAmountMinor += item.amountMinor;
      if (item._id === 'paid') paidCommissionAmountMinor = item.amountMinor;
      else if (item._id === 'pending') pendingCommissionAmountMinor = item.amountMinor;
      else if (item._id === 'payable') payableCommissionAmountMinor = item.amountMinor;
      else if (item._id === 'reversed') reversedCommissionAmountMinor = item.amountMinor;
    });

    let activeSubscriptionsCount = 0;
    let trialSubscriptionsCount = 0;
    const planCountMap: Record<string, number> = {};

    subscriptions.forEach((sub) => {
      if (sub.status === 'active') activeSubscriptionsCount++;
      if (sub.status === 'trial') trialSubscriptionsCount++;
      const pId = sub.planId ? sub.planId.toString() : 'unknown';
      planCountMap[pId] = (planCountMap[pId] || 0) + 1;
    });

    const planBreakdown = plans.map((plan) => ({
      planCode: plan.planCode,
      planName: plan.name,
      count: planCountMap[plan._id.toString()] || 0,
    }));

    // 5. City-wise performance
    const cityMatch: any = { isDeleted: { $ne: true } };
    if (query.city) {
      cityMatch.city = new RegExp(`^${query.city}$`, 'i');
    }

    const cityAgg = await PropertyModel.aggregate([
      { $match: cityMatch },
      {
        $group: {
          _id: '$city',
          propertyCount: { $sum: 1 },
          propertyIds: { $push: '$_id' },
        },
      },
      { $sort: { propertyCount: -1 } },
      { $limit: 15 },
    ]);

    const cityPerformance = await Promise.all(
      cityAgg.map(async (c) => {
        const pIds = c.propertyIds;
        const [bedsAgg, activeTenantCount] = await Promise.all([
          BedModel.aggregate([
            { $match: { propertyId: { $in: pIds }, isDeleted: { $ne: true } } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
          ]),
          TenantModel.countDocuments({
            propertyId: { $in: pIds },
            status: 'active',
            isDeleted: { $ne: true },
          }),
        ]);

        let cTotalBeds = 0;
        let cOccupiedBeds = 0;
        bedsAgg.forEach((b) => {
          cTotalBeds += b.count;
          if (b._id === 'occupied') cOccupiedBeds = b.count;
        });

        const cOccupancyRate = cTotalBeds > 0
          ? Math.round((cOccupiedBeds / cTotalBeds) * 10000) / 100
          : 0;

        return {
          city: c._id || 'Unknown',
          propertyCount: c.propertyCount,
          totalBeds: cTotalBeds,
          occupiedBeds: cOccupiedBeds,
          occupancyRatePercentage: cOccupancyRate,
          activeTenants: activeTenantCount,
        };
      })
    );

    // 6. User Growth - Last 6 months authoritative monthly registrations
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const userGrowthAgg = await UserModel.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const userGrowthMap = new Map<string, number>();
    userGrowthAgg.forEach((item) => {
      userGrowthMap.set(item._id, item.count);
    });

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const userGrowth: { month: string; label: string; count: number }[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const year = d.getFullYear();
      const monthNum = String(d.getMonth() + 1).padStart(2, '0');
      const key = `${year}-${monthNum}`;
      const label = `${monthNames[d.getMonth()]} ${String(year).slice(2)}`;
      userGrowth.push({
        month: key,
        label,
        count: userGrowthMap.get(key) || 0,
      });
    }

    return {
      scope: 'platform_all',
      reportingPeriod: {
        startDate: startDate ? startDate.toISOString() : undefined,
        endDate: endDate ? endDate.toISOString() : undefined,
        period,
      },
      userGrowth,
      properties: {
        total: totalProps,
        verified: verifiedProps,
        pendingVerification: pendingProps,
        rejected: rejectedProps,
        unverified: unverifiedProps,
      },
      inventory: {
        totalBeds,
        occupiedBeds,
        availableBeds,
        maintenanceBeds,
        occupancyRatePercentage: occupancyRate,
      },
      bookings: {
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        checkedInBookings,
        enquiriesTotal: enquiryCount,
        visitsScheduled,
        visitsCompleted,
        conversionRatePercentage: conversionRate,
      },
      monetization: {
        totalCommissionCount,
        totalCommissionAmountMinor,
        paidCommissionAmountMinor,
        pendingCommissionAmountMinor,
        payableCommissionAmountMinor,
        reversedCommissionAmountMinor,
        activeSubscriptionsCount,
        trialSubscriptionsCount,
        subscriptionPlansBreakdown: planBreakdown,
      },
      cityPerformance,
    };
  }

  /**
   * 2. Platform Manager City-Scoped Analytics
   */
  public static async getPlatformManagerAnalytics(
    userContext: UserAuthorizationContext,
    query: AnalyticsQueryFilters
  ): Promise<PlatformManagerAnalytics> {
    const scopeType = userContext.activeRoleAssignment?.scopeType || 'assigned_city';
    const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];

    const propertyFilter: any = { isDeleted: { $ne: true } };

    if (scopeType === 'assigned_property') {
      const assignedPropIds = scopeIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      propertyFilter._id = { $in: assignedPropIds };
    } else {
      const cityRegex = buildCitiesRegex(scopeIds);
      if (cityRegex) {
        propertyFilter.city = cityRegex;
      } else {
        propertyFilter.city = { $in: scopeIds };
      }

      if (query.city && scopeIds.includes(query.city)) {
        propertyFilter.city = new RegExp(`^${query.city}$`, 'i');
      }
    }

    const { startDate, endDate, period } = this.resolvePeriodDates(query);

    // Properties in assigned scope
    const properties = await PropertyModel.find(propertyFilter).select('_id verificationStatus city');
    const propertyIds = properties.map((p) => p._id);

    let total = properties.length;
    let verified = 0;
    let pendingVerification = 0;
    let rejected = 0;
    let unverified = 0;

    properties.forEach((p) => {
      if (p.verificationStatus === 'verified') verified++;
      else if (p.verificationStatus === 'submitted' || p.verificationStatus === 'under_review' || p.verificationStatus === 'changes_requested') pendingVerification++;
      else if (p.verificationStatus === 'rejected') rejected++;
      else if (p.verificationStatus === 'unverified') unverified++;
    });

    // Bed Inventory
    const bedAgg = await BedModel.aggregate([
      { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    let totalBeds = 0;
    let occupiedBeds = 0;
    let availableBeds = 0;
    let maintenanceBeds = 0;

    bedAgg.forEach((item) => {
      totalBeds += item.count;
      if (item._id === 'occupied') occupiedBeds = item.count;
      else if (item._id === 'available') availableBeds = item.count;
      else if (item._id === 'maintenance' || item._id === 'blocked') maintenanceBeds += item.count;
    });

    const activeRentableBeds = occupiedBeds + availableBeds;
    const occupancyRate = activeRentableBeds > 0
      ? Math.round((occupiedBeds / activeRentableBeds) * 10000) / 100
      : 0;

    // Enquiries & Bookings in city
    const dateMatch: any = {};
    if (startDate || endDate) {
      dateMatch.createdAt = {};
      if (startDate) dateMatch.createdAt.$gte = startDate;
      if (endDate) dateMatch.createdAt.$lte = endDate;
    }

    const [enquiriesCount, visitAgg, bookingAgg, complaintAgg, maintenanceCount] = await Promise.all([
      EnquiryModel.countDocuments({
        propertyId: { $in: propertyIds },
        ...dateMatch,
        isDeleted: { $ne: true },
      }),
      VisitModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, ...dateMatch, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      BookingModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, ...dateMatch, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      ComplaintModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MaintenanceTaskModel.countDocuments({
        propertyId: { $in: propertyIds },
        status: { $in: ['open', 'assigned', 'in_progress'] },
        isDeleted: { $ne: true },
      } as any),
    ]);

    let visitsScheduled = 0;
    let visitsCompleted = 0;
    visitAgg.forEach((v) => {
      if (v._id === 'scheduled' || v._id === 'completed') visitsScheduled += v.count;
      if (v._id === 'completed') visitsCompleted = v.count;
    });

    let bookingsCount = 0;
    let confirmedBookingsCount = 0;
    bookingAgg.forEach((b) => {
      bookingsCount += b.count;
      if (b._id === 'confirmed' || b._id === 'checked_in') confirmedBookingsCount += b.count;
    });

    let openComplaints = 0;
    let escalatedComplaints = 0;
    complaintAgg.forEach((c) => {
      if (c._id === 'open' || c._id === 'in_progress') openComplaints += c.count;
      if (c._id === 'escalated') escalatedComplaints += c.count;
    });

    // Breakdown by individual assigned cities or properties
    const effectiveCities =
      scopeType === 'assigned_property'
        ? Array.from(new Set(properties.map((p) => p.city).filter(Boolean)))
        : scopeIds;

    const cityBreakdown = await Promise.all(
      effectiveCities.map(async (city) => {
        const cityPropIds = properties
          .filter((p) => (p.city || '').toLowerCase() === city.toLowerCase())
          .map((p) => p._id);

        let cityTotalBeds = 0;
        let cityOccupiedBeds = 0;

        if (cityPropIds.length > 0) {
          const cBeds = await BedModel.aggregate([
            { $match: { propertyId: { $in: cityPropIds }, isDeleted: { $ne: true } } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
          ]);
          cBeds.forEach((b) => {
            cityTotalBeds += b.count;
            if (b._id === 'occupied') cityOccupiedBeds = b.count;
          });
        }

        const cityRate = cityTotalBeds > 0
          ? Math.round((cityOccupiedBeds / cityTotalBeds) * 10000) / 100
          : 0;

        return {
          city,
          propertyCount: cityPropIds.length,
          totalBeds: cityTotalBeds,
          occupiedBeds: cityOccupiedBeds,
          occupancyRatePercentage: cityRate,
        };
      })
    );

    return {
      scope: scopeType as 'assigned_city' | 'assigned_property',
      assignedCities: effectiveCities,
      reportingPeriod: {
        startDate: startDate ? startDate.toISOString() : undefined,
        endDate: endDate ? endDate.toISOString() : undefined,
        period,
      },
      properties: {
        total,
        verified,
        pendingVerification,
        rejected,
        unverified,
        pipeline: {
          onboardingPendingReview: pendingVerification,
          propertyPendingReview: pendingVerification,
        },
      },
      inventory: {
        totalBeds,
        occupiedBeds,
        availableBeds,
        maintenanceBeds,
        occupancyRatePercentage: occupancyRate,
      },
      demand: {
        enquiriesCount,
        visitsScheduled,
        visitsCompleted,
        bookingsCount,
        confirmedBookingsCount,
      },
      operations: {
        openComplaints,
        escalatedComplaints,
        pendingMaintenance: maintenanceCount,
      },
      cityBreakdown,
    };
  }

  /**
   * 3. Hostel Owner Analytics (Owned Property Scope)
   */
  public static async getOwnerAnalytics(
    userContext: UserAuthorizationContext,
    query: AnalyticsQueryFilters
  ): Promise<OwnerAnalytics> {
    const ownerId = new Types.ObjectId(userContext.internalUserId);
    const propFilter: any = { ownerId, isDeleted: { $ne: true } };

    if (query.propertyId && Types.ObjectId.isValid(query.propertyId)) {
      propFilter._id = new Types.ObjectId(query.propertyId);
    }

    const properties = await PropertyModel.find(propFilter).select('_id');
    const propertyIds = properties.map((p) => p._id);

    // If a specific propertyId was requested but does not belong to this owner, return empty analytics early to prevent cross-property leakage
    if (query.propertyId && propertyIds.length === 0) {
      const { startDate, endDate, period } = this.resolvePeriodDates(query);
      return {
        scope: 'owned_property',
        propertyCount: 0,
        reportingPeriod: {
          startDate: startDate ? startDate.toISOString() : undefined,
          endDate: endDate ? endDate.toISOString() : undefined,
          period,
        },
        occupancy: {
          totalBeds: 0,
          occupiedBeds: 0,
          availableBeds: 0,
          maintenanceBeds: 0,
          occupancyRatePercentage: 0,
          activeTenants: 0,
          upcomingCheckIns: 0,
          upcomingCheckOuts: 0,
        },
        financials: {
          currency: 'INR',
          totalInvoicedMinor: 0,
          totalCollectedMinor: 0,
          totalOverdueMinor: 0,
          collectionRatePercentage: 0,
          unverifiedPaymentsMinor: 0,
          totalDepositsHeldMinor: 0,
          totalDepositsDeductedMinor: 0,
          totalDepositsRefundedMinor: 0,
          settledDepositsCount: 0,
          totalExpensesMinor: 0,
          unverifiedExpensesMinor: 0,
          netOperatingIncomeMinor: 0,
          isNoiReliable: true,
          noiNotice: 'Calculated strictly from verified rent collections minus verified operating expenses. Unverified items are excluded.',
        },
        operations: {
          openComplaints: 0,
          resolvedComplaints: 0,
          pendingMaintenance: 0,
          completedMaintenance: 0,
          housekeepingTaskCompletionRate: 100,
          laundryRequestsPending: 0,
        },
      };
    }

    const { startDate, endDate, period } = this.resolvePeriodDates(query);
    const dateMatch: any = {};
    if (startDate || endDate) {
      dateMatch.createdAt = {};
      if (startDate) dateMatch.createdAt.$gte = startDate;
      if (endDate) dateMatch.createdAt.$lte = endDate;
    }

    // Occupancy & Bed Inventory
    const [bedAgg, activeTenants, upcomingCheckIns, upcomingCheckOuts] = await Promise.all([
      BedModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      TenantModel.countDocuments({
        propertyId: { $in: propertyIds },
        status: 'active',
        isDeleted: { $ne: true },
      }),
      AllocationModel.countDocuments({
        propertyId: { $in: propertyIds },
        startDate: { $gte: new Date(), $lte: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
        isDeleted: { $ne: true },
      }),
      AllocationModel.countDocuments({
        propertyId: { $in: propertyIds },
        endDate: { $gte: new Date(), $lte: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
        isDeleted: { $ne: true },
      }),
    ]);

    let totalBeds = 0;
    let occupiedBeds = 0;
    let availableBeds = 0;
    let maintenanceBeds = 0;

    bedAgg.forEach((b) => {
      totalBeds += b.count;
      if (b._id === 'occupied') occupiedBeds = b.count;
      else if (b._id === 'available') availableBeds = b.count;
      else if (b._id === 'maintenance' || b._id === 'blocked') maintenanceBeds += b.count;
    });

    const activeRentableBeds = occupiedBeds + availableBeds;
    const occupancyRate = activeRentableBeds > 0
      ? Math.round((occupiedBeds / activeRentableBeds) * 10000) / 100
      : 0;

    // Financial calculations: Invoices & Verified Payments
    const invoiceFilter: any = {
      propertyId: { $in: propertyIds },
      status: { $nin: ['draft', 'void'] },
      isDeleted: { $ne: true },
    };
    if (startDate || endDate) {
      invoiceFilter.createdAt = {};
      if (startDate) invoiceFilter.createdAt.$gte = startDate;
      if (endDate) invoiceFilter.createdAt.$lte = endDate;
    }

    const [invoicesAgg, paymentsAgg, depositsAgg, expensesAgg] = await Promise.all([
      InvoiceModel.aggregate([
        { $match: invoiceFilter },
        {
          $group: {
            _id: null,
            totalInvoicedMinor: { $sum: '$totalMinor' },
            totalBalanceMinor: { $sum: '$balanceMinor' },
          },
        },
      ]),
      ManualPaymentModel.aggregate([
        {
          $match: {
            propertyId: { $in: propertyIds },
            ...(startDate || endDate ? { paymentDate: dateMatch.createdAt } : {}),
          },
        },
        {
          $group: {
            _id: '$status',
            amountMinor: { $sum: '$amountMinor' },
          },
        },
      ]),
      DepositModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$status',
            totalHeld: { $sum: '$amountMinor' },
            totalDeductions: { $sum: '$totalDeductionsMinor' },
            totalRefunded: { $sum: '$refundedAmountMinor' },
            count: { $sum: 1 },
          },
        },
      ]),
      ExpenseModel.aggregate([
        {
          $match: {
            propertyId: { $in: propertyIds },
            isDeleted: { $ne: true },
            ...(startDate || endDate ? { expenseDate: dateMatch.createdAt } : {}),
          },
        },
        {
          $group: {
            _id: '$status',
            amountMinor: { $sum: '$amountMinor' },
          },
        },
      ]),
    ]);

    const totalInvoicedMinor = invoicesAgg[0]?.totalInvoicedMinor || 0;
    const totalBalanceMinor = invoicesAgg[0]?.totalBalanceMinor || 0;

    let totalCollectedMinor = 0; // Only status == verified
    let unverifiedPaymentsMinor = 0; // status == submitted | pending
    paymentsAgg.forEach((p) => {
      if (p._id === 'verified') totalCollectedMinor += p.amountMinor;
      if (p._id === 'submitted' || p._id === 'pending') unverifiedPaymentsMinor += p.amountMinor;
    });

    const collectionRate = totalInvoicedMinor > 0
      ? Math.round((totalCollectedMinor / totalInvoicedMinor) * 10000) / 100
      : 0;

    // Deposits
    let totalDepositsHeldMinor = 0;
    let totalDepositsDeductedMinor = 0;
    let totalDepositsRefundedMinor = 0;
    let settledDepositsCount = 0;

    depositsAgg.forEach((d) => {
      if (d._id === 'held') {
        totalDepositsHeldMinor += d.totalHeld - d.totalDeductions - d.totalRefunded;
      }
      totalDepositsDeductedMinor += d.totalDeductions;
      totalDepositsRefundedMinor += d.totalRefunded;
      if (d._id === 'settled' || d._id === 'refunded') settledDepositsCount += d.count;
    });

    // Expenses
    let totalExpensesMinor = 0; // Only verified
    let unverifiedExpensesMinor = 0; // draft | pending_verification
    expensesAgg.forEach((e) => {
      if (e._id === 'verified') totalExpensesMinor += e.amountMinor;
      if (e._id === 'pending_verification' || e._id === 'draft') unverifiedExpensesMinor += e.amountMinor;
    });

    const netOperatingIncomeMinor = totalCollectedMinor - totalExpensesMinor;

    // Operations (Complaints, Maintenance, Housekeeping, Laundry)
    const [complaintAgg, maintenanceAgg, housekeepingAgg, laundryCount] = await Promise.all([
      ComplaintModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MaintenanceTaskModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      HousekeepingTaskModel.aggregate([
        { $match: { propertyId: { $in: propertyIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LaundryRequestModel.countDocuments({
        propertyId: { $in: propertyIds },
        status: { $in: ['received', 'processing', 'ready'] },
        isDeleted: { $ne: true },
      }),
    ]);

    let openComplaints = 0;
    let resolvedComplaints = 0;
    complaintAgg.forEach((c) => {
      if (c._id === 'open' || c._id === 'in_progress') openComplaints += c.count;
      if (c._id === 'resolved' || c._id === 'closed') resolvedComplaints += c.count;
    });

    let pendingMaintenance = 0;
    let completedMaintenance = 0;
    maintenanceAgg.forEach((m) => {
      if (m._id === 'open' || m._id === 'assigned' || m._id === 'in_progress') pendingMaintenance += m.count;
      if (m._id === 'completed') completedMaintenance += m.count;
    });

    let totalHousekeeping = 0;
    let completedHousekeeping = 0;
    housekeepingAgg.forEach((h) => {
      totalHousekeeping += h.count;
      if (h._id === 'completed') completedHousekeeping += h.count;
    });

    const housekeepingRate = totalHousekeeping > 0
      ? Math.round((completedHousekeeping / totalHousekeeping) * 10000) / 100
      : 100;

    return {
      scope: 'owned_property',
      propertyCount: propertyIds.length,
      reportingPeriod: {
        startDate: startDate ? startDate.toISOString() : undefined,
        endDate: endDate ? endDate.toISOString() : undefined,
        period,
      },
      occupancy: {
        totalBeds,
        occupiedBeds,
        availableBeds,
        maintenanceBeds,
        occupancyRatePercentage: occupancyRate,
        activeTenants,
        upcomingCheckIns,
        upcomingCheckOuts,
      },
      financials: {
        currency: 'INR',
        totalInvoicedMinor,
        totalCollectedMinor,
        totalOverdueMinor: totalBalanceMinor,
        collectionRatePercentage: collectionRate,
        unverifiedPaymentsMinor,
        totalDepositsHeldMinor,
        totalDepositsDeductedMinor,
        totalDepositsRefundedMinor,
        settledDepositsCount,
        totalExpensesMinor,
        unverifiedExpensesMinor,
        netOperatingIncomeMinor,
        isNoiReliable: true,
        noiNotice: 'Calculated strictly from verified rent collections minus verified operating expenses. Unverified items are excluded.',
      },
      operations: {
        openComplaints,
        resolvedComplaints,
        pendingMaintenance,
        completedMaintenance,
        housekeepingTaskCompletionRate: housekeepingRate,
        laundryRequestsPending: laundryCount,
      },
    };
  }

  /**
   * 4. Property Manager / Warden Analytics (Assigned Property Scope)
   */
  public static async getWardenAnalytics(
    userContext: UserAuthorizationContext,
    query: AnalyticsQueryFilters
  ): Promise<WardenAnalytics> {
    const assignedPropIds = (userContext.activeRoleAssignment.scopeIds || []).map(
      (id) => new Types.ObjectId(id)
    );

    let targetPropIds = assignedPropIds;
    if (query.propertyId && Types.ObjectId.isValid(query.propertyId)) {
      const qProp = new Types.ObjectId(query.propertyId);
      if (assignedPropIds.some((id) => id.equals(qProp))) {
        targetPropIds = [qProp];
      } else {
        // Query targets a foreign property ID outside warden's assigned scope
        targetPropIds = [];
      }
    }

    const { startDate, endDate, period } = this.resolvePeriodDates(query);
    const dateMatch: any = {};
    if (startDate || endDate) {
      dateMatch.createdAt = {};
      if (startDate) dateMatch.createdAt.$gte = startDate;
      if (endDate) dateMatch.createdAt.$lte = endDate;
    }

    // Bed Inventory & Occupancy
    const [bedAgg, currentResidents, arrivalsInPeriod, departuresInPeriod] = await Promise.all([
      BedModel.aggregate([
        { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      TenantModel.countDocuments({
        propertyId: { $in: targetPropIds },
        status: 'active',
        isDeleted: { $ne: true },
      }),
      Promise.all([
        AllocationModel.countDocuments({
          propertyId: { $in: targetPropIds },
          status: 'active',
          ...(startDate || endDate ? { startDate: dateMatch.createdAt } : {}),
          isDeleted: { $ne: true },
        }),
        BookingModel.countDocuments({
          propertyId: { $in: targetPropIds },
          status: 'confirmed',
          ...(startDate || endDate ? { requestedStart: dateMatch.createdAt } : {}),
          isDeleted: { $ne: true },
        }),
      ]).then(([allocArrivals, bookingArrivals]) => Math.max(allocArrivals, bookingArrivals)),
      AllocationModel.countDocuments({
        propertyId: { $in: targetPropIds },
        status: 'active',
        ...(startDate || endDate ? { endDate: dateMatch.createdAt } : {}),
        isDeleted: { $ne: true },
      }),
    ]);

    let totalBeds = 0;
    let occupiedBeds = 0;
    let availableBeds = 0;
    let maintenanceBeds = 0;

    bedAgg.forEach((b) => {
      totalBeds += b.count;
      if (b._id === 'occupied') occupiedBeds = b.count;
      else if (b._id === 'available') availableBeds = b.count;
      else if (b._id === 'maintenance' || b._id === 'blocked') maintenanceBeds += b.count;
    });

    const activeRentableBeds = occupiedBeds + availableBeds;
    const occupancyRate = activeRentableBeds > 0
      ? Math.round((occupiedBeds / activeRentableBeds) * 10000) / 100
      : 0;

    // Attendance
    const attendanceAgg = await AttendanceModel.aggregate([
      { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    let recordsCount = 0;
    let presentCount = 0;
    let absentCount = 0;
    let leaveCount = 0;
    let lateCount = 0;

    attendanceAgg.forEach((a) => {
      recordsCount += a.count;
      if (a._id === 'present') presentCount = a.count;
      else if (a._id === 'absent') absentCount = a.count;
      else if (a._id === 'leave' || a._id === 'on_leave') leaveCount += a.count;
      else if (a._id === 'late') lateCount = a.count;
    });

    // Visitors
    const visitorAgg = await VisitorModel.aggregate([
      { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    let totalVisitors = 0;
    let expectedVisitors = 0;
    let checkedInVisitors = 0;
    let checkedOutVisitors = 0;

    visitorAgg.forEach((v) => {
      totalVisitors += v.count;
      if (v._id === 'expected') expectedVisitors = v.count;
      else if (v._id === 'checked_in') checkedInVisitors = v.count;
      else if (v._id === 'checked_out') checkedOutVisitors = v.count;
    });

    // Operations
    const [complaintAgg, maintenanceAgg, housekeepingAgg, laundryCount] = await Promise.all([
      ComplaintModel.aggregate([
        { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MaintenanceTaskModel.aggregate([
        { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      HousekeepingTaskModel.aggregate([
        { $match: { propertyId: { $in: targetPropIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LaundryRequestModel.countDocuments({
        propertyId: { $in: targetPropIds },
        status: { $in: ['received', 'processing', 'ready'] },
        isDeleted: { $ne: true },
      }),
    ]);

    let openComplaints = 0;
    let inProgressComplaints = 0;
    let resolvedComplaints = 0;
    complaintAgg.forEach((c) => {
      if (c._id === 'open') openComplaints += c.count;
      else if (c._id === 'in_progress') inProgressComplaints += c.count;
      else if (c._id === 'resolved' || c._id === 'closed') resolvedComplaints += c.count;
    });

    let pendingMaintenance = 0;
    let completedMaintenance = 0;
    maintenanceAgg.forEach((m) => {
      if (m._id === 'open' || m._id === 'assigned' || m._id === 'in_progress') pendingMaintenance += m.count;
      if (m._id === 'completed') completedMaintenance += m.count;
    });

    let housekeepingTasksTotal = 0;
    let housekeepingCompleted = 0;
    housekeepingAgg.forEach((h) => {
      housekeepingTasksTotal += h.count;
      if (h._id === 'completed') housekeepingCompleted += h.count;
    });

    return {
      scope: 'assigned_property',
      assignedPropertyCount: targetPropIds.length,
      reportingPeriod: {
        startDate: startDate ? startDate.toISOString() : undefined,
        endDate: endDate ? endDate.toISOString() : undefined,
        period,
      },
      occupancy: {
        totalBeds,
        occupiedBeds,
        availableBeds,
        maintenanceBeds,
        occupancyRatePercentage: occupancyRate,
        currentResidents,
        arrivalsInPeriod,
        departuresInPeriod,
      },
      attendance: {
        recordsCount,
        presentCount,
        absentCount,
        leaveCount,
        lateCount,
      },
      visitors: {
        totalVisitors,
        expectedVisitors,
        checkedInVisitors,
        checkedOutVisitors,
      },
      operations: {
        openComplaints,
        inProgressComplaints,
        resolvedComplaints,
        pendingMaintenance,
        completedMaintenance,
        housekeepingTasksTotal,
        housekeepingCompleted,
        laundryActiveRequests: laundryCount,
      },
    };
  }

  /**
   * 5. Student / Tenant Analytics (Own-Record Scope Only)
   */
  public static async getStudentAnalytics(
    userContext: UserAuthorizationContext
  ): Promise<StudentAnalytics> {
    const studentUserId = new Types.ObjectId(userContext.internalUserId);

    // Find student's tenant record
    const tenant = await TenantModel.findOne({
      userId: studentUserId,
      isDeleted: { $ne: true },
    });

    if (!tenant) {
      return {
        scope: 'own_record',
        stay: { hasActiveStay: false },
        financialSummary: {
          currency: 'INR',
          totalBilledMinor: 0,
          totalPaidMinor: 0,
          totalOutstandingMinor: 0,
          unverifiedPaymentsCount: 0,
          depositHeldMinor: 0,
          depositDeductedMinor: 0,
          depositRefundedMinor: 0,
        },
        activity: {
          openComplaintsCount: 0,
          resolvedComplaintsCount: 0,
          attendancePresentDays: 0,
          attendanceAbsentDays: 0,
          activeLaundryRequests: 0,
          visitorsLogged: 0,
        },
      };
    }

    const tenantId = tenant._id;

    // Load active allocation, property info, invoices, payments, deposit, and activity
    const [
      activeAllocation,
      property,
      invoices,
      payments,
      deposit,
      complaints,
      attendance,
      activeLaundryCount,
      visitorsCount,
    ] = await Promise.all([
      AllocationModel.findOne({ tenantId, status: 'active', isDeleted: { $ne: true } }).populate({
        path: 'bedId',
        select: 'bedCode roomId',
        populate: { path: 'roomId', select: 'roomNumber' },
      }),
      tenant.propertyId ? PropertyModel.findById(tenant.propertyId).select('name') : null,
      InvoiceModel.find({ tenantId, status: { $ne: 'void' }, isDeleted: { $ne: true } }),
      ManualPaymentModel.find({ tenantId }),
      DepositModel.findOne({ tenantId, isDeleted: { $ne: true } }),
      ComplaintModel.find({ tenantId, isDeleted: { $ne: true } }),
      AttendanceModel.find({ tenantId, isDeleted: { $ne: true } }),
      LaundryRequestModel.countDocuments({
        tenantId,
        status: { $in: ['received', 'processing', 'ready'] },
        isDeleted: { $ne: true },
      }),
      VisitorModel.countDocuments({ tenantId, isDeleted: { $ne: true } }),
    ]);

    let totalBilledMinor = 0;
    let totalOutstandingMinor = 0;
    invoices.forEach((inv) => {
      totalBilledMinor += inv.totalMinor;
      totalOutstandingMinor += inv.balanceMinor;
    });

    let totalPaidMinor = 0;
    let unverifiedPaymentsCount = 0;
    payments.forEach((p) => {
      if (p.status === 'verified') totalPaidMinor += p.amountMinor;
      if (p.status === 'pending' || p.status === 'submitted') unverifiedPaymentsCount++;
    });

    let depositHeldMinor = 0;
    let depositDeductedMinor = 0;
    let depositRefundedMinor = 0;
    if (deposit) {
      depositHeldMinor = deposit.amountMinor;
      depositDeductedMinor = deposit.totalDeductionsMinor;
      depositRefundedMinor = deposit.refundedAmountMinor;
    }

    let openComplaintsCount = 0;
    let resolvedComplaintsCount = 0;
    complaints.forEach((c) => {
      if (c.status === 'open' || c.status === 'in_progress') openComplaintsCount++;
      if (c.status === 'resolved' || c.status === 'closed') resolvedComplaintsCount++;
    });

    let attendancePresentDays = 0;
    let attendanceAbsentDays = 0;
    attendance.forEach((a) => {
      if (a.status === 'present') attendancePresentDays++;
      if (a.status === 'absent') attendanceAbsentDays++;
    });

    const bedDoc: any = activeAllocation?.bedId;

    return {
      scope: 'own_record',
      stay: {
        hasActiveStay: !!activeAllocation,
        propertyId: tenant.propertyId?.toString(),
        propertyName: property?.name || 'Assigned Residence',
        bedId: bedDoc?._id ? bedDoc._id.toString() : undefined,
        bedNumber: bedDoc?.bedCode || bedDoc?.bedNumber || undefined,
        roomNumber: bedDoc?.roomId?.roomNumber || bedDoc?.roomNumber || undefined,
        checkInDate: activeAllocation?.startDate ? activeAllocation.startDate.toISOString() : undefined,
        expectedCheckOutDate: activeAllocation?.endDate ? activeAllocation.endDate.toISOString() : undefined,
      },
      financialSummary: {
        currency: 'INR',
        totalBilledMinor,
        totalPaidMinor,
        totalOutstandingMinor,
        unverifiedPaymentsCount,
        depositHeldMinor,
        depositDeductedMinor,
        depositRefundedMinor,
        depositStatus: deposit?.status,
      },
      activity: {
        openComplaintsCount,
        resolvedComplaintsCount,
        attendancePresentDays,
        attendanceAbsentDays,
        activeLaundryRequests: activeLaundryCount,
        visitorsLogged: visitorsCount,
      },
    };
  }
}
