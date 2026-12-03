import { Types } from 'mongoose';
import { withRequiredTransaction } from '../../../database/transaction';
import { AuditService } from '../../audit/services/audit.service';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { AgreementModel } from '../../../database/models/tenants/Agreement';
import { BedModel } from '../../../database/models/inventory/Bed';
import {
  MoveOutRequestModel,
} from '../../../database/models/operations/MoveOutRequest';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedMoveOutRequest,
  MoveOutRequestListResponse,
  CreateMoveOutRequestDto,
  ReviewMoveOutRequestDto,
  MoveOutRequestQueryDto,
} from '../types/move-out.types';

export class MoveOutRequestNotFoundError extends Error {
  constructor(message = 'Move-out request not found.') {
    super(message);
    this.name = 'MoveOutRequestNotFoundError';
  }
}

export class InvalidMoveOutStateError extends Error {
  constructor(message = 'Invalid move-out request status transition.') {
    super(message);
    this.name = 'InvalidMoveOutStateError';
  }
}

export class UnauthorizedMoveOutActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on move-out requests.') {
    super(message);
    this.name = 'UnauthorizedMoveOutActionError';
  }
}

export class MoveOutService {
  /**
   * Format move-out document into a sanitized DTO.
   */
  public static sanitizeMoveOutRequest(req: any): SanitizedMoveOutRequest {
    return {
      id: req._id.toString(),
      tenantId: req.tenantId.toString(),
      propertyId: req.propertyId.toString(),
      requestedExitDate: req.requestedExitDate,
      reason: req.reason,
      status: req.status,
      settlementRef: req.settlementRef ? req.settlementRef.toString() : undefined,
      bankDetailsForRefund: req.bankDetailsForRefund,
      reviewedBy: req.reviewedBy ? req.reviewedBy.toString() : undefined,
      reviewedAt: req.reviewedAt,
      reviewNotes: req.reviewNotes,
      property: req.propertyId && req.propertyId.name
        ? {
            id: req.propertyId._id ? req.propertyId._id.toString() : req.propertyId.toString(),
            name: req.propertyId.name,
            city: req.propertyId.city,
          }
        : undefined,
      tenant: req.tenantId && req.tenantId.profileSnapshot
        ? {
            id: req.tenantId._id ? req.tenantId._id.toString() : req.tenantId.toString(),
            fullName: req.tenantId.profileSnapshot.fullName,
            phone: req.tenantId.profileSnapshot.phone,
          }
        : undefined,
      createdAt: req.createdAt,
      updatedAt: req.updatedAt,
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
   * Create / Submit move-out request (SRS §7.6 Table 23 POST /api/v1/move-out-requests).
   */
  public static async createMoveOutRequest(
    userContext: UserAuthorizationContext,
    dto: CreateMoveOutRequestDto
  ): Promise<SanitizedMoveOutRequest> {
    let tenantObjId: Types.ObjectId;
    let propObjId: Types.ObjectId;

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Find active tenancy
      const myTenant = (await TenantModel.findOne({
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      }).lean()) as any;

      if (!myTenant) {
        throw new Error('You do not have an active tenancy record eligible for move-out.');
      }

      tenantObjId = myTenant._id;
      propObjId = myTenant.propertyId;
    } else {
      // Staff / Owner submitting on behalf
      if (!dto.propertyId || !Types.ObjectId.isValid(dto.propertyId)) {
        throw new Error('Property ID is required.');
      }
      propObjId = new Types.ObjectId(dto.propertyId);

      const hasAccess = await this.canAccessProperty(userContext, propObjId);
      if (!hasAccess) {
        throw new MoveOutRequestNotFoundError(); // Anti-enumeration 404
      }

      const tenant = (await TenantModel.findOne({
        propertyId: propObjId,
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      }).lean()) as any;

      if (!tenant) {
        throw new Error('Active tenancy record not found.');
      }
      tenantObjId = tenant._id;
    }

    return withRequiredTransaction(async (session) => {
      // Check if an existing open move-out request is pending
      const existing = await MoveOutRequestModel.findOne({
        tenantId: tenantObjId,
        status: { $in: ['submitted', 'requested', 'under_review', 'approved'] },
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

      if (existing) {
        throw new InvalidMoveOutStateError(
          'An active move-out request is already in progress for this tenancy.'
        );
      }

      const [moveOut] = await MoveOutRequestModel.create(
        [
          {
            tenantId: tenantObjId,
            propertyId: propObjId,
            requestedExitDate: new Date(dto.requestedExitDate),
            reason: dto.reason.trim(),
            bankDetailsForRefund: dto.bankDetailsForRefund,
            status: 'submitted',
            createdBy: new Types.ObjectId(userContext.internalUserId),
          },
        ],
        { session }
      );

      await AuditService.logEvent(
        {
          actorId: userContext.internalUserId,
          activeRole: userContext.activeRole,
          action: 'MOVEOUT_REQUEST_CREATED',
          entityType: 'MoveOutRequest',
          entityId: moveOut._id.toString(),
          scope: propObjId.toString(),
          after: {
            tenantId: tenantObjId.toString(),
            status: 'submitted',
            requestedExitDate: moveOut.requestedExitDate,
          },
        },
        session
      );

      return this.sanitizeMoveOutRequest(moveOut);
    });
  }

  /**
   * List move-out requests visible within caller's scope (SRS Table 23 GET /api/v1/move-out-requests).
   */
  public static async listMoveOutRequests(
    userContext: UserAuthorizationContext,
    query: MoveOutRequestQueryDto
  ): Promise<MoveOutRequestListResponse> {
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
          requests: [],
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
          requests: [],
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

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [requests, total] = await Promise.all([
      MoveOutRequestModel.find(filter)
        .populate('propertyId', 'name city')
        .populate('tenantId', 'profileSnapshot')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      MoveOutRequestModel.countDocuments(filter),
    ]);

    return {
      requests: requests.map(this.sanitizeMoveOutRequest),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single move-out request by ID (SRS Table 23 GET /api/v1/move-out-requests/:id).
   */
  public static async getMoveOutRequestById(
    userContext: UserAuthorizationContext,
    requestId: string
  ): Promise<SanitizedMoveOutRequest> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new MoveOutRequestNotFoundError();
    }

    const moveOut = await MoveOutRequestModel.findOne({
      _id: new Types.ObjectId(requestId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name city')
      .populate('tenantId', 'profileSnapshot')
      .lean();

    if (!moveOut) {
      throw new MoveOutRequestNotFoundError();
    }

    const propId = (moveOut.propertyId as any)._id || (moveOut.propertyId as any);
    const hasAccess = await this.canAccessProperty(userContext, propId);
    if (!hasAccess) {
      throw new MoveOutRequestNotFoundError(); // Anti-enumeration 404
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenant = await TenantModel.findOne({
        _id: (moveOut.tenantId as any)._id || moveOut.tenantId,
        userId: new Types.ObjectId(userContext.internalUserId),
      }).lean();
      if (!myTenant) {
        throw new MoveOutRequestNotFoundError();
      }
    }

    return this.sanitizeMoveOutRequest(moveOut);
  }

  /**
   * Review / transition move-out request (SRS Table 23 PATCH /api/v1/move-out-requests/:id/review).
   */
  public static async reviewMoveOutRequest(
    userContext: UserAuthorizationContext,
    requestId: string,
    dto: ReviewMoveOutRequestDto
  ): Promise<SanitizedMoveOutRequest> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new MoveOutRequestNotFoundError();
    }

    return withRequiredTransaction(async (session) => {
      const moveOut = await MoveOutRequestModel.findOne({
        _id: new Types.ObjectId(requestId),
        isDeleted: { $ne: true },
      }).session(session);

    if (!moveOut) {
      throw new MoveOutRequestNotFoundError();
    }

    const hasAccess = await this.canAccessProperty(userContext, moveOut.propertyId);
    if (!hasAccess) {
      throw new MoveOutRequestNotFoundError(); // Anti-enumeration 404
    }

    // Terminal states cannot be changed
    if (['completed', 'rejected', 'cancelled'].includes(moveOut.status)) {
      throw new InvalidMoveOutStateError(
        `Move-out request is in terminal state '${moveOut.status}' and cannot be modified.`
      );
    }

    const prevStatus = moveOut.status;

    // Student handling: can only cancel their own submitted/under_review request
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenant = await TenantModel.findOne({
        _id: moveOut.tenantId,
        userId: new Types.ObjectId(userContext.internalUserId),
      }).lean();
      if (!myTenant) {
        throw new MoveOutRequestNotFoundError();
      }
      if (dto.action !== 'cancel') {
        throw new UnauthorizedMoveOutActionError('Residents can only cancel their pending move-out requests.');
      }
      moveOut.status = 'cancelled';
      moveOut.reviewNotes = dto.reviewNotes?.trim() || 'Cancelled by resident';
    } else {
      // Staff / Owner / Admin review actions
      switch (dto.action) {
        case 'approve':
          if (moveOut.status !== 'submitted' && moveOut.status !== 'requested' && moveOut.status !== 'under_review') {
            throw new InvalidMoveOutStateError(
              `Cannot approve request with current status '${moveOut.status}'.`
            );
          }
          moveOut.status = 'approved';
          break;
        case 'reject':
          if (moveOut.status !== 'submitted' && moveOut.status !== 'requested' && moveOut.status !== 'under_review') {
            throw new InvalidMoveOutStateError(
              `Cannot reject request with current status '${moveOut.status}'.`
            );
          }
          moveOut.status = 'rejected';
          break;
        case 'complete':
          if (moveOut.status !== 'approved') {
            throw new InvalidMoveOutStateError(
              `Cannot mark as completed unless request has been approved.`
            );
          }
          moveOut.status = 'completed';
          break;
        case 'cancel':
          moveOut.status = 'cancelled';
          break;
        default:
          throw new InvalidMoveOutStateError(`Unsupported action '${dto.action}'.`);
      }

      moveOut.reviewedBy = new Types.ObjectId(userContext.internalUserId);
      moveOut.reviewedAt = new Date();
      if (dto.reviewNotes) moveOut.reviewNotes = dto.reviewNotes.trim();
      if (dto.settlementRef) moveOut.settlementRef = dto.settlementRef.trim();
    }

    await moveOut.save({ session });

    if (dto.action === 'complete') {
      const now = new Date();
      // 1. Close active/draft agreements
      await AgreementModel.updateMany(
        {
          tenantId: moveOut.tenantId,
          propertyId: moveOut.propertyId,
          status: { $in: ['active', 'draft'] },
          isDeleted: { $ne: true },
        },
        {
          $set: {
            status: 'terminated',
            terminatedAt: now,
            terminationReason: 'Move-out completed',
          },
        },
        { session }
      );

      // 2. End active allocations and release beds
      const activeAllocations = await AllocationModel.find({
        tenantId: moveOut.tenantId,
        propertyId: moveOut.propertyId,
        status: 'active',
        isDeleted: { $ne: true },
      }).session(session);

      for (const alloc of activeAllocations) {
        alloc.status = 'completed';
        alloc.checkOutAt = now;
        await alloc.save({ session });

        if (alloc.bedId) {
          await BedModel.updateOne(
            { _id: alloc.bedId },
            { $set: { status: 'available' }, $unset: { currentAllocationId: 1 } },
            { session }
          );
        }
      }

      // 3. Update tenant status
      await TenantModel.updateOne(
        { _id: moveOut.tenantId },
        { $set: { status: 'moved_out' } },
        { session }
      );
    }

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: `MOVEOUT_REQUEST_${dto.action.toUpperCase()}`,
        entityType: 'MoveOutRequest',
        entityId: moveOut._id.toString(),
        scope: moveOut.propertyId.toString(),
        reason: dto.reviewNotes,
        before: { status: prevStatus },
        after: { status: moveOut.status },
      },
      session
    );

    return this.sanitizeMoveOutRequest(moveOut);
    });
  }
}
