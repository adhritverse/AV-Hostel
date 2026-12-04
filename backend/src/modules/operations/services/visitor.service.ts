import { Types } from 'mongoose';
import {
  VisitorModel,
  VisitorStatus,
} from '../../../database/models/operations/Visitor';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedVisitor,
  VisitorListResponse,
  CreateVisitorDto,
  UpdateVisitorDto,
  VisitorQueryDto,
} from '../types/visitor.types';

export class VisitorNotFoundError extends Error {
  constructor(message = 'Visitor record not found.') {
    super(message);
    this.name = 'VisitorNotFoundError';
  }
}

export class UnauthorizedVisitorActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on visitor records.') {
    super(message);
    this.name = 'UnauthorizedVisitorActionError';
  }
}

export class VisitorService {
  /**
   * Format a visitor document into a sanitized DTO.
   */
  public static sanitizeVisitor(visitor: any): SanitizedVisitor {
    return {
      id: visitor._id.toString(),
      propertyId: visitor.propertyId.toString(),
      tenantId: visitor.tenantId.toString(),
      visitorName: visitor.visitorName,
      purpose: visitor.purpose,
      contactNumber: visitor.contactNumber || visitor.visitorPhone,
      inAt: visitor.inAt,
      outAt: visitor.outAt,
      approvedBy: visitor.approvedBy ? visitor.approvedBy.toString() : undefined,
      status: visitor.status,
      notes: visitor.notes,
      property: visitor.propertyId && visitor.propertyId.name
        ? {
            id: visitor.propertyId._id ? visitor.propertyId._id.toString() : visitor.propertyId.toString(),
            name: visitor.propertyId.name,
            city: visitor.propertyId.city,
          }
        : undefined,
      tenant: visitor.tenantId && visitor.tenantId.profileSnapshot
        ? {
            id: visitor.tenantId._id ? visitor.tenantId._id.toString() : visitor.tenantId.toString(),
            fullName: visitor.tenantId.profileSnapshot.fullName,
            phone: visitor.tenantId.profileSnapshot.phone,
          }
        : undefined,
      createdAt: visitor.createdAt,
      updatedAt: visitor.updatedAt,
    };
  }

  /**
   * Check whether user has access to a property.
   */
  private static async canAccessProperty(
    userContext: UserAuthorizationContext,
    propertyId: Types.ObjectId
  ): Promise<boolean> {
    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return true;
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const property = await PropertyModel.findOne({
        _id: propertyId,
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      }).lean();
      return !!property;
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedProps = userContext.activeRoleAssignment?.scopeIds || [];
      return assignedProps.some((id: string) => id === propertyId.toString());
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const tenant = await TenantModel.findOne({
        userId: new Types.ObjectId(userContext.internalUserId),
        propertyId,
        isDeleted: { $ne: true },
      }).lean();
      return !!tenant;
    }

    return false;
  }

  /**
   * Create / Log a visitor entry (SRS §6.6, §9.0, Table 23 POST /api/v1/visitors).
   */
  public static async createVisitor(
    userContext: UserAuthorizationContext,
    dto: CreateVisitorDto
  ): Promise<SanitizedVisitor> {
    if (!Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Property ID format.');
    }

    const propObjId = new Types.ObjectId(dto.propertyId);

    // Verify property existence
    const property = await PropertyModel.findOne({
      _id: propObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new VisitorNotFoundError('Property not found.');
    }

    let tenant: any = null;
    if (dto.tenantId && dto.tenantId.trim()) {
      if (!Types.ObjectId.isValid(dto.tenantId)) {
        throw new Error('Invalid Tenant ID format.');
      }
      tenant = await TenantModel.findOne({
        _id: new Types.ObjectId(dto.tenantId),
        propertyId: propObjId,
        isDeleted: { $ne: true },
      }).lean();
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      tenant = await TenantModel.findOne({
        userId: new Types.ObjectId(userContext.internalUserId),
        propertyId: propObjId,
        status: { $in: ['active', 'pending'] },
        isDeleted: { $ne: true },
      })
        .sort({ createdAt: -1 })
        .lean();
      if (!tenant) {
        throw new UnauthorizedVisitorActionError(
          'Active residency at this property is required to request a visitor pass.'
        );
      }
    } else {
      throw new Error('Tenant ID is required.');
    }

    if (!tenant) {
      throw new Error('Tenant does not belong to the specified property.');
    }
    const tenantObjId = tenant._id as Types.ObjectId;

    // Role-based verification
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedVisitorActionError('Residents can only register visitors for their own room.');
      }
    } else {
      const hasAccess = await this.canAccessProperty(userContext, propObjId);
      if (!hasAccess) {
        throw new VisitorNotFoundError(); // Anti-enumeration 404
      }
    }

    const isStaffOrAdmin =
      userContext.activeRole === ROLE_KEYS.SUPER_ADMIN ||
      userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER ||
      userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN;

    const inAt = dto.inAt ? new Date(dto.inAt) : new Date();
    const status: VisitorStatus = isStaffOrAdmin ? 'checked_in' : 'expected';
    const approvedBy = isStaffOrAdmin ? new Types.ObjectId(userContext.internalUserId) : undefined;

    const visitor = await VisitorModel.create({
      propertyId: propObjId,
      tenantId: tenantObjId,
      visitorName: dto.visitorName.trim(),
      purpose: dto.purpose.trim(),
      contactNumber: dto.contactNumber?.trim(),
      inAt,
      status,
      approvedBy,
      createdBy: new Types.ObjectId(userContext.internalUserId),
    });

    return this.sanitizeVisitor(visitor);
  }

  /**
   * List visitors visible within caller's scope (SRS Table 23 GET /api/v1/visitors).
   */
  public static async listVisitors(
    userContext: UserAuthorizationContext,
    query: VisitorQueryDto
  ): Promise<VisitorListResponse> {
    const filter: Record<string, any> = { isDeleted: { $ne: true } };

    // Property scoping
    if (query.propertyId) {
      if (!Types.ObjectId.isValid(query.propertyId)) {
        throw new Error('Invalid Property ID format.');
      }
      const propObjId = new Types.ObjectId(query.propertyId);
      const hasAccess = await this.canAccessProperty(userContext, propObjId);
      if (!hasAccess) {
        return {
          visitors: [],
          pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 0 },
        };
      }
      filter.propertyId = propObjId;
    } else {
      if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // all
      } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        const properties = await PropertyModel.find({
          ownerId: new Types.ObjectId(userContext.internalUserId),
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean();
        filter.propertyId = { $in: properties.map((p) => p._id) };
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedProps = userContext.activeRoleAssignment?.scopeIds || [];
        filter.propertyId = { $in: assignedProps.map((p: string) => new Types.ObjectId(p)) };
      } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
        const myTenants = await TenantModel.find({
          userId: new Types.ObjectId(userContext.internalUserId),
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean();
        filter.tenantId = { $in: myTenants.map((t) => t._id) };
      } else {
        return {
          visitors: [],
          pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 0 },
        };
      }
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenants = await TenantModel.find({
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();
      filter.tenantId = { $in: myTenants.map((t) => t._id) };
    } else if (query.tenantId) {
      if (!Types.ObjectId.isValid(query.tenantId)) {
        throw new Error('Invalid Tenant ID format.');
      }
      filter.tenantId = new Types.ObjectId(query.tenantId);
    }

    if (query.status) {
      filter.status = query.status;
    }

    if (query.startDate || query.endDate) {
      filter.inAt = {};
      if (query.startDate) filter.inAt.$gte = new Date(query.startDate);
      if (query.endDate) filter.inAt.$lte = new Date(query.endDate);
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [visitors, total] = await Promise.all([
      VisitorModel.find(filter)
        .populate('propertyId', 'name city')
        .populate('tenantId', 'profileSnapshot')
        .sort({ inAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      VisitorModel.countDocuments(filter),
    ]);

    return {
      visitors: visitors.map(this.sanitizeVisitor),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single visitor record by ID (SRS Table 23 GET /api/v1/visitors/:id).
   */
  public static async getVisitorById(
    userContext: UserAuthorizationContext,
    visitorId: string
  ): Promise<SanitizedVisitor> {
    if (!Types.ObjectId.isValid(visitorId)) {
      throw new VisitorNotFoundError();
    }

    const visitor = await VisitorModel.findOne({
      _id: new Types.ObjectId(visitorId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name city')
      .populate('tenantId', 'profileSnapshot')
      .lean();

    if (!visitor) {
      throw new VisitorNotFoundError();
    }

    const propId = (visitor.propertyId as any)._id || (visitor.propertyId as any);
    const hasAccess = await this.canAccessProperty(userContext, propId);
    if (!hasAccess) {
      throw new VisitorNotFoundError(); // Anti-enumeration 404
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenant = await TenantModel.findOne({
        _id: (visitor.tenantId as any)._id || visitor.tenantId,
        userId: new Types.ObjectId(userContext.internalUserId),
      }).lean();
      if (!myTenant) {
        throw new VisitorNotFoundError();
      }
    }

    return this.sanitizeVisitor(visitor);
  }

  /**
   * Update visitor record (e.g. check out, approve, cancel) (SRS PATCH /api/v1/visitors/:id).
   */
  public static async updateVisitor(
    userContext: UserAuthorizationContext,
    visitorId: string,
    dto: UpdateVisitorDto
  ): Promise<SanitizedVisitor> {
    if (!Types.ObjectId.isValid(visitorId)) {
      throw new VisitorNotFoundError();
    }

    const visitor = await VisitorModel.findOne({
      _id: new Types.ObjectId(visitorId),
      isDeleted: { $ne: true },
    });

    if (!visitor) {
      throw new VisitorNotFoundError();
    }

    const hasAccess = await this.canAccessProperty(userContext, visitor.propertyId);
    if (!hasAccess) {
      throw new VisitorNotFoundError(); // Anti-enumeration 404
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Resident can only cancel an expected visitor
      const myTenant = await TenantModel.findOne({
        _id: visitor.tenantId,
        userId: new Types.ObjectId(userContext.internalUserId),
      }).lean();
      if (!myTenant) {
        throw new VisitorNotFoundError();
      }
      if (dto.status !== 'cancelled' || visitor.status !== 'expected') {
        throw new UnauthorizedVisitorActionError('Residents can only cancel pending expected visitor requests.');
      }
      visitor.status = 'cancelled';
    } else {
      // Staff / Owner / Admin can check in, check out, approve
      if (dto.status) {
        visitor.status = dto.status;
        if (dto.status === 'checked_in' && !visitor.approvedBy) {
          visitor.approvedBy = new Types.ObjectId(userContext.internalUserId);
        }
        if (dto.status === 'checked_out' && !visitor.outAt && !dto.outAt) {
          visitor.outAt = new Date();
        }
      }
      if (dto.outAt) {
        visitor.outAt = new Date(dto.outAt);
        if (!dto.status) visitor.status = 'checked_out';
      }
      if (dto.purpose) visitor.purpose = dto.purpose.trim();
      if (dto.notes) visitor.notes = dto.notes.trim();
    }

    visitor.updatedBy = new Types.ObjectId(userContext.internalUserId);
    await visitor.save();

    return this.sanitizeVisitor(visitor);
  }
}
