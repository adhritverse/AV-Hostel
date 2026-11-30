import { Types } from 'mongoose';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { ComplaintModel } from '../../../database/models/operations/Complaint';
import { MaintenanceTaskModel } from '../../../database/models/operations/MaintenanceTask';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import { OperationsDashboardData } from '../types/dashboard.types';
import { buildCitiesRegex } from '../../../shared/city-scope.utils';

export class OperationsDashboardService {
  /**
   * Aggregate operational metrics for assigned/owned property scope (SRS lines 705-707, 854).
   */
  public static async getDashboardData(
    userContext: UserAuthorizationContext,
    targetPropertyId?: string
  ): Promise<OperationsDashboardData> {
    // 1. Resolve permitted property IDs based on role
    let propertyFilter: Record<string, any> = { isDeleted: { $ne: true } };

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      propertyFilter.ownerId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        const assignedPropIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        propertyFilter._id = { $in: assignedPropIds };
      } else {
        if (scopeIds.length === 0) {
          return {
            scopeSummary: { propertyCount: 0, propertyIds: [] },
            metrics: {
              totalBeds: 0,
              occupiedBeds: 0,
              vacantBeds: 0,
              occupancyRatePercentage: 0,
              activeTenants: 0,
              openComplaints: 0,
              pendingMaintenanceTasks: 0,
              todayArrivals: 0,
              todayDepartures: 0,
            },
            recentComplaints: [],
            recentMaintenanceTasks: [],
          };
        }
        const cityRegex = buildCitiesRegex(scopeIds);
        if (cityRegex) {
          propertyFilter.city = cityRegex;
        } else {
          propertyFilter.city = { $in: scopeIds };
        }
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = (userContext.activeRoleAssignment.scopeIds || []).map(
        (id) => new Types.ObjectId(id)
      );
      propertyFilter._id = { $in: assignedPropIds };
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global authority
    } else {
      return {
        scopeSummary: { propertyCount: 0, propertyIds: [] },
        metrics: {
          totalBeds: 0,
          occupiedBeds: 0,
          vacantBeds: 0,
          occupancyRatePercentage: 0,
          activeTenants: 0,
          openComplaints: 0,
          pendingMaintenanceTasks: 0,
          todayArrivals: 0,
          todayDepartures: 0,
        },
        recentComplaints: [],
        recentMaintenanceTasks: [],
      };
    }

    if (targetPropertyId && Types.ObjectId.isValid(targetPropertyId)) {
      propertyFilter._id = new Types.ObjectId(targetPropertyId);
    }

    const scopedProperties = await PropertyModel.find(propertyFilter)
      .select('_id name')
      .lean();

    const propIds = scopedProperties.map((p) => p._id);
    const propertyCount = propIds.length;

    if (propertyCount === 0) {
      return {
        scopeSummary: { propertyCount: 0, propertyIds: [] },
        metrics: {
          totalBeds: 0,
          occupiedBeds: 0,
          vacantBeds: 0,
          occupancyRatePercentage: 0,
          activeTenants: 0,
          openComplaints: 0,
          pendingMaintenanceTasks: 0,
          todayArrivals: 0,
          todayDepartures: 0,
        },
        recentComplaints: [],
        recentMaintenanceTasks: [],
      };
    }

    // 2. Compute date boundaries for today's arrivals and departures
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    // 3. Parallel aggregations
    const [
      totalBeds,
      occupiedBeds,
      activeTenants,
      openComplaints,
      pendingMaintenanceTasks,
      todayArrivals,
      todayDepartures,
      recentComplaintsDocs,
      recentTasksDocs,
    ] = await Promise.all([
      BedModel.countDocuments({ propertyId: { $in: propIds }, isDeleted: { $ne: true } }),
      BedModel.countDocuments({
        propertyId: { $in: propIds },
        status: 'occupied',
        isDeleted: { $ne: true },
      }),
      TenantModel.countDocuments({
        propertyId: { $in: propIds },
        status: 'active',
        isDeleted: { $ne: true },
      }),
      ComplaintModel.countDocuments({
        propertyId: { $in: propIds },
        status: { $in: ['open', 'assigned', 'in_progress'] },
        isDeleted: { $ne: true },
      }),
      MaintenanceTaskModel.countDocuments({
        propertyId: { $in: propIds },
        status: { $in: ['open', 'assigned', 'in_progress'] },
        isDeleted: { $ne: true },
      }),
      // Scheduled arrivals for today: bookings confirmed for today or allocations starting today
      Promise.all([
        BookingModel.countDocuments({
          propertyId: { $in: propIds },
          status: 'confirmed',
          requestedStart: { $gte: startOfToday, $lte: endOfToday },
          isDeleted: { $ne: true },
        }),
        AllocationModel.countDocuments({
          propertyId: { $in: propIds },
          status: 'active',
          startDate: { $gte: startOfToday, $lte: endOfToday },
          isDeleted: { $ne: true },
        }),
      ]).then(([bookingArrivals, allocArrivals]) => Math.max(bookingArrivals, allocArrivals)),
      AllocationModel.countDocuments({
        propertyId: { $in: propIds },
        status: 'active',
        endDate: { $gte: startOfToday, $lte: endOfToday },
        isDeleted: { $ne: true },
      }),
      ComplaintModel.find({ propertyId: { $in: propIds }, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('propertyId', 'name')
        .lean(),
      MaintenanceTaskModel.find({ propertyId: { $in: propIds }, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('propertyId', 'name')
        .lean(),
    ]);

    const vacantBeds = Math.max(0, totalBeds - occupiedBeds);
    const occupancyRatePercentage =
      totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    const recentComplaints = recentComplaintsDocs.map((c: any) => ({
      id: c._id.toString(),
      complaintNumber: c.complaintNumber,
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      propertyId: c.propertyId?._id ? c.propertyId._id.toString() : c.propertyId.toString(),
      propertyName: c.propertyId?.name,
      createdAt: c.createdAt,
    }));

    const recentMaintenanceTasks = recentTasksDocs.map((t: any) => ({
      id: t._id.toString(),
      title: t.title,
      priority: t.priority,
      status: t.status,
      propertyId: t.propertyId?._id ? t.propertyId._id.toString() : t.propertyId.toString(),
      propertyName: t.propertyId?.name,
      costMinor: t.costMinor,
      createdAt: t.createdAt,
    }));

    return {
      scopeSummary: {
        propertyCount,
        propertyIds: propIds.map((id) => id.toString()),
      },
      metrics: {
        totalBeds,
        occupiedBeds,
        vacantBeds,
        occupancyRatePercentage,
        activeTenants,
        openComplaints,
        pendingMaintenanceTasks,
        todayArrivals,
        todayDepartures,
      },
      recentComplaints,
      recentMaintenanceTasks,
    };
  }
}
