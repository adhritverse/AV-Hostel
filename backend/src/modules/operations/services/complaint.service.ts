import { Types } from 'mongoose';
import {
  ComplaintModel,
  IComplaint,
} from '../../../database/models/operations/Complaint';
import {
  ComplaintEventModel,
  IComplaintEvent,
} from '../../../database/models/operations/ComplaintEvent';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { BedModel } from '../../../database/models/inventory/Bed';
import { RoomModel } from '../../../database/models/inventory/Room';
import { UserModel } from '../../../database/models/users/User';
import { RoleModel, IRole } from '../../../database/models/access-control/Role';
import { UserRoleAssignmentModel } from '../../../database/models/access-control/UserRoleAssignment';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { NotificationService } from '../../notifications/services/notification.service';
import { TenantService } from '../../tenants/services/tenant.service';
import { withRequiredTransaction } from '../../../database/transaction';
import { isCityInAssignedScope } from '../../../shared/city-scope.utils';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedComplaint,
  SanitizedComplaintEvent,
  ComplaintListResponse,
} from '../types/complaint.types';
import {
  CreateComplaintDto,
  UpdateComplaintDto,
  AddComplaintEventDto,
  ComplaintQueryDto,
} from '../validation/complaint.validation';

export class ComplaintNotFoundError extends Error {
  constructor(message = 'Complaint record not found.') {
    super(message);
    this.name = 'ComplaintNotFoundError';
  }
}

export class InvalidComplaintStateError extends Error {
  constructor(message = 'Invalid complaint state transition.') {
    super(message);
    this.name = 'InvalidComplaintStateError';
  }
}

export class UnauthorizedComplaintActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on complaint records.') {
    super(message);
    this.name = 'UnauthorizedComplaintActionError';
  }
}

export class ComplaintValidationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code = 'INVALID_RELATIONSHIP',
    statusCode = 400,
    details?: unknown
  ) {
    super(message);
    this.name = 'ComplaintValidationError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class DuplicateComplaintError extends Error {
  constructor(
    message = 'An identical open complaint was just submitted. Please check your existing complaints.'
  ) {
    super(message);
    this.name = 'DuplicateComplaintError';
  }
}

export class ComplaintService {
  /**
   * Format a complaint event into a sanitized DTO.
   */
  public static sanitizeComplaintEvent(event: IComplaintEvent): SanitizedComplaintEvent {
    return {
      id: event._id.toString(),
      complaintId: event.complaintId.toString(),
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      eventType: event.eventType,
      actorId: event.actorId.toString(),
      actorRole: event.actorRole,
      note: event.note,
      occurredAt: event.occurredAt,
    };
  }

  /**
   * Format a complaint document into a sanitized DTO.
   */
  public static sanitizeComplaint(
    complaint: IComplaint,
    events?: IComplaintEvent[],
    property?: any,
    tenant?: any,
    assignedUser?: any,
    room?: any,
    bed?: any
  ): SanitizedComplaint {
    const extractId = (val: any): string | undefined => {
      if (!val) return undefined;
      if (typeof val === 'object' && '_id' in val && val._id) {
        return val._id.toString();
      }
      return val.toString();
    };

    const resolvedRoom =
      room ||
      (complaint.roomId && typeof complaint.roomId === 'object' && 'roomNumber' in complaint.roomId
        ? complaint.roomId
        : undefined);
    const resolvedBed =
      bed ||
      (complaint.bedId && typeof complaint.bedId === 'object' && 'bedCode' in complaint.bedId
        ? complaint.bedId
        : undefined);

    return {
      id: complaint._id.toString(),
      complaintNumber: complaint.complaintNumber,
      title: complaint.title,
      description: complaint.description,
      category: complaint.category,
      priority: complaint.priority,
      status: complaint.status,
      propertyId: extractId(property || complaint.propertyId) || '',
      tenantId: extractId(tenant || complaint.tenantId) || '',
      roomId: extractId(resolvedRoom || complaint.roomId),
      bedId: extractId(resolvedBed || complaint.bedId),
      assignedTo: assignedUser
        ? {
            id: assignedUser._id ? assignedUser._id.toString() : assignedUser.id,
            fullName: assignedUser.profile?.fullName || assignedUser.fullName,
            email: assignedUser.email,
          }
        : complaint.assignedTo
        ? { id: complaint.assignedTo.toString() }
        : undefined,
      assignedAt: complaint.assignedAt,
      attachments: complaint.attachments || [],
      resolutionNotes: complaint.resolutionNotes,
      resolvedAt: complaint.resolvedAt,
      resolvedBy: complaint.resolvedBy?.toString(),
      closedAt: complaint.closedAt,
      closedBy: complaint.closedBy?.toString(),
      reopenedAt: complaint.reopenedAt,
      reopenReason: complaint.reopenReason,
      createdBy: complaint.createdBy.toString(),
      property: property
        ? {
            id: property._id ? property._id.toString() : property.id,
            name: property.name,
            slug: property.slug,
            city: property.city,
          }
        : undefined,
      tenant: tenant
        ? {
            id: tenant._id ? tenant._id.toString() : tenant.id,
            fullName: tenant.profileSnapshot?.fullName || 'Resident',
            email: tenant.profileSnapshot?.email || '',
            phone: tenant.profileSnapshot?.phone,
            roomNumber: resolvedRoom?.roomNumber || tenant.roomNumber,
            bedCode: resolvedBed?.bedCode || tenant.bedCode,
          }
        : undefined,
      events: events ? events.map(this.sanitizeComplaintEvent) : undefined,
      createdAt: complaint.createdAt,
      updatedAt: complaint.updatedAt,
    };
  }

  /**
   * Generate unique complaint number (e.g. CMP-YYYYMM-XXXX).
   */
  private static generateComplaintNumber(): string {
    const now = new Date();
    const yearMonth = now.toISOString().slice(0, 7).replace('-', '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000).toString();
    const timestampMillis = Date.now().toString().slice(-4);
    return `CMP-${yearMonth}-${timestampMillis}${randomSuffix}`;
  }

  /**
   * Create complaint (SRS §7.6 Table 23 POST /api/v1/complaints).
   */
  public static async createComplaint(
    userContext: UserAuthorizationContext,
    dto: CreateComplaintDto
  ): Promise<SanitizedComplaint> {
    const internalUserObjId = new Types.ObjectId(userContext.internalUserId);
    let propObjId: Types.ObjectId;
    let property: any;
    let tenantObjId: Types.ObjectId;
    let resolvedTenantDoc: any;
    let resolvedRoomId: Types.ObjectId | undefined;
    let resolvedBedId: Types.ObjectId | undefined;
    let resolvedRoom: any;
    let resolvedBed: any;

    // Resolve tenant & property context based on caller role
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      let studentTenants = await TenantModel.find({
        userId: internalUserObjId,
        status: { $in: ['active', 'pending'] },
        isDeleted: { $ne: true },
      })
        .sort({ status: 1, createdAt: -1 })
        .lean();

      // Reconcile pending email-linked tenancy if user has not visited My Stay yet
      if (studentTenants.length === 0) {
        try {
          const userDoc = await UserModel.findById(internalUserObjId).lean();
          if (userDoc?.email) {
            await TenantService.reconcileUserTenancies(userDoc);
            studentTenants = await TenantModel.find({
              userId: internalUserObjId,
              status: { $in: ['active', 'pending'] },
              isDeleted: { $ne: true },
            })
              .sort({ status: 1, createdAt: -1 })
              .lean();
          }
        } catch {
          // Ignore reconciliation fallback errors and proceed with standard check
        }
      }

      if (studentTenants.length === 0) {
        throw new ComplaintValidationError(
          'No active hostel stay or tenancy record found for your account. Please contact your hostel manager to link your stay.',
          'NO_ACTIVE_STAY',
          400
        );
      }

      if (dto.propertyId) {
        if (!Types.ObjectId.isValid(dto.propertyId)) {
          throw new ComplaintValidationError('Invalid Property ID format.', 'VALIDATION_ERROR', 400);
        }
        const requestedPropId = new Types.ObjectId(dto.propertyId);
        const matchingTenant = studentTenants.find((t: any) =>
          t.propertyId?.toString() === requestedPropId.toString()
        );
        if (!matchingTenant) {
          throw new ComplaintValidationError(
            'You do not have an active tenancy record at this property.',
            'INELIGIBLE_TENANT',
            400
          );
        }
        resolvedTenantDoc = matchingTenant;
        propObjId = requestedPropId;
        tenantObjId = matchingTenant._id;
      } else {
        // Deduplicate stays by propertyId (preferring active/newest)
        const staysByProperty = new Map<string, any>();
        for (const t of studentTenants) {
          const pid = t.propertyId?.toString();
          if (pid && !staysByProperty.has(pid)) {
            staysByProperty.set(pid, t);
          }
        }

        if (staysByProperty.size > 1) {
          throw new ComplaintValidationError(
            'Multiple active hostel stays found. Please select which property this issue relates to.',
            'AMBIGUOUS_PROPERTY_CONTEXT',
            400,
            Array.from(staysByProperty.keys()).map((pid) => ({ field: 'propertyId', propertyId: pid }))
          );
        }

        resolvedTenantDoc = studentTenants[0];
        propObjId = resolvedTenantDoc.propertyId;
        tenantObjId = resolvedTenantDoc._id;
      }

      property = await PropertyModel.findOne({
        _id: propObjId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new ComplaintValidationError('Associated property record was not found.', 'PROPERTY_NOT_FOUND', 404);
      }

      // Resolve room/bed automatically from active allocation
      const activeAlloc = await AllocationModel.findOne({
        tenantId: tenantObjId,
        status: 'active',
        isDeleted: { $ne: true },
      }).lean();

      if (activeAlloc?.bedId) {
        resolvedBedId = activeAlloc.bedId;
        resolvedBed = await BedModel.findById(activeAlloc.bedId).select('_id bedCode roomId').lean();
        if (resolvedBed?.roomId) {
          resolvedRoomId = resolvedBed.roomId;
          resolvedRoom = await RoomModel.findById(resolvedRoomId).select('_id roomNumber').lean();
        }
      }
    } else {
      // Owner, PM, Warden, Admin creating on behalf of tenant
      if (!dto.propertyId || !Types.ObjectId.isValid(dto.propertyId)) {
        throw new ComplaintValidationError(
          'Property ID is required when logging a complaint as staff.',
          'PROPERTY_REQUIRED',
          400
        );
      }

      propObjId = new Types.ObjectId(dto.propertyId);

      property = await PropertyModel.findOne({
        _id: propObjId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new ComplaintValidationError('Property not found.', 'PROPERTY_NOT_FOUND', 404);
      }

      if (!dto.tenantId || !Types.ObjectId.isValid(dto.tenantId)) {
        throw new ComplaintValidationError(
          'Tenant ID is required when logging a complaint on behalf of a resident.',
          'TENANT_REQUIRED',
          400
        );
      }
      tenantObjId = new Types.ObjectId(dto.tenantId);

      resolvedTenantDoc = await TenantModel.findOne({
        _id: tenantObjId,
        propertyId: propObjId,
        isDeleted: { $ne: true },
      }).lean();

      if (!resolvedTenantDoc) {
        throw new ComplaintValidationError(
          'Tenant does not exist or does not belong to this property.',
          'INVALID_RELATIONSHIP',
          400
        );
      }

      // Scope check for staff/owner
      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new UnauthorizedComplaintActionError('You do not own this property.');
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new UnauthorizedComplaintActionError('Property is outside your assigned city scope.');
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new UnauthorizedComplaintActionError('Property is not within your assigned property scope.');
        }
      }

      resolvedRoomId = dto.roomId ? new Types.ObjectId(dto.roomId) : undefined;
      resolvedBedId = dto.bedId ? new Types.ObjectId(dto.bedId) : undefined;

      if (!resolvedBedId || !resolvedRoomId) {
        const activeAlloc = await AllocationModel.findOne({
          tenantId: tenantObjId,
          status: 'active',
          isDeleted: { $ne: true },
        }).lean();

        if (activeAlloc?.bedId) {
          resolvedBedId = resolvedBedId || activeAlloc.bedId;
          resolvedBed = await BedModel.findById(resolvedBedId).select('_id bedCode roomId').lean();
          if (resolvedBed?.roomId) {
            resolvedRoomId = resolvedRoomId || resolvedBed.roomId;
            resolvedRoom = await RoomModel.findById(resolvedRoomId).select('_id roomNumber').lean();
          }
        }
      }
    }

    const normalizedTitle = dto.title.trim();
    const normalizedDescription = dto.description.trim();
    const category = dto.category || 'other';
    const priority = dto.priority || 'medium';

    // Guard against accidental duplicate submissions within 60 seconds
    const recentDuplicate = await ComplaintModel.findOne({
      createdBy: internalUserObjId,
      propertyId: propObjId,
      title: normalizedTitle,
      description: normalizedDescription,
      category,
      priority,
      status: { $in: ['open', 'assigned', 'in_progress'] },
      isDeleted: { $ne: true },
      createdAt: { $gte: new Date(Date.now() - 60_000) },
    }).lean();

    if (recentDuplicate) {
      throw new DuplicateComplaintError();
    }

    const complaintNumber = this.generateComplaintNumber();

    const complaint = await ComplaintModel.create({
      complaintNumber,
      title: normalizedTitle,
      description: normalizedDescription,
      category,
      priority,
      status: 'open',
      propertyId: propObjId,
      tenantId: tenantObjId,
      roomId: resolvedRoomId,
      bedId: resolvedBedId,
      attachments: dto.attachments || [],
      createdBy: internalUserObjId,
      isDeleted: false,
    });

    // Create append-only event
    const event = await ComplaintEventModel.create({
      complaintId: complaint._id,
      fromStatus: undefined,
      toStatus: 'open',
      eventType: 'created',
      actorId: internalUserObjId,
      actorRole: userContext.activeRole,
      note: 'Complaint created.',
      occurredAt: new Date(),
    });

    // Notify property owner and assigned wardens/property managers (non-blocking)
    const notifiedUserIds = new Set<string>([userContext.internalUserId]);
    if (property.ownerId && !notifiedUserIds.has(property.ownerId.toString())) {
      notifiedUserIds.add(property.ownerId.toString());
      void NotificationService.notifyUser(
        property.ownerId,
        'complaint',
        `New Complaint ${complaintNumber}`,
        `${normalizedTitle} (${priority} priority) reported at ${property.name}.`,
        'complaint',
        complaint._id
      );
    }

    try {
      const assignedStaff = await UserRoleAssignmentModel.find({
        isActive: true,
        scopeType: 'assigned_property',
        scopeIds: propObjId.toString(),
      })
        .select('userId')
        .lean();

      for (const staff of assignedStaff) {
        const staffUid = staff.userId?.toString();
        if (staffUid && !notifiedUserIds.has(staffUid)) {
          notifiedUserIds.add(staffUid);
          void NotificationService.notifyUser(
            staffUid,
            'complaint',
            `New Complaint ${complaintNumber}`,
            `${normalizedTitle} (${priority} priority) reported at ${property.name}.`,
            'complaint',
            complaint._id
          );
        }
      }
    } catch {
      // Notification fan-out should never fail complaint creation
    }

    return this.sanitizeComplaint(
      complaint.toObject() as IComplaint,
      [event.toObject() as IComplaintEvent],
      property,
      resolvedTenantDoc,
      undefined,
      resolvedRoom,
      resolvedBed
    );
  }

  /**
   * List complaints visible within caller's scope (SRS §7.6 Table 23 GET /api/v1/complaints).
   */
  public static async listComplaints(
    userContext: UserAuthorizationContext,
    query: ComplaintQueryDto
  ): Promise<ComplaintListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (query.status) {
      filter.status = query.status;
    }
    if (query.category) {
      filter.category = query.category;
    }
    if (query.priority) {
      filter.priority = query.priority;
    }
    if (query.assignedTo) {
      filter.assignedTo = new Types.ObjectId(query.assignedTo);
    }

    // Role-based scope filtering
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenants = await TenantModel.find({
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const tenantIds = myTenants.map((t) => t._id);
      filter.$or = [
        { tenantId: { $in: tenantIds } },
        { createdBy: new Types.ObjectId(userContext.internalUserId) },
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
            complaints: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: ownedPropIds };
      }

      if (query.tenantId) {
        filter.tenantId = new Types.ObjectId(query.tenantId);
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
            complaints: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: cityPropIds };
      }

      if (query.tenantId) {
        filter.tenantId = new Types.ObjectId(query.tenantId);
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = (userContext.activeRoleAssignment.scopeIds || []).map(
        (id) => new Types.ObjectId(id)
      );

      if (query.propertyId) {
        const requestedPropId = new Types.ObjectId(query.propertyId);
        if (!assignedPropIds.some((id) => id.equals(requestedPropId))) {
          return {
            complaints: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.propertyId = requestedPropId;
      } else {
        filter.propertyId = { $in: assignedPropIds };
      }

      if (query.tenantId) {
        filter.tenantId = new Types.ObjectId(query.tenantId);
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      if (query.propertyId) {
        filter.propertyId = new Types.ObjectId(query.propertyId);
      }
      if (query.tenantId) {
        filter.tenantId = new Types.ObjectId(query.tenantId);
      }
    } else {
      return {
        complaints: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const [docs, total] = await Promise.all([
      ComplaintModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('propertyId', 'name slug city')
        .populate('tenantId', 'profileSnapshot')
        .populate('assignedTo', 'email')
        .populate('roomId', 'roomNumber')
        .populate('bedId', 'bedCode')
        .lean(),
      ComplaintModel.countDocuments(filter),
    ]);

    const complaints = docs.map((doc: any) =>
      this.sanitizeComplaint(
        doc as IComplaint,
        undefined,
        doc.propertyId,
        doc.tenantId,
        doc.assignedTo,
        doc.roomId,
        doc.bedId
      )
    );

    return {
      complaints,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single complaint detail with events timeline (anti-probing 404).
   */
  public static async getComplaintById(
    userContext: UserAuthorizationContext,
    complaintId: string
  ): Promise<SanitizedComplaint> {
    if (!Types.ObjectId.isValid(complaintId)) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const complaint = await ComplaintModel.findOne({
      _id: new Types.ObjectId(complaintId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city ownerId')
      .populate('tenantId', 'userId profileSnapshot status')
      .populate('assignedTo', 'email')
      .populate('roomId', 'roomNumber')
      .populate('bedId', 'bedCode');

    if (!complaint) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    // Verify scope
    const property: any = complaint.propertyId;
    const tenant: any = complaint.tenantId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const isOwnerOrResident =
        (tenant?.userId && tenant.userId.toString() === userContext.internalUserId) ||
        complaint.createdBy.toString() === userContext.internalUserId;
      if (!isOwnerOrResident) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const events = await ComplaintEventModel.find({
      complaintId: complaint._id,
    })
      .sort({ occurredAt: 1 })
      .lean();

    return this.sanitizeComplaint(
      complaint.toObject() as IComplaint,
      events as IComplaintEvent[],
      property,
      tenant,
      complaint.assignedTo
    );
  }

  /**
   * Update complaint status, assignment, or resolution (SRS line 354: open -> assigned -> in_progress -> resolved -> closed; reopen with reason and history).
   */
  public static async updateComplaint(
    userContext: UserAuthorizationContext,
    complaintId: string,
    dto: UpdateComplaintDto
  ): Promise<SanitizedComplaint> {
    if (!Types.ObjectId.isValid(complaintId)) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const complaint = await ComplaintModel.findOne({
      _id: new Types.ObjectId(complaintId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city ownerId')
      .populate('tenantId', 'userId profileSnapshot status')
      .populate('assignedTo', 'email')
      .populate('roomId', 'roomNumber')
      .populate('bedId', 'bedCode');

    if (!complaint) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const property: any = complaint.propertyId;
    const tenant: any = complaint.tenantId;

    // Authorization & Scope check
    const isStudentTenant = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;
    if (isStudentTenant) {
      const isOwnerOrResident =
        (tenant?.userId && tenant.userId.toString() === userContext.internalUserId) ||
        complaint.createdBy.toString() === userContext.internalUserId;
      if (!isOwnerOrResident) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }

      // Student permissions on update: can only reopen resolved/closed complaints or add notes
      if (dto.status && dto.status !== 'open') {
        throw new UnauthorizedComplaintActionError(
          'Students/Tenants can only reopen resolved or closed complaints.'
        );
      }
      if (dto.assignedTo) {
        throw new UnauthorizedComplaintActionError('Students/Tenants cannot assign complaints.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const fromStatus = complaint.status;
    let toStatus = fromStatus;
    const actorId = new Types.ObjectId(userContext.internalUserId);

    // State machine validation (SRS line 354: open -> assigned -> in_progress -> resolved -> closed; reopen with reason and history)
    if (dto.status && dto.status !== fromStatus) {
      const nextStatus = dto.status;

      if (nextStatus === 'open') {
        // Reopening from resolved or closed
        if (fromStatus !== 'resolved' && fromStatus !== 'closed') {
          throw new InvalidComplaintStateError(
            `Cannot reopen complaint from '${fromStatus}' status. Only resolved or closed complaints can be reopened.`
          );
        }
        if (!dto.reopenReason || dto.reopenReason.trim().length < 3) {
          throw new InvalidComplaintStateError(
            'Reopening a complaint requires a valid reopenReason (minimum 3 characters).'
          );
        }
        complaint.status = 'open';
        complaint.reopenedAt = new Date();
        complaint.reopenReason = dto.reopenReason.trim();
        toStatus = 'open';
      } else if (nextStatus === 'assigned') {
        complaint.status = 'assigned';
        toStatus = 'assigned';
      } else if (nextStatus === 'in_progress') {
        complaint.status = 'in_progress';
        toStatus = 'in_progress';
      } else if (nextStatus === 'resolved') {
        complaint.status = 'resolved';
        complaint.resolvedAt = new Date();
        complaint.resolvedBy = actorId;
        if (dto.resolutionNotes) {
          complaint.resolutionNotes = dto.resolutionNotes.trim();
        }
        toStatus = 'resolved';
      } else if (nextStatus === 'closed') {
        complaint.status = 'closed';
        complaint.closedAt = new Date();
        complaint.closedBy = actorId;
        toStatus = 'closed';
      }
    }

    // Assignment: validate target assignee is active and authorized for this property
    let newlyAssignedUserId: string | undefined;
    if (dto.assignedTo) {
      if (!Types.ObjectId.isValid(dto.assignedTo)) {
        throw new UnauthorizedComplaintActionError('Invalid staff assignee user ID.');
      }
      const assigneeUser = await UserModel.findById(dto.assignedTo).select('status').lean();
      if (!assigneeUser || assigneeUser.status !== 'active') {
        throw new UnauthorizedComplaintActionError(
          'Complaints can only be assigned to active user accounts.'
        );
      }

      const isPropertyOwner = property && property.ownerId.toString() === dto.assignedTo;
      let isAuthorizedStaff = Boolean(isPropertyOwner);

      if (!isAuthorizedStaff) {
        const assigneeAssignment = await UserRoleAssignmentModel.findOne({
          userId: new Types.ObjectId(dto.assignedTo),
          isActive: true,
        })
          .populate<{ roleId: IRole }>('roleId')
          .lean();
        const assigneeRole = (assigneeAssignment?.roleId as unknown as IRole | undefined)?.key;
        const assigneeScopeIds = assigneeAssignment?.scopeIds || [];

        const targetPropertyId = (property?._id || complaint.propertyId).toString();
        if (assigneeRole === ROLE_KEYS.SUPER_ADMIN) {
          isAuthorizedStaff = true;
        } else if (
          assigneeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN &&
          assigneeScopeIds.includes(targetPropertyId)
        ) {
          isAuthorizedStaff = true;
        } else if (
          assigneeRole === ROLE_KEYS.PLATFORM_MANAGER &&
          property &&
          (assigneeAssignment?.scopeType === 'assigned_property'
            ? assigneeScopeIds.includes(targetPropertyId)
            : isCityInAssignedScope(property.city, assigneeScopeIds))
        ) {
          isAuthorizedStaff = true;
        }
      }

      if (!isAuthorizedStaff) {
        throw new UnauthorizedComplaintActionError(
          'Target user is not authorized staff for this property.'
        );
      }

      complaint.assignedTo = new Types.ObjectId(dto.assignedTo);
      complaint.assignedAt = new Date();
      newlyAssignedUserId = dto.assignedTo;
      if (complaint.status === 'open') {
        complaint.status = 'assigned';
        toStatus = 'assigned';
      }
    }

    if (dto.priority) {
      complaint.priority = dto.priority;
    }

    if (dto.resolutionNotes && complaint.status === 'resolved') {
      complaint.resolutionNotes = dto.resolutionNotes.trim();
    }

    const eventType =
      toStatus === 'open' && (fromStatus === 'resolved' || fromStatus === 'closed')
        ? 'reopened'
        : toStatus === 'resolved'
        ? 'resolved'
        : toStatus === 'closed'
        ? 'closed'
        : dto.assignedTo
        ? 'assigned'
        : fromStatus !== toStatus
        ? 'status_changed'
        : 'note_added';

    const now = new Date();
    await withRequiredTransaction(async (session) => {
      await complaint.save({ session });

      await ComplaintEventModel.create(
        [
          {
            complaintId: complaint._id,
            fromStatus,
            toStatus,
            eventType,
            actorId,
            actorRole: userContext.activeRole,
            note: dto.note || dto.reopenReason || dto.resolutionNotes || `Status updated to ${toStatus}.`,
            occurredAt: now,
          },
        ],
        { session }
      );

      await AuditLogModel.create(
        [
          {
            actorId,
            activeRole: userContext.activeRole,
            action: `complaint.${eventType}`,
            entityType: 'complaint',
            entityId: complaint._id.toString(),
            scope: complaint.propertyId.toString(),
            reason: dto.note || dto.reopenReason || dto.resolutionNotes || `Status updated to ${toStatus}.`,
            before: { status: fromStatus },
            after: { status: toStatus, assignedTo: complaint.assignedTo?.toString() },
            occurredAt: now,
          },
        ],
        { session }
      );
    });

    const events = await ComplaintEventModel.find({ complaintId: complaint._id })
      .sort({ occurredAt: 1 })
      .lean();

    // Notify student, owner, and assignee post-commit (non-blocking)
    if (fromStatus !== toStatus) {
      const residentUserId = tenant?.userId?.toString() || complaint.createdBy?.toString();
      if (!isStudentTenant && residentUserId && residentUserId !== userContext.internalUserId) {
        void NotificationService.notifyUser(
          residentUserId,
          'complaint',
          `Complaint ${complaint.complaintNumber} Updated`,
          `Status changed to ${toStatus.replace('_', ' ')}${complaint.resolutionNotes ? `: ${complaint.resolutionNotes}` : '.'}`,
          'complaint',
          complaint._id
        );
      } else if (isStudentTenant && toStatus === 'open' && property?.ownerId) {
        void NotificationService.notifyUser(
          property.ownerId,
          'complaint',
          `Complaint ${complaint.complaintNumber} Reopened`,
          `${complaint.title} was reopened by the resident.`,
          'complaint',
          complaint._id
        );
      }
    }

    if (newlyAssignedUserId && newlyAssignedUserId !== userContext.internalUserId) {
      void NotificationService.notifyUser(
        newlyAssignedUserId,
        'complaint',
        `Complaint ${complaint.complaintNumber} Assigned`,
        `You have been assigned complaint "${complaint.title}".`,
        'complaint',
        complaint._id
      );
    }

    return this.sanitizeComplaint(
      complaint.toObject() as IComplaint,
      events as IComplaintEvent[],
      property,
      tenant,
      complaint.assignedTo
    );
  }

  /**
   * Add note or message to complaint timeline (SRS §7.6 POST /api/v1/complaints/:id/events).
   */
  public static async addEventNote(
    userContext: UserAuthorizationContext,
    complaintId: string,
    dto: AddComplaintEventDto
  ): Promise<SanitizedComplaintEvent> {
    if (!Types.ObjectId.isValid(complaintId)) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const complaint = await ComplaintModel.findOne({
      _id: new Types.ObjectId(complaintId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city ownerId')
      .populate('tenantId', 'userId profileSnapshot status');

    if (!complaint) {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const property: any = complaint.propertyId;
    const tenant: any = complaint.tenantId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const isOwnerOrResident =
        (tenant?.userId && tenant.userId.toString() === userContext.internalUserId) ||
        complaint.createdBy.toString() === userContext.internalUserId;
      if (!isOwnerOrResident) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new ComplaintNotFoundError('Complaint record not found.');
      }
    } else {
      throw new ComplaintNotFoundError('Complaint record not found.');
    }

    const event = await ComplaintEventModel.create({
      complaintId: complaint._id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      eventType: 'note_added',
      actorId: new Types.ObjectId(userContext.internalUserId),
      actorRole: userContext.activeRole,
      note: dto.note.trim(),
      occurredAt: new Date(),
    });

    return this.sanitizeComplaintEvent(event.toObject() as IComplaintEvent);
  }
}
