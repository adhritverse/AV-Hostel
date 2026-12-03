import { UserModel } from '../../../database/models/users/User';
import {
  RoleModel,
  UserRoleAssignmentModel,
  DelegationInvitationModel,
  IRole,
} from '../../../database/models/access-control';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { OwnerProfileModel } from '../../../database/models/owners/OwnerProfile';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { ROLE_KEYS } from '../../../authorization/types';
import { DashboardActivityItem, SuperAdminDashboardData } from '../types';

export class AdminDashboardService {
  /**
   * Retrieves authoritative platform KPIs and pending queue statistics for the Super Admin dashboard (SRS §4.2, §6.2, §7.3).
   *
   * Utilizes database-level aggregation to prevent loading entire collections into memory.
   * Reports live, authoritative metrics across users, owners, platform managers, properties, beds, and bookings.
   */
  public static async getDashboardData(): Promise<SuperAdminDashboardData> {
    // 1. Concurrently execute database aggregations for users, roles, properties, beds, bookings, and onboarding
    const [
      userStatusAggregation,
      roleDocs,
      propertyAggregation,
      bedAggregation,
      bookingAggregation,
      ownerKycAggregation,
      pendingInvitationsCount,
      recentAdminLogs,
      securityLogs,
    ] = await Promise.all([
      UserModel.aggregate<{ _id: string; count: number }>([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      RoleModel.find({
        key: {
          $in: [
            ROLE_KEYS.SUPER_ADMIN,
            ROLE_KEYS.PLATFORM_MANAGER,
            ROLE_KEYS.HOSTEL_OWNER,
            ROLE_KEYS.PROPERTY_MANAGER_WARDEN,
            ROLE_KEYS.STUDENT_TENANT,
          ],
        },
      }).select('_id key'),
      PropertyModel.aggregate<{ _id: string; count: number }>([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$verificationStatus',
            count: { $sum: 1 },
          },
        },
      ]),
      BedModel.aggregate<{ _id: string; count: number }>([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      BookingModel.aggregate<{ _id: string; count: number }>([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      OwnerProfileModel.aggregate<{ _id: string; count: number }>([
        {
          $group: {
            _id: '$verificationStatus',
            count: { $sum: 1 },
          },
        },
      ]),
      DelegationInvitationModel.countDocuments({ status: 'pending' }).catch(() => 0),
      AuditLogModel.find()
        .sort({ occurredAt: -1 })
        .limit(10)
        .select('_id actorId activeRole action entityType entityId reason occurredAt')
        .lean()
        .catch(() => []),
      AuditLogModel.find({
        action: {
          $regex: /^(admin\.|platform_manager\.|delegation\.|owner\.kyc\.|property\.verification\.|session\.)/i,
        },
      })
        .sort({ occurredAt: -1 })
        .limit(10)
        .select('_id actorId activeRole action entityType entityId reason occurredAt')
        .lean()
        .catch(() => []),
    ]);

    // 2. Parse User status metrics
    let totalUsers = 0;
    let activeUsers = 0;
    let suspendedUsers = 0;
    let pendingUsers = 0;

    for (const item of userStatusAggregation) {
      totalUsers += item.count;
      if (item._id === 'active') activeUsers = item.count;
      else if (item._id === 'suspended') suspendedUsers = item.count;
      else if (item._id === 'pending') pendingUsers = item.count;
    }

    // 3. Resolve role-based metrics for all platform roles
    const superAdminRole = roleDocs.find((r) => r.key === ROLE_KEYS.SUPER_ADMIN);
    const pmRole = roleDocs.find((r) => r.key === ROLE_KEYS.PLATFORM_MANAGER);
    const ownerRole = roleDocs.find((r) => r.key === ROLE_KEYS.HOSTEL_OWNER);
    const wardenRole = roleDocs.find((r) => r.key === ROLE_KEYS.PROPERTY_MANAGER_WARDEN);
    const studentRole = roleDocs.find((r) => r.key === ROLE_KEYS.STUDENT_TENANT);

    let totalOwners = 0;
    let activeOwners = 0;
    let totalPMs = 0;
    let activePMs = 0;
    let activeWardens = 0;

    let superAdminUsers = 0;
    let platformManagerUsers = 0;
    let hostelOwnerUsers = 0;
    let wardenUsers = 0;
    let studentTenantUsers = 0;

    const allRoleIds = roleDocs.map((r) => r._id).filter(Boolean);

    if (allRoleIds.length > 0) {
      const assignmentAggregation = await UserRoleAssignmentModel.aggregate<{
        _id: { roleId: unknown; isActive: boolean };
        userCount: number;
      }>([
        {
          $match: {
            roleId: { $in: allRoleIds },
          },
        },
        {
          $group: {
            _id: {
              roleId: '$roleId',
              isActive: '$isActive',
            },
            uniqueUsers: { $addToSet: '$userId' },
          },
        },
        {
          $project: {
            _id: 1,
            userCount: { $size: '$uniqueUsers' },
          },
        },
      ]);

      const superAdminRoleIdStr = superAdminRole?._id.toString();
      const pmRoleIdStr = pmRole?._id.toString();
      const ownerRoleIdStr = ownerRole?._id.toString();
      const wardenRoleIdStr = wardenRole?._id.toString();
      const studentRoleIdStr = studentRole?._id.toString();

      for (const item of assignmentAggregation) {
        const itemRoleIdStr = (item._id.roleId as { toString(): string }).toString();
        const isActive = item._id.isActive;

        if (itemRoleIdStr === ownerRoleIdStr) {
          totalOwners += item.userCount;
          if (isActive) {
            activeOwners += item.userCount;
          }
          hostelOwnerUsers += item.userCount;
        } else if (itemRoleIdStr === pmRoleIdStr) {
          totalPMs += item.userCount;
          if (isActive) {
            activePMs += item.userCount;
          }
          platformManagerUsers += item.userCount;
        } else if (itemRoleIdStr === superAdminRoleIdStr) {
          superAdminUsers += item.userCount;
        } else if (itemRoleIdStr === wardenRoleIdStr) {
          wardenUsers += item.userCount;
          if (isActive) {
            activeWardens += item.userCount;
          }
        } else if (itemRoleIdStr === studentRoleIdStr) {
          studentTenantUsers += item.userCount;
        }
      }
    }

    // 4. Parse Property metrics & queues
    let totalProperties = 0;
    let verifiedProperties = 0;
    let pendingVerificationProperties = 0;

    for (const item of propertyAggregation) {
      totalProperties += item.count;
      if (item._id === 'verified') {
        verifiedProperties += item.count;
      } else if (
        item._id === 'submitted' ||
        item._id === 'under_review' ||
        item._id === 'changes_requested'
      ) {
        pendingVerificationProperties += item.count;
      }
    }

    // 5. Parse Bed metrics
    let totalBeds = 0;
    let occupiedBeds = 0;
    let availableBeds = 0;

    for (const item of bedAggregation) {
      totalBeds += item.count;
      if (item._id === 'occupied') {
        occupiedBeds += item.count;
      } else if (item._id === 'available') {
        availableBeds += item.count;
      }
    }

    // 6. Parse Booking metrics & queues
    let totalBookings = 0;
    let pendingBookingRequests = 0;

    for (const item of bookingAggregation) {
      totalBookings += item.count;
      if (item._id === 'requested') {
        pendingBookingRequests += item.count;
      }
    }

    // 7. Parse Owner KYC verification queue
    let pendingOwnerKyc = 0;
    let approvedOwnerKyc = 0;
    for (const item of ownerKycAggregation) {
      if (item._id === 'pending') {
        pendingOwnerKyc += item.count;
      } else if (item._id === 'verified') {
        approvedOwnerKyc += item.count;
      }
    }

    const mapActivity = (logs: any[]): DashboardActivityItem[] =>
      (logs || []).map((log) => ({
        id: log._id?.toString() || '',
        actorId: log.actorId?.toString() || '',
        activeRole: log.activeRole,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        reason: log.reason,
        occurredAt: log.occurredAt,
      }));

    // 8. Assemble authoritative dashboard payload
    return {
      kpis: {
        users: {
          total: totalUsers,
          active: activeUsers,
          suspended: suspendedUsers,
          pending: pendingUsers,
          roleBreakdown: {
            superAdmin: superAdminUsers,
            platformManager: platformManagerUsers,
            hostelOwner: hostelOwnerUsers,
            warden: wardenUsers,
            studentTenant: studentTenantUsers,
          },
          status: 'available',
        },
        owners: {
          total: totalOwners,
          active: activeOwners,
          status: 'available',
        },
        platformManagers: {
          total: totalPMs,
          active: activePMs,
          status: 'available',
        },
        wardens: {
          total: wardenUsers,
          active: activeWardens,
          status: 'available',
        },
        properties: {
          total: totalProperties,
          verified: verifiedProperties,
          status: 'available',
        },
        beds: {
          total: totalBeds,
          occupied: occupiedBeds,
          available: availableBeds,
          status: 'available',
        },
        bookings: {
          total: totalBookings,
          status: 'available',
        },
      },
      pendingQueues: {
        pendingUsers: {
          count: pendingUsers,
          status: 'available',
        },
        propertyVerifications: {
          count: pendingVerificationProperties,
          status: 'available',
        },
        ownerOnboarding: {
          count: pendingOwnerKyc,
          status: 'available',
        },
        bookingRequests: {
          count: pendingBookingRequests,
          status: 'available',
        },
        pendingInvitations: {
          count: pendingInvitationsCount,
          status: 'available',
        },
      },
      approvedOwnerKyc,
      recentAdministrativeActivities: mapActivity(recentAdminLogs),
      securityGovernanceEvents: mapActivity(securityLogs),
      generatedAt: new Date().toISOString(),
    };
  }
}
