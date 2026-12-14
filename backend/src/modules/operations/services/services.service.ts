import { Types } from 'mongoose';
import {
  HousekeepingTaskModel,
  IHousekeepingTask,
  HousekeepingStatus,
} from '../../../database/models/operations/HousekeepingTask';
import {
  PropertyFoodConfigModel,
  IPropertyFoodConfig,
} from '../../../database/models/operations/FoodConfig';
import {
  LaundryRequestModel,
  ILaundryRequest,
  LaundryStatus,
} from '../../../database/models/operations/LaundryRequest';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  CreateHousekeepingTaskDto,
  UpdateHousekeepingTaskDto,
  QueryHousekeepingTasksDto,
  UpdateFoodConfigDto,
  CreateLaundryRequestDto,
  UpdateLaundryStatusDto,
  QueryLaundryRequestsDto,
} from '../validation/services.validation';

export class PropertyServicesError extends Error {
  constructor(message: string, public statusCode = 400) {
    super(message);
    this.name = 'PropertyServicesError';
  }
}

export class ServicesService {
  /**
   * Helper: check property access permissions.
   */
  private static async assertPropertyAccess(
    userContext: UserAuthorizationContext,
    propertyId: string
  ): Promise<any> {
    const prop = await PropertyModel.findById(propertyId).lean();
    if (!prop || prop.isDeleted) {
      throw new PropertyServicesError('Property not found.', 404);
    }

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) return prop;

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (prop.ownerId.toString() !== userContext.internalUserId) {
        throw new PropertyServicesError('Property not found.', 404);
      }
      return prop;
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedIds.includes(propertyId)) {
        throw new PropertyServicesError('Property not found.', 404);
      }
      return prop;
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const activeTenant = await TenantModel.findOne({
        userId: userContext.internalUserId,
        propertyId,
        isDeleted: false,
      }).lean();
      if (!activeTenant) {
        throw new PropertyServicesError('Property not found.', 404);
      }
      return prop;
    }

    throw new PropertyServicesError('Unauthorized property access.', 403);
  }

  // ==========================================
  // HOUSEKEEPING OPERATIONS
  // ==========================================
  public static async createHousekeepingTask(
    userContext: UserAuthorizationContext,
    dto: CreateHousekeepingTaskDto
  ) {
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new PropertyServicesError('Tenants cannot create housekeeping schedules directly.', 403);
    }
    await this.assertPropertyAccess(userContext, dto.propertyId);

    const task = await HousekeepingTaskModel.create({
      propertyId: new Types.ObjectId(dto.propertyId),
      roomId: dto.roomId ? new Types.ObjectId(dto.roomId) : undefined,
      floorId: dto.floorId ? new Types.ObjectId(dto.floorId) : undefined,
      locationType: dto.locationType,
      title: dto.title,
      description: dto.description,
      priority: dto.priority,
      status: dto.assignedStaffId ? 'assigned' : 'pending',
      scheduledDate: new Date(dto.scheduledDate),
      assignedStaffId: dto.assignedStaffId ? new Types.ObjectId(dto.assignedStaffId) : undefined,
      assignedStaffName: dto.assignedStaffName,
      checklist: dto.checklist || [],
      createdBy: new Types.ObjectId(userContext.internalUserId),
    });

    return task;
  }

  public static async listHousekeepingTasks(
    userContext: UserAuthorizationContext,
    query: QueryHousekeepingTasksDto
  ) {
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new PropertyServicesError('Students cannot access staff housekeeping task management.', 403);
    }

    const filter: any = { isDeleted: false };
    if (query.propertyId) {
      await this.assertPropertyAccess(userContext, query.propertyId);
      filter.propertyId = new Types.ObjectId(query.propertyId);
    } else {
      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        const owned = await PropertyModel.find({ ownerId: userContext.internalUserId, isDeleted: false }).select('_id');
        filter.propertyId = { $in: owned.map((p) => p._id) };
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedIds = userContext.activeRoleAssignment.scopeIds || [];
        filter.propertyId = { $in: assignedIds.map((id) => new Types.ObjectId(id)) };
      }
    }

    if (query.status) filter.status = query.status;
    if (query.priority) filter.priority = query.priority;
    if (query.scheduledDate) {
      const d = new Date(query.scheduledDate);
      const nextDay = new Date(d);
      nextDay.setDate(d.getDate() + 1);
      filter.scheduledDate = { $gte: d, $lt: nextDay };
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [tasks, total] = await Promise.all([
      HousekeepingTaskModel.find(filter)
        .sort({ scheduledDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      HousekeepingTaskModel.countDocuments(filter),
    ]);

    return {
      tasks,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async updateHousekeepingTask(
    userContext: UserAuthorizationContext,
    taskId: string,
    dto: UpdateHousekeepingTaskDto
  ) {
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new PropertyServicesError('Students cannot modify housekeeping tasks.', 403);
    }

    const task = await HousekeepingTaskModel.findOne({ _id: taskId, isDeleted: false });
    if (!task) {
      throw new PropertyServicesError('Housekeeping task not found.', 404);
    }
    await this.assertPropertyAccess(userContext, task.propertyId.toString());

    if (dto.status) {
      task.status = dto.status;
      if (dto.status === 'completed') {
        task.completedAt = new Date();
      }
    }
    if (dto.priority) task.priority = dto.priority;
    if (dto.assignedStaffId) task.assignedStaffId = new Types.ObjectId(dto.assignedStaffId);
    if (dto.assignedStaffName) task.assignedStaffName = dto.assignedStaffName;
    if (dto.completedNotes) task.completedNotes = dto.completedNotes;
    if (dto.checklist) task.checklist = dto.checklist as any;

    await task.save();
    return task;
  }

  // ==========================================
  // FOOD CONFIG & MEAL SERVICES
  // ==========================================
  public static async getFoodConfig(userContext: UserAuthorizationContext, propertyId: string) {
    await this.assertPropertyAccess(userContext, propertyId);
    let config = await PropertyFoodConfigModel.findOne({ propertyId }).lean();
    if (!config) {
      // Default initial config
      config = {
        propertyId: new Types.ObjectId(propertyId),
        isFoodServiceEnabled: false,
        serviceType: 'none',
        dietaryOptions: ['veg'],
        monthlyPlanCostMinor: 0,
        schedule: [],
        weeklyMenu: [],
      } as any;
    }
    return config;
  }

  public static async updateFoodConfig(
    userContext: UserAuthorizationContext,
    propertyId: string,
    dto: UpdateFoodConfigDto
  ) {
    if (
      userContext.activeRole !== ROLE_KEYS.HOSTEL_OWNER &&
      userContext.activeRole !== ROLE_KEYS.SUPER_ADMIN &&
      userContext.activeRole !== ROLE_KEYS.PROPERTY_MANAGER_WARDEN
    ) {
      throw new PropertyServicesError('Not authorized to configure food services.', 403);
    }
    await this.assertPropertyAccess(userContext, propertyId);

    const config = await PropertyFoodConfigModel.findOneAndUpdate(
      { propertyId: new Types.ObjectId(propertyId) },
      {
        $set: {
          ...dto,
          updatedBy: new Types.ObjectId(userContext.internalUserId),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return config;
  }

  // ==========================================
  // LAUNDRY REQUESTS & WORKFLOWS
  // ==========================================
  public static async createLaundryRequest(
    userContext: UserAuthorizationContext,
    dto: CreateLaundryRequestDto
  ) {
    await this.assertPropertyAccess(userContext, dto.propertyId);

    let tenantId = dto.tenantId;
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const activeTenant = await TenantModel.findOne({
        userId: userContext.internalUserId,
        propertyId: dto.propertyId,
        isDeleted: false,
      }).lean();
      if (!activeTenant) {
        throw new PropertyServicesError('Active tenant record not found for this property.', 400);
      }
      tenantId = activeTenant._id.toString();
    } else if (!tenantId) {
      throw new PropertyServicesError('tenantId is required when requested by staff.', 400);
    }

    const request = await LaundryRequestModel.create({
      propertyId: new Types.ObjectId(dto.propertyId),
      tenantId: new Types.ObjectId(tenantId),
      totalClothCount: dto.totalClothCount,
      items: dto.items || [],
      serviceType: dto.serviceType,
      specialInstructions: dto.specialInstructions,
      status: 'received',
      receivedAt: new Date(),
      chargeMinor: 0,
      paidStatus: 'free_included',
    });

    return request;
  }

  public static async listLaundryRequests(
    userContext: UserAuthorizationContext,
    query: QueryLaundryRequestsDto
  ) {
    const filter: any = { isDeleted: false };
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenants = await TenantModel.find({ userId: userContext.internalUserId, isDeleted: false }).select('_id').lean();
      const myTenantIds = myTenants.map((t) => t._id);
      if (myTenantIds.length === 0) {
        return {
          requests: [],
          pagination: { total: 0, page: query.page || 1, limit: query.limit || 20, totalPages: 1 },
        };
      }
      if (query.propertyId) {
        await this.assertPropertyAccess(userContext, query.propertyId);
        filter.propertyId = new Types.ObjectId(query.propertyId);
      }
      if (query.tenantId) {
        const reqTenantId = new Types.ObjectId(query.tenantId);
        if (!myTenantIds.some((id) => id.equals(reqTenantId))) {
          return {
            requests: [],
            pagination: { total: 0, page: query.page || 1, limit: query.limit || 20, totalPages: 1 },
          };
        }
        filter.tenantId = reqTenantId;
      } else {
        filter.tenantId = { $in: myTenantIds };
      }
    } else {
      if (query.propertyId) {
        await this.assertPropertyAccess(userContext, query.propertyId);
        filter.propertyId = new Types.ObjectId(query.propertyId);
      } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        const owned = await PropertyModel.find({ ownerId: userContext.internalUserId, isDeleted: false }).select('_id');
        filter.propertyId = { $in: owned.map((p) => p._id) };
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedIds = userContext.activeRoleAssignment.scopeIds || [];
        filter.propertyId = { $in: assignedIds.map((id) => new Types.ObjectId(id)) };
      }

      if (query.tenantId) {
        filter.tenantId = new Types.ObjectId(query.tenantId);
      }
    }
    if (query.status) {
      filter.status = query.status;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [requests, total] = await Promise.all([
      LaundryRequestModel.find(filter)
        .populate('tenantId', 'profileSnapshot')
        .sort({ receivedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LaundryRequestModel.countDocuments(filter),
    ]);

    return {
      requests,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async updateLaundryStatus(
    userContext: UserAuthorizationContext,
    requestId: string,
    dto: UpdateLaundryStatusDto
  ) {
    const reqDoc = await LaundryRequestModel.findOne({ _id: requestId, isDeleted: false });
    if (!reqDoc) {
      throw new PropertyServicesError('Laundry request not found.', 404);
    }
    await this.assertPropertyAccess(userContext, reqDoc.propertyId.toString());

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const ownedTenant = await TenantModel.findOne({
        _id: reqDoc.tenantId,
        userId: userContext.internalUserId,
        isDeleted: false,
      })
        .select('_id')
        .lean();
      if (!ownedTenant) {
        throw new PropertyServicesError('You are not authorized to modify another resident laundry request.', 403);
      }
      if (dto.status !== 'cancelled' || reqDoc.status !== 'received') {
        throw new PropertyServicesError('Residents can only cancel pending unreceived laundry requests.', 403);
      }
      reqDoc.status = 'cancelled';
    } else {
      reqDoc.status = dto.status;
      if (dto.status === 'ready' && !reqDoc.readyAt) reqDoc.readyAt = new Date();
      if (dto.status === 'delivered' && !reqDoc.deliveredAt) reqDoc.deliveredAt = new Date();
      if (dto.chargeMinor !== undefined) reqDoc.chargeMinor = dto.chargeMinor;
      if (dto.paidStatus) reqDoc.paidStatus = dto.paidStatus;
      reqDoc.processedBy = new Types.ObjectId(userContext.internalUserId);
    }

    await reqDoc.save();
    return reqDoc;
  }
}
