import { Types } from 'mongoose';
import { withRequiredTransaction } from '../../../database/transaction';
import { AuditService } from '../../audit/services/audit.service';
import {
  DepositModel,
  IDeposit,
  DepositStatus,
  IDepositDeduction,
} from '../../../database/models/finance/Deposit';
import {
  DepositEventModel,
  IDepositEvent,
} from '../../../database/models/finance/DepositEvent';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedDeposit,
  SanitizedDepositEvent,
  SanitizedDepositDeduction,
  DepositListResponse,
} from '../types/deposit.types';
import {
  CreateDepositDto,
  RecordDepositSettlementDto,
  DepositQueryDto,
} from '../validation/deposit.validation';

export class DepositNotFoundError extends Error {
  constructor(message = 'Deposit record not found.') {
    super(message);
    this.name = 'DepositNotFoundError';
  }
}

export class InvalidDepositStateError extends Error {
  constructor(message = 'Invalid deposit state transition.') {
    super(message);
    this.name = 'InvalidDepositStateError';
  }
}

export class DepositDeductionExceededError extends Error {
  constructor(message = 'Total deductions cannot exceed the initial deposit amount.') {
    super(message);
    this.name = 'DepositDeductionExceededError';
  }
}

export class UnauthorizedDepositActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on deposit records.') {
    super(message);
    this.name = 'UnauthorizedDepositActionError';
  }
}

export class DepositService {
  /**
   * Helper to format a deposit deduction.
   */
  public static sanitizeDeduction(deduction: IDepositDeduction): SanitizedDepositDeduction {
    return {
      deductionId: deduction.deductionId,
      reason: deduction.reason,
      amountMinor: deduction.amountMinor,
      evidenceAssetId: deduction.evidenceAssetId,
      deductedAt: deduction.deductedAt,
      recordedBy: deduction.recordedBy.toString(),
    };
  }

  /**
   * Helper to format a deposit event.
   */
  public static sanitizeDepositEvent(event: IDepositEvent): SanitizedDepositEvent {
    return {
      id: event._id.toString(),
      depositId: event.depositId.toString(),
      eventType: event.eventType,
      actorId: event.actorId.toString(),
      actorRole: event.actorRole,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      amountMinor: event.amountMinor,
      note: event.note,
      occurredAt: event.occurredAt,
    };
  }

  /**
   * Helper to format a deposit document into a sanitized DTO.
   */
  public static sanitizeDeposit(
    deposit: IDeposit,
    events?: IDepositEvent[]
  ): SanitizedDeposit {
    return {
      id: deposit._id.toString(),
      tenantId: deposit.tenantId.toString(),
      propertyId: deposit.propertyId.toString(),
      allocationId: deposit.allocationId?.toString(),
      agreementId: deposit.agreementId?.toString(),
      bookingId: deposit.bookingId?.toString(),
      amountMinor: deposit.amountMinor,
      status: deposit.status,
      deductions: (deposit.deductions || []).map(this.sanitizeDeduction),
      totalDeductionsMinor: deposit.totalDeductionsMinor,
      refundedAmountMinor: deposit.refundedAmountMinor,
      settlementDate: deposit.settlementDate,
      settlementNotes: deposit.settlementNotes,
      settledBy: deposit.settledBy?.toString(),
      evidenceRefs: deposit.evidenceRefs || [],
      events: events ? events.map(this.sanitizeDepositEvent) : undefined,
      createdAt: deposit.createdAt,
      updatedAt: deposit.updatedAt,
    };
  }

  /**
   * Create security deposit record (SRS §7.6 POST /api/v1/deposits).
   */
  public static async createDeposit(
    userContext: UserAuthorizationContext,
    dto: CreateDepositDto
  ): Promise<SanitizedDeposit> {
    if (!Types.ObjectId.isValid(dto.tenantId) || !Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Tenant ID or Property ID format.');
    }

    const tenantObjId = new Types.ObjectId(dto.tenantId);
    const propObjId = new Types.ObjectId(dto.propertyId);

    return withRequiredTransaction(async (session) => {
      // Verify property and scope
      const property = await PropertyModel.findOne({
        _id: propObjId,
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

    if (!property) {
      throw new Error('Property not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedDepositActionError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedDepositActionError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedDepositActionError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedDepositActionError('Insufficient role to create deposit records.');
    }

    // Verify tenant
    const tenant = await TenantModel.findOne({
      _id: tenantObjId,
      isDeleted: { $ne: true },
    })
      .session(session)
      .lean();

    if (!tenant || !tenant.propertyId.equals(propObjId)) {
      throw new Error('Tenant does not exist or does not belong to this property.');
    }

    const [deposit] = await DepositModel.create(
      [
        {
          tenantId: tenantObjId,
          propertyId: propObjId,
          allocationId: dto.allocationId ? new Types.ObjectId(dto.allocationId) : undefined,
          agreementId: dto.agreementId ? new Types.ObjectId(dto.agreementId) : undefined,
          bookingId: dto.bookingId ? new Types.ObjectId(dto.bookingId) : undefined,
          amountMinor: dto.amountMinor,
          status: 'held',
          deductions: [],
          totalDeductionsMinor: 0,
          refundedAmountMinor: 0,
          evidenceRefs: [],
          isDeleted: false,
        },
      ],
      { session }
    );

    const [event] = await DepositEventModel.create(
      [
        {
          depositId: deposit._id,
          eventType: 'created',
          actorId: new Types.ObjectId(userContext.internalUserId),
          actorRole: userContext.activeRole,
          fromStatus: undefined,
          toStatus: 'held',
          amountMinor: dto.amountMinor,
          note: dto.notes || 'Security deposit recorded as held.',
          occurredAt: new Date(),
        },
      ],
      { session }
    );

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'DEPOSIT_CREATED',
        entityType: 'Deposit',
        entityId: deposit._id.toString(),
        scope: propObjId.toString(),
        after: {
          tenantId: tenantObjId.toString(),
          amountMinor: deposit.amountMinor,
          status: deposit.status,
        },
      },
      session
    );

    return this.sanitizeDeposit(deposit.toObject() as IDeposit, [event.toObject() as IDepositEvent]);
    });
  }

  /**
   * Record deduction/settlement (SRS §7.6 POST /api/v1/deposits/:id/settlement).
   */
  public static async recordSettlement(
    userContext: UserAuthorizationContext,
    depositId: string,
    dto: RecordDepositSettlementDto
  ): Promise<SanitizedDeposit> {
    if (!Types.ObjectId.isValid(depositId)) {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedDepositActionError('Students/Tenants are not permitted to settle deposits.');
    }

    return withRequiredTransaction(async (session) => {
      const deposit = await DepositModel.findById(depositId)
        .populate('propertyId', 'name slug city address ownerId')
        .session(session);

    if (!deposit) {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    const property: any = deposit.propertyId;

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    if (deposit.status !== 'held') {
      throw new InvalidDepositStateError(
        `Cannot settle deposit in '${deposit.status}' status. Only deposits currently held can be settled.`
      );
    }

    const actorId = new Types.ObjectId(userContext.internalUserId);
    const deductionsList: IDepositDeduction[] = [];
    let deductionsSum = 0;

    if (dto.deductions && dto.deductions.length > 0) {
      for (let i = 0; i < dto.deductions.length; i++) {
        const item = dto.deductions[i];
        deductionsSum += item.amountMinor;
        deductionsList.push({
          deductionId: `DED-${Date.now()}-${i + 1}`,
          reason: item.reason,
          amountMinor: item.amountMinor,
          evidenceAssetId: item.evidenceAssetId,
          deductedAt: new Date(),
          recordedBy: actorId,
        });
      }
    }

    if (deductionsSum > deposit.amountMinor) {
      throw new DepositDeductionExceededError(
        `Total deductions (${deductionsSum}) exceed deposit amount (${deposit.amountMinor}).`
      );
    }

    const refundedAmountMinor = deposit.amountMinor - deductionsSum;
    let finalStatus: DepositStatus;

    if (deductionsSum === deposit.amountMinor) {
      finalStatus = 'forfeited';
    } else if (deductionsSum > 0) {
      finalStatus = 'partially_refunded';
    } else {
      finalStatus = 'refunded';
    }

    deposit.deductions = deductionsList;
    deposit.totalDeductionsMinor = deductionsSum;
    deposit.refundedAmountMinor = refundedAmountMinor;
    deposit.status = finalStatus;
    deposit.settlementDate = new Date();
    deposit.settlementNotes = dto.settlementNotes;
    deposit.settledBy = actorId;
    await deposit.save({ session });

    const [event] = await DepositEventModel.create(
      [
        {
          depositId: deposit._id,
          eventType: 'settled',
          actorId,
          actorRole: userContext.activeRole,
          fromStatus: 'held',
          toStatus: finalStatus,
          amountMinor: refundedAmountMinor,
          note: dto.settlementNotes || `Deposit settled. Status: ${finalStatus}. Refunded: ${refundedAmountMinor}`,
          occurredAt: new Date(),
        },
      ],
      { session }
    );

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'DEPOSIT_SETTLED',
        entityType: 'Deposit',
        entityId: deposit._id.toString(),
        scope: property._id.toString(),
        reason: dto.settlementNotes,
        before: {
          status: 'held',
          totalDeductionsMinor: 0,
          refundedAmountMinor: 0,
        },
        after: {
          status: finalStatus,
          totalDeductionsMinor: deductionsSum,
          refundedAmountMinor,
        },
      },
      session
    );

    return this.sanitizeDeposit(deposit.toObject() as IDeposit, [event.toObject() as IDepositEvent]);
    });
  }

  /**
   * List deposits visible within caller's authorized scope (SRS §7.6 GET /api/v1/deposits).
   */
  public static async listDeposits(
    userContext: UserAuthorizationContext,
    query: DepositQueryDto
  ): Promise<DepositListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (query.status) {
      filter.status = query.status;
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const myTenants = await TenantModel.find({
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const tenantIds = myTenants.map((t) => t._id);
      if (tenantIds.length === 0) {
        return {
          deposits: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }

      if (query.tenantId) {
        const requestedId = new Types.ObjectId(query.tenantId);
        if (!tenantIds.some((id) => id.equals(requestedId))) {
          return {
            deposits: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          };
        }
        filter.tenantId = requestedId;
      } else {
        filter.tenantId = { $in: tenantIds };
      }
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
            deposits: [],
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
            deposits: [],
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
            deposits: [],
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
        deposits: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const [docs, total] = await Promise.all([
      DepositModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DepositModel.countDocuments(filter),
    ]);

    const deposits = docs.map((doc: any) => this.sanitizeDeposit(doc as IDeposit));

    return {
      deposits,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get deposit detail with event history (anti-probing 404).
   */
  public static async getDepositById(
    userContext: UserAuthorizationContext,
    depositId: string
  ): Promise<SanitizedDeposit> {
    if (!Types.ObjectId.isValid(depositId)) {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    const deposit = await DepositModel.findById(depositId)
      .populate('propertyId', 'name slug city address ownerId')
      .populate('tenantId', 'userId profileSnapshot status');

    if (!deposit) {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    const property: any = deposit.propertyId;
    const tenant: any = deposit.tenantId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new DepositNotFoundError('Deposit record not found.');
      }
    } else {
      throw new DepositNotFoundError('Deposit record not found.');
    }

    const events = await DepositEventModel.find({
      depositId: deposit._id,
    })
      .sort({ occurredAt: -1 })
      .lean();

    return this.sanitizeDeposit(deposit.toObject() as IDeposit, events as IDepositEvent[]);
  }
}
