import { Types } from 'mongoose';
import { withRequiredTransaction } from '../../../database/transaction';
import { AuditService } from '../../audit/services/audit.service';
import {
  ManualPaymentModel,
  IManualPayment,
  PaymentStatus,
  PaymentMode,
} from '../../../database/models/finance/ManualPayment';
import {
  PaymentEventModel,
  IPaymentEvent,
} from '../../../database/models/finance/PaymentEvent';
import { InvoiceModel } from '../../../database/models/finance/Invoice';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { UserAuthorizationContext, ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedManualPayment,
  SanitizedPaymentEvent,
  ManualPaymentListResponse,
} from '../types/payment.types';
import {
  RecordManualPaymentDto,
  VerifyPaymentDto,
  ReversePaymentDto,
  PaymentQueryDto,
} from '../validation/payment.validation';

export class PaymentNotFoundError extends Error {
  constructor(message = 'Payment record not found.') {
    super(message);
    this.name = 'PaymentNotFoundError';
  }
}

export class InvalidPaymentStateError extends Error {
  constructor(message = 'Invalid payment state transition.') {
    super(message);
    this.name = 'InvalidPaymentStateError';
  }
}

export class PaymentOverpaymentError extends Error {
  constructor(message = 'Payment amount exceeds invoice outstanding balance.') {
    super(message);
    this.name = 'PaymentOverpaymentError';
  }
}

export class UnauthorizedPaymentActionError extends Error {
  constructor(message = 'You are not authorized to perform this action on payment records.') {
    super(message);
    this.name = 'UnauthorizedPaymentActionError';
  }
}

export class PaymentService {
  /**
   * Helper to format a payment event.
   */
  public static sanitizePaymentEvent(event: IPaymentEvent): SanitizedPaymentEvent {
    return {
      id: event._id.toString(),
      manualPaymentId: event.manualPaymentId.toString(),
      eventType: event.eventType,
      actorId: event.actorId.toString(),
      actorRole: event.actorRole,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      note: event.note,
      occurredAt: event.occurredAt,
    };
  }

  /**
   * Helper to format a payment document into a sanitized DTO.
   */
  public static sanitizePayment(
    payment: IManualPayment,
    events?: IPaymentEvent[],
    invoice?: any
  ): SanitizedManualPayment {
    return {
      id: payment._id.toString(),
      invoiceId: payment.invoiceId.toString(),
      tenantId: payment.tenantId.toString(),
      propertyId: payment.propertyId.toString(),
      amountMinor: payment.amountMinor,
      mode: payment.mode,
      reference: payment.reference,
      proofAssetId: payment.proofAssetId,
      proofUrl: payment.proofUrl,
      status: payment.status,
      verifiedBy: payment.verifiedBy?.toString(),
      verifiedAt: payment.verifiedAt,
      verificationNote: payment.verificationNote,
      rejectionReason: payment.rejectionReason,
      rejectedBy: payment.rejectedBy?.toString(),
      rejectedAt: payment.rejectedAt,
      reversedBy: payment.reversedBy?.toString(),
      reversedAt: payment.reversedAt,
      reversalReason: payment.reversalReason,
      idempotencyKey: payment.idempotencyKey,
      recordedBy: payment.recordedBy.toString(),
      paymentDate: payment.paymentDate,
      notes: payment.notes,
      events: events ? events.map(this.sanitizePaymentEvent) : undefined,
      invoice: invoice
        ? {
            id: invoice._id ? invoice._id.toString() : invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            totalMinor: invoice.totalMinor,
            balanceMinor: invoice.balanceMinor,
            status: invoice.status,
          }
        : undefined,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }

  /**
   * Record manual payment against an invoice (SRS §7.6 POST /api/v1/invoices/:id/payments/manual).
   */
  public static async recordManualPayment(
    userContext: UserAuthorizationContext,
    invoiceId: string,
    dto: RecordManualPaymentDto
  ): Promise<SanitizedManualPayment> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new PaymentNotFoundError('Invoice not found.');
    }

    return withRequiredTransaction(async (session) => {
      const invoice = await InvoiceModel.findOne({
        _id: new Types.ObjectId(invoiceId),
        isDeleted: { $ne: true },
      })
        .populate('propertyId', 'name slug city address ownerId')
        .populate('tenantId', 'userId profileSnapshot status')
        .session(session);

    if (!invoice) {
      throw new PaymentNotFoundError('Invoice not found.');
    }

    // Check scope access to invoice
    const property: any = invoice.propertyId;
    const tenant: any = invoice.tenantId;

    const isStudentTenant = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;
    if (isStudentTenant) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Invoice not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Invoice not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new PaymentNotFoundError('Invoice not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new PaymentNotFoundError('Invoice not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new PaymentNotFoundError('Invoice not found.');
    }

    // Check invoice status
    if (invoice.status === 'draft') {
      throw new InvalidPaymentStateError('Cannot record payment against a draft invoice. Issue the invoice first.');
    }
    if (invoice.status === 'void') {
      throw new InvalidPaymentStateError('Cannot record payment against a void invoice.');
    }
    if (invoice.status === 'paid' && invoice.balanceMinor <= 0) {
      throw new InvalidPaymentStateError('Invoice is already fully paid.');
    }

    // Check overpayment
    if (dto.amountMinor > invoice.balanceMinor) {
      throw new PaymentOverpaymentError(
        `Payment amount (${dto.amountMinor}) exceeds invoice outstanding balance (${invoice.balanceMinor}).`
      );
    }

    // Idempotency check (SRS line 784)
    if (dto.idempotencyKey) {
      const existing = await ManualPaymentModel.findOne({
        idempotencyKey: dto.idempotencyKey,
        recordedBy: new Types.ObjectId(userContext.internalUserId),
      }).session(session);
      if (existing) {
        return this.sanitizePayment(existing.toObject() as IManualPayment, undefined, invoice);
      }
    }

    // Determine initial status:
    // If Student/Tenant submits -> 'submitted'
    // If Owner/Staff records -> 'submitted' (or can be auto-verified if owner explicitly records offline receipt)
    const initialStatus: PaymentStatus = 'submitted';

    const [payment] = await ManualPaymentModel.create(
      [
        {
          invoiceId: invoice._id,
          tenantId: tenant._id,
          propertyId: property._id,
          amountMinor: dto.amountMinor,
          mode: dto.mode,
          reference: dto.reference,
          proofAssetId: dto.proofAssetId,
          proofUrl: dto.proofUrl,
          status: initialStatus,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          notes: dto.notes,
          ...(dto.idempotencyKey ? { idempotencyKey: dto.idempotencyKey } : {}),
          recordedBy: new Types.ObjectId(userContext.internalUserId),
        },
      ],
      { session }
    );

    // Create append-only PaymentEvent
    const [event] = await PaymentEventModel.create(
      [
        {
          manualPaymentId: payment._id,
          eventType: 'submitted',
          actorId: new Types.ObjectId(userContext.internalUserId),
          actorRole: userContext.activeRole,
          fromStatus: undefined,
          toStatus: initialStatus,
          note: dto.notes || 'Payment claim submitted.',
          occurredAt: new Date(),
        },
      ],
      { session }
    );

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'PAYMENT_SUBMITTED',
        entityType: 'ManualPayment',
        entityId: payment._id.toString(),
        scope: property._id.toString(),
        after: {
          invoiceId: invoice._id.toString(),
          amountMinor: payment.amountMinor,
          mode: payment.mode,
          status: payment.status,
        },
      },
      session
    );

    return this.sanitizePayment(payment.toObject() as IManualPayment, [event.toObject() as IPaymentEvent], invoice);
    });
  }

  /**
   * Verify or reject manual payment claim (SRS §7.6 POST /api/v1/manual-payments/:id/verify).
   */
  public static async verifyPayment(
    userContext: UserAuthorizationContext,
    paymentId: string,
    dto: VerifyPaymentDto
  ): Promise<SanitizedManualPayment> {
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    // Privilege check: Student/Tenant cannot verify payments
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedPaymentActionError('Students/Tenants are not permitted to verify payments.');
    }

    return withRequiredTransaction(async (session) => {
      const payment = await ManualPaymentModel.findById(paymentId)
        .populate('propertyId', 'name slug city address ownerId')
        .populate('tenantId', 'userId profileSnapshot status')
        .session(session);

    if (!payment) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    const property: any = payment.propertyId;

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    // Check status
    if (payment.status !== 'submitted' && payment.status !== 'pending') {
      throw new InvalidPaymentStateError(
        `Cannot verify payment in '${payment.status}' status. Only submitted or pending payments can be verified or rejected.`
      );
    }

    const fromStatus = payment.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);

    if (dto.action === 'verify') {
      // Load invoice to update balance atomically
      const invoice = await InvoiceModel.findById(payment.invoiceId).session(session);
      if (!invoice) {
        throw new Error('Associated invoice not found.');
      }

      if (payment.amountMinor > invoice.balanceMinor) {
        throw new PaymentOverpaymentError(
          `Cannot verify payment: payment amount (${payment.amountMinor}) exceeds remaining invoice balance (${invoice.balanceMinor}).`
        );
      }

      payment.status = 'verified';
      payment.verifiedBy = actorId;
      payment.verifiedAt = new Date();
      payment.verificationNote = dto.verificationNote;
      await payment.save({ session });

      // Update invoice balance and status
      const prevInvoiceBalance = invoice.balanceMinor;
      const prevInvoiceStatus = invoice.status;
      invoice.balanceMinor = Math.max(0, invoice.balanceMinor - payment.amountMinor);
      if (invoice.balanceMinor === 0) {
        invoice.status = 'paid';
        invoice.paidAt = new Date();
      } else {
        invoice.status = 'partially_paid';
      }
      invoice.updatedBy = actorId;
      await invoice.save({ session });

      const [event] = await PaymentEventModel.create(
        [
          {
            manualPaymentId: payment._id,
            eventType: 'verified',
            actorId,
            actorRole: userContext.activeRole,
            fromStatus,
            toStatus: 'verified',
            note: dto.verificationNote || 'Payment manually verified.',
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      await AuditService.logEvent(
        {
          actorId: userContext.internalUserId,
          activeRole: userContext.activeRole,
          action: 'PAYMENT_VERIFIED',
          entityType: 'ManualPayment',
          entityId: payment._id.toString(),
          scope: property._id.toString(),
          reason: dto.verificationNote,
          before: {
            status: fromStatus,
            invoiceBalanceMinor: prevInvoiceBalance,
            invoiceStatus: prevInvoiceStatus,
          },
          after: {
            status: 'verified',
            invoiceBalanceMinor: invoice.balanceMinor,
            invoiceStatus: invoice.status,
          },
        },
        session
      );

      return this.sanitizePayment(payment.toObject() as IManualPayment, [event.toObject() as IPaymentEvent], invoice);
    } else {
      // Reject claim
      payment.status = 'rejected';
      payment.rejectedBy = actorId;
      payment.rejectedAt = new Date();
      payment.rejectionReason = dto.rejectionReason;
      await payment.save({ session });

      const [event] = await PaymentEventModel.create(
        [
          {
            manualPaymentId: payment._id,
            eventType: 'rejected',
            actorId,
            actorRole: userContext.activeRole,
            fromStatus,
            toStatus: 'rejected',
            note: dto.rejectionReason || 'Payment rejected.',
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      await AuditService.logEvent(
        {
          actorId: userContext.internalUserId,
          activeRole: userContext.activeRole,
          action: 'PAYMENT_REJECTED',
          entityType: 'ManualPayment',
          entityId: payment._id.toString(),
          scope: property._id.toString(),
          reason: dto.rejectionReason,
          before: { status: fromStatus },
          after: { status: 'rejected' },
        },
        session
      );

      return this.sanitizePayment(payment.toObject() as IManualPayment, [event.toObject() as IPaymentEvent]);
    }
    });
  }

  /**
   * Reverse verified payment (SRS lines 279-280 & §3.3: verified corrections use reversal, not deletion).
   */
  public static async reversePayment(
    userContext: UserAuthorizationContext,
    paymentId: string,
    dto: ReversePaymentDto
  ): Promise<SanitizedManualPayment> {
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedPaymentActionError('Students/Tenants are not permitted to reverse payments.');
    }

    return withRequiredTransaction(async (session) => {
      const payment = await ManualPaymentModel.findById(paymentId)
        .populate('propertyId', 'name slug city address ownerId')
        .session(session);

    if (!payment) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    const property: any = payment.propertyId;

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedPaymentActionError('Only Owners and Admins are permitted to reverse payments.');
    }

    if (payment.status !== 'verified') {
      throw new InvalidPaymentStateError(
        `Cannot reverse payment in '${payment.status}' status. Only verified payments can be reversed.`
      );
    }

    const fromStatus = payment.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);

    // Revert invoice balance credit
    const invoice = await InvoiceModel.findById(payment.invoiceId).session(session);
    if (!invoice) {
      throw new Error('Associated invoice not found.');
    }

    const prevInvoiceBalance = invoice.balanceMinor;
    const prevInvoiceStatus = invoice.status;

    payment.status = 'reversed';
    payment.reversedBy = actorId;
    payment.reversedAt = new Date();
    payment.reversalReason = dto.reversalReason;
    await payment.save({ session });

    invoice.balanceMinor += payment.amountMinor;
    if (invoice.balanceMinor === invoice.totalMinor) {
      invoice.status = 'issued';
    } else {
      invoice.status = 'partially_paid';
    }
    invoice.updatedBy = actorId;
    await invoice.save({ session });

    const [event] = await PaymentEventModel.create(
      [
        {
          manualPaymentId: payment._id,
          eventType: 'reversed',
          actorId,
          actorRole: userContext.activeRole,
          fromStatus,
          toStatus: 'reversed',
          note: dto.reversalReason,
          occurredAt: new Date(),
        },
      ],
      { session }
    );

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'PAYMENT_REVERSED',
        entityType: 'ManualPayment',
        entityId: payment._id.toString(),
        scope: property._id.toString(),
        reason: dto.reversalReason,
        before: {
          status: fromStatus,
          invoiceBalanceMinor: prevInvoiceBalance,
          invoiceStatus: prevInvoiceStatus,
        },
        after: {
          status: 'reversed',
          invoiceBalanceMinor: invoice.balanceMinor,
          invoiceStatus: invoice.status,
        },
      },
      session
    );

    return this.sanitizePayment(payment.toObject() as IManualPayment, [event.toObject() as IPaymentEvent], invoice);
    });
  }

  /**
   * List manual payment records visible within scope (SRS §7.6 GET /api/v1/payments).
   */
  public static async listPayments(
    userContext: UserAuthorizationContext,
    query: PaymentQueryDto
  ): Promise<ManualPaymentListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};

    if (query.status) {
      filter.status = query.status;
    }
    if (query.mode) {
      filter.mode = query.mode;
    }
    if (query.invoiceId) {
      filter.invoiceId = new Types.ObjectId(query.invoiceId);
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
      if (tenantIds.length === 0) {
        return {
          payments: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }

      if (query.tenantId) {
        const requestedId = new Types.ObjectId(query.tenantId);
        if (!tenantIds.some((id) => id.equals(requestedId))) {
          return {
            payments: [],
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
            payments: [],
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
            payments: [],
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
            payments: [],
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
        payments: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const [docs, total] = await Promise.all([
      ManualPaymentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('invoiceId', 'invoiceNumber totalMinor balanceMinor status')
        .lean(),
      ManualPaymentModel.countDocuments(filter),
    ]);

    const payments = docs.map((doc: any) =>
      this.sanitizePayment(doc as IManualPayment, undefined, doc.invoiceId)
    );

    return {
      payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single payment detail with event history (SRS §7.6 GET /api/v1/payments/:id).
   */
  public static async getPaymentById(
    userContext: UserAuthorizationContext,
    paymentId: string
  ): Promise<SanitizedManualPayment> {
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    const payment = await ManualPaymentModel.findById(paymentId)
      .populate('propertyId', 'name slug city address ownerId')
      .populate('tenantId', 'userId profileSnapshot status')
      .populate('invoiceId', 'invoiceNumber totalMinor balanceMinor status');

    if (!payment) {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    // Verify scope
    const property: any = payment.propertyId;
    const tenant: any = payment.tenantId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new PaymentNotFoundError('Payment record not found.');
      }
    } else {
      throw new PaymentNotFoundError('Payment record not found.');
    }

    // Fetch payment events history
    const events = await PaymentEventModel.find({
      manualPaymentId: payment._id,
    })
      .sort({ occurredAt: -1 })
      .lean();

    return this.sanitizePayment(
      payment.toObject() as IManualPayment,
      events as IPaymentEvent[],
      payment.invoiceId
    );
  }
}
