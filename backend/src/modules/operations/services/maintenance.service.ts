import { Types } from 'mongoose';
import {
  MaintenanceTaskModel,
  IMaintenanceTask,
  MaintenanceStatus,
} from '../../../database/models/operations/MaintenanceTask';
import { ComplaintModel, ComplaintStatus } from '../../../database/models/operations/Complaint';
import { ComplaintEventModel, ComplaintEventType } from '../../../database/models/operations/ComplaintEvent';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { NotificationService } from '../../notifications/services/notification.service';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedMaintenanceTask,
  MaintenanceTaskListResponse,
} from '../types/maintenance.types';
import {
  CreateMaintenanceTaskDto,
  UpdateMaintenanceTaskDto,
  MaintenanceQueryDto,
} from '../validation/maintenance.validation';

export class MaintenanceTaskNotFoundError extends Error {
  constructor(message = 'Maintenance task not found.') {
    super(message);
    this.name = 'MaintenanceTaskNotFoundError';
  }
}

export class InvalidMaintenanceTaskStateError extends Error {
  constructor(message = 'Invalid maintenance task state transition.') {
    super(message);
    this.name = 'InvalidMaintenanceTaskStateError';
  }
}

export class UnauthorizedMaintenanceActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on maintenance tasks.') {
    super(message);
    this.name = 'UnauthorizedMaintenanceActionError';
  }
}

export class MaintenanceService {
  /**
   * Format a maintenance task document into a sanitized DTO.
   */
  public static sanitizeTask(
    task: IMaintenanceTask,
    property?: any,
    assignee?: any
  ): SanitizedMaintenanceTask {
    const extractId = (val: any): string | undefined => {
      if (!val) return undefined;
      if (typeof val === 'object' && '_id' in val && val._id) {
        return val._id.toString();
      }
      return val.toString();
    };

    return {
      id: task._id.toString(),
      propertyId: extractId(property || task.propertyId) || '',
      complaintId: extractId(task.complaintId),
      roomId: extractId(task.roomId),
      bedId: extractId(task.bedId),
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      assigneeId: assignee
        ? {
            id: assignee._id ? assignee._id.toString() : assignee.id,
            fullName: assignee.profile?.fullName || assignee.fullName,
            email: assignee.email,
          }
        : task.assigneeId
        ? { id: task.assigneeId.toString() }
        : undefined,
      assigneeName: task.assigneeName,
      costMinor: task.costMinor,
      proofAssetId: task.proofAssetId,
      proofUrl: task.proofUrl,
      scheduledDate: task.scheduledDate,
      completedAt: task.completedAt,
      completedBy: task.completedBy?.toString(),
      cancelledAt: task.cancelledAt,
      cancelledBy: task.cancelledBy?.toString(),
      cancellationReason: task.cancellationReason,
      notes: task.notes,
      createdBy: task.createdBy.toString(),
      property: property
        ? {
            id: property._id ? property._id.toString() : property.id,
            name: property.name,
            slug: property.slug,
            city: property.city,
          }
        : undefined,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }

  /**
   * Create maintenance task (SRS §7.6 Table 23 POST /api/v1/maintenance-tasks).
   */
  public static async createTask(
    userContext: UserAuthorizationContext,
    dto: CreateMaintenanceTaskDto
  ): Promise<SanitizedMaintenanceTask> {
    if (!Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Property ID format.');
    }

    const propObjId = new Types.ObjectId(dto.propertyId);

    // Verify property existence and scope
    const property = await PropertyModel.findOne({
      _id: propObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new Error('Property not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedMaintenanceActionError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedMaintenanceActionError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedMaintenanceActionError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Student can request maintenance if granted or allowed
    } else {
      throw new UnauthorizedMaintenanceActionError('Insufficient role to create maintenance tasks.');
    }

    // Optional Complaint linking validation
    let complaintObjId: Types.ObjectId | undefined;
    let linkedComplaint: any = null;
    if (dto.complaintId) {
      if (!Types.ObjectId.isValid(dto.complaintId)) {
        throw new Error('Invalid Complaint ID format.');
      }
      complaintObjId = new Types.ObjectId(dto.complaintId);
      linkedComplaint = await ComplaintModel.findOne({
        _id: complaintObjId,
        propertyId: propObjId,
        isDeleted: { $ne: true },
      });
      if (!linkedComplaint) {
        throw new Error('Complaint does not belong to this property or does not exist.');
      }
    }

    let initialStatus: MaintenanceStatus = dto.status || 'open';
    let assigneeObjId: Types.ObjectId | undefined;
    if (dto.assigneeId) {
      if (!Types.ObjectId.isValid(dto.assigneeId)) {
        throw new Error('Invalid Assignee ID format.');
      }
      assigneeObjId = new Types.ObjectId(dto.assigneeId);
      if (initialStatus === 'open') {
        initialStatus = 'assigned';
      }
    } else if (dto.assigneeName?.trim() && initialStatus === 'open') {
      initialStatus = 'assigned';
    }

    const task = await MaintenanceTaskModel.create({
      propertyId: propObjId,
      complaintId: complaintObjId,
      roomId: dto.roomId ? new Types.ObjectId(dto.roomId) : undefined,
      bedId: dto.bedId ? new Types.ObjectId(dto.bedId) : undefined,
      title: dto.title,
      description: dto.description,
      priority: dto.priority || 'medium',
      status: initialStatus,
      assigneeId: assigneeObjId,
      assigneeName: dto.assigneeName,
      costMinor: dto.costMinor || 0,
      proofAssetId: dto.proofAssetId,
      proofUrl: dto.proofUrl,
      scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
      notes: dto.notes,
      createdBy: new Types.ObjectId(userContext.internalUserId),
      isDeleted: false,
    });

    // If task is associated with a bed, mark bed status as 'maintenance' to lock allocation
    if (dto.bedId) {
      try {
        await BedModel.findByIdAndUpdate(dto.bedId, { status: 'maintenance' });
      } catch {
        // Non-fatal
      }
    }

    // Sync linked complaint status, timeline event, and notify resident student
    if (linkedComplaint) {
      try {
        const compFromStatus = linkedComplaint.status as ComplaintStatus;
        let compToStatus: ComplaintStatus = compFromStatus;
        if (compFromStatus === 'open') {
          compToStatus = 'assigned';
        }

        if (compToStatus !== compFromStatus) {
          linkedComplaint.status = compToStatus;
          if (assigneeObjId) {
            linkedComplaint.assignedTo = assigneeObjId;
            linkedComplaint.assignedAt = new Date();
          }
          await linkedComplaint.save();
        }

        const staffNote = dto.assigneeName?.trim()
          ? `Maintenance work order "${dto.title}" (${initialStatus.replace('_', ' ')}) assigned to ${dto.assigneeName.trim()}.`
          : `Maintenance work order "${dto.title}" (${initialStatus.replace('_', ' ')}) created.`;

        await ComplaintEventModel.create({
          complaintId: linkedComplaint._id,
          fromStatus: compFromStatus,
          toStatus: compToStatus,
          eventType: 'assigned',
          actorId: new Types.ObjectId(userContext.internalUserId),
          actorRole: userContext.activeRole,
          note: staffNote,
          occurredAt: new Date(),
        });

        const linkedTenant = await TenantModel.findById(linkedComplaint.tenantId)
          .select('userId')
          .lean();
        const residentUserId = linkedTenant?.userId?.toString() || linkedComplaint.createdBy?.toString();
        if (residentUserId && residentUserId !== userContext.internalUserId) {
          void NotificationService.notifyUser(
            residentUserId,
            'maintenance',
            `Work Order Logged for ${linkedComplaint.complaintNumber}`,
            staffNote,
            'complaint',
            linkedComplaint._id
          );
        }
      } catch {
        // Non-fatal sync fallback
      }
    }

    return this.sanitizeTask(task.toObject() as IMaintenanceTask, property);
  }

  /**
   * List maintenance tasks visible within caller's scope (SRS §7.6 Table 23 GET /api/v1/maintenance-tasks).
   */
  public static async listTasks(
    userContext: UserAuthorizationContext,
    query: MaintenanceQueryDto
  ): Promise<MaintenanceTaskListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (query.status) {
      filter.status = query.status;
    }
    if (query.priority) {
      filter.priority = query.priority;
    }
    if (query.complaintId) {
      filter.complaintId = new Types.ObjectId(query.complaintId);
    }
    if (query.assigneeId) {
      filter.assigneeId = new Types.ObjectId(query.assigneeId);
    }

    // Role-based scope filtering
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const studentUserObjId = new Types.ObjectId(userContext.internalUserId);
      const myTenants = await TenantModel.find({
        userId: studentUserObjId,
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const myTenantIds = myTenants.map((t) => t._id);
      const myComplaints = await ComplaintModel.find({
        isDeleted: { $ne: true },
        $or: [
          ...(myTenantIds.length > 0 ? [{ tenantId: { $in: myTenantIds } }] : []),
          { createdBy: studentUserObjId },
        ],
      })
        .select('_id')
        .lean();

      const myComplaintIds = myComplaints.map((c) => c._id);
      filter.$or = [
        { createdBy: studentUserObjId },
        ...(myComplaintIds.length > 0 ? [{ complaintId: { $in: myComplaintIds } }] : []),
      ];
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const ownedProperties = await PropertyModel.find({
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const ownedPropIds = ownedProperties.map((p) => p._id);
      if (query.propertyId) {
        const requestedPropId = new Types.ObjectId(query.propertyId);
        if (!ownedPropIds.some((id) => id.equals(requestedPropId))) {
          return {
            tasks: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: ownedPropIds };
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      const cityProperties = await PropertyModel.find({
        city: { $in: assignedCities },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const cityPropIds = cityProperties.map((p) => p._id);
      if (query.propertyId) {
        const requestedPropId = new Types.ObjectId(query.propertyId);
        if (!cityPropIds.some((id) => id.equals(requestedPropId))) {
          return {
            tasks: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: cityPropIds };
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = (userContext.activeRoleAssignment.scopeIds || []).map(
        (id) => new Types.ObjectId(id)
      );

      if (query.propertyId) {
        const requestedPropId = new Types.ObjectId(query.propertyId);
        if (!assignedPropIds.some((id) => id.equals(requestedPropId))) {
          return {
            tasks: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: assignedPropIds };
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      if (query.propertyId) {
        filter.propertyId = new Types.ObjectId(query.propertyId);
      }
    } else {
      return {
        tasks: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const [docs, total] = await Promise.all([
      MaintenanceTaskModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('propertyId', 'name slug city')
        .populate('assigneeId', 'email profile')
        .lean(),
      MaintenanceTaskModel.countDocuments(filter),
    ]);

    const tasks = docs.map((doc: any) =>
      this.sanitizeTask(doc as IMaintenanceTask, doc.propertyId, doc.assigneeId)
    );

    return {
      tasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single maintenance task detail (anti-probing 404).
   */
  public static async getTaskById(
    userContext: UserAuthorizationContext,
    taskId: string
  ): Promise<SanitizedMaintenanceTask> {
    if (!Types.ObjectId.isValid(taskId)) {
      throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
    }

    const task = await MaintenanceTaskModel.findOne({
      _id: new Types.ObjectId(taskId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city ownerId')
      .populate('assigneeId', 'email profile');

    if (!task) {
      throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
    }

    const property: any = task.propertyId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      let isVisibleToStudent = task.createdBy.toString() === userContext.internalUserId;
      if (!isVisibleToStudent && task.complaintId) {
        const linkedComplaint: any = await ComplaintModel.findOne({
          _id: task.complaintId,
          isDeleted: { $ne: true },
        })
          .populate('tenantId', 'userId')
          .lean();
        if (linkedComplaint) {
          isVisibleToStudent =
            linkedComplaint.createdBy?.toString() === userContext.internalUserId ||
            linkedComplaint.tenantId?.userId?.toString() === userContext.internalUserId;
        }
      }
      if (!isVisibleToStudent) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else {
      throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
    }

    return this.sanitizeTask(task.toObject() as IMaintenanceTask, property, task.assigneeId);
  }

  /**
   * Update maintenance task status, assignee, or proof (SRS line 356: open -> assigned -> in_progress -> completed / cancelled).
   */
  public static async updateTask(
    userContext: UserAuthorizationContext,
    taskId: string,
    dto: UpdateMaintenanceTaskDto
  ): Promise<SanitizedMaintenanceTask> {
    if (!Types.ObjectId.isValid(taskId)) {
      throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
    }

    const task = await MaintenanceTaskModel.findOne({
      _id: new Types.ObjectId(taskId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city ownerId')
      .populate('assigneeId', 'email profile');

    if (!task) {
      throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
    }

    const property: any = task.propertyId;

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new MaintenanceTaskNotFoundError('Maintenance task not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedMaintenanceActionError('You are not authorized to update maintenance tasks.');
    }

    const fromStatus = task.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);

    // State machine: open -> assigned -> in_progress -> completed / cancelled (SRS line 356)
    if (dto.status && dto.status !== fromStatus) {
      const nextStatus = dto.status;

      if (fromStatus === 'completed' || fromStatus === 'cancelled') {
        throw new InvalidMaintenanceTaskStateError(
          `Cannot modify maintenance task in terminal '${fromStatus}' status.`
        );
      }

      if (nextStatus === 'completed') {
        task.status = 'completed';
        task.completedAt = new Date();
        task.completedBy = actorId;
        // Restore bed status to 'available' if bed is currently in maintenance
        if (task.bedId) {
          try {
            await BedModel.findOneAndUpdate(
              { _id: task.bedId, status: 'maintenance' },
              { status: 'available' }
            );
          } catch {
            // Non-fatal
          }
        }
      } else if (nextStatus === 'cancelled') {
        task.status = 'cancelled';
        task.cancelledAt = new Date();
        task.cancelledBy = actorId;
        task.cancellationReason = dto.cancellationReason;
        // Restore bed status to 'available' if cancelled
        if (task.bedId) {
          try {
            await BedModel.findOneAndUpdate(
              { _id: task.bedId, status: 'maintenance' },
              { status: 'available' }
            );
          } catch {
            // Non-fatal
          }
        }
      } else {
        task.status = nextStatus;
      }
    }

    if (dto.assigneeId) {
      task.assigneeId = new Types.ObjectId(dto.assigneeId);
      if (task.status === 'open') {
        task.status = 'assigned';
      }
    }

    if (dto.assigneeName !== undefined) {
      task.assigneeName = dto.assigneeName;
    }

    if (dto.priority) {
      task.priority = dto.priority;
    }

    if (dto.costMinor !== undefined) {
      task.costMinor = dto.costMinor;
    }

    if (dto.proofAssetId !== undefined) {
      task.proofAssetId = dto.proofAssetId;
    }

    if (dto.proofUrl !== undefined) {
      task.proofUrl = dto.proofUrl;
    }

    if (dto.scheduledDate !== undefined) {
      task.scheduledDate = new Date(dto.scheduledDate);
    }

    if (dto.notes !== undefined) {
      task.notes = dto.notes;
    }

    await task.save();

    // Synchronize linked complaint status, timeline, and student notification when task status changes
    if (task.complaintId && fromStatus !== task.status) {
      try {
        const linkedComplaint = await ComplaintModel.findOne({
          _id: task.complaintId,
          isDeleted: { $ne: true },
        });
        if (linkedComplaint) {
          const compFromStatus = linkedComplaint.status as ComplaintStatus;
          let compToStatus: ComplaintStatus = compFromStatus;
          let eventType: ComplaintEventType = 'status_changed';
          let note = `Maintenance work order "${task.title}" status updated to ${task.status.replace('_', ' ')}.`;

          if (task.status === 'assigned') {
            if (compFromStatus === 'open') {
              compToStatus = 'assigned';
            }
            eventType = 'assigned';
            note = task.assigneeName
              ? `Maintenance work order assigned to ${task.assigneeName}.`
              : `Maintenance work order marked as assigned.`;
          } else if (task.status === 'in_progress') {
            if (compFromStatus === 'open' || compFromStatus === 'assigned') {
              compToStatus = 'in_progress';
            }
            note = task.assigneeName
              ? `Maintenance repair is now in progress (Assigned: ${task.assigneeName}).`
              : 'Maintenance repair is now in progress.';
          } else if (task.status === 'completed') {
            if (compFromStatus !== 'resolved' && compFromStatus !== 'closed') {
              compToStatus = 'resolved';
              linkedComplaint.resolvedAt = new Date();
              linkedComplaint.resolvedBy = actorId;
              linkedComplaint.resolutionNotes =
                dto.notes?.trim() || `Maintenance work order "${task.title}" completed.`;
            }
            eventType = 'resolved';
            note = linkedComplaint.resolutionNotes || `Maintenance work order "${task.title}" completed.`;
          } else if (task.status === 'cancelled') {
            note = dto.cancellationReason
              ? `Maintenance work order cancelled: ${dto.cancellationReason}`
              : 'Maintenance work order cancelled.';
            eventType = 'note_added';
          }

          if (compToStatus !== compFromStatus || task.status === 'completed') {
            linkedComplaint.status = compToStatus;
            await linkedComplaint.save();
          }

          await ComplaintEventModel.create({
            complaintId: linkedComplaint._id,
            fromStatus: compFromStatus,
            toStatus: compToStatus,
            eventType,
            actorId,
            actorRole: userContext.activeRole,
            note,
            occurredAt: new Date(),
          });

          const linkedTenant = await TenantModel.findById(linkedComplaint.tenantId)
            .select('userId')
            .lean();
          const residentUserId = linkedTenant?.userId?.toString() || linkedComplaint.createdBy?.toString();
          if (residentUserId && residentUserId !== userContext.internalUserId) {
            void NotificationService.notifyUser(
              residentUserId,
              'maintenance',
              `Complaint ${linkedComplaint.complaintNumber}: ${task.status.replace('_', ' ').toUpperCase()}`,
              note,
              'complaint',
              linkedComplaint._id
            );
          }
        }
      } catch {
        // Non-fatal sync fallback
      }
    }

    return this.sanitizeTask(task.toObject() as IMaintenanceTask, property, task.assigneeId);
  }
}
