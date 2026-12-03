import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import { withRequiredTransaction } from '../../../database/transaction';
import { AuditService } from '../../audit/services/audit.service';

import {
  InvoiceModel,
  IInvoice,
  InvoiceStatus,
} from '../../../database/models/finance/Invoice';
import { ManualPaymentModel } from '../../../database/models/finance/ManualPayment';
import { PropertyModel } from '../../../database/models/properties/Property';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { AgreementModel } from '../../../database/models/tenants/Agreement';
import { UserAuthorizationContext } from '../../../authorization/types';
import { ROLE_KEYS } from '../../../authorization/types';
import {
  SanitizedInvoice,
  InvoiceListResponse,
} from '../types/invoice.types';
import {
  CreateInvoiceDto,
  UpdateInvoiceDto,
  VoidInvoiceDto,
  InvoiceQueryDto,
} from '../validation/invoice.validation';

export class InvoiceNotFoundError extends Error {
  constructor(message = 'Invoice not found.') {
    super(message);
    this.name = 'InvoiceNotFoundError';
  }
}

export class IneligibleInvoiceTenantError extends Error {
  constructor(message = 'Tenant does not exist or does not belong to the target property.') {
    super(message);
    this.name = 'IneligibleInvoiceTenantError';
  }
}

export class InvalidInvoiceStateError extends Error {
  constructor(message = 'Invalid invoice state transition.') {
    super(message);
    this.name = 'InvalidInvoiceStateError';
  }
}

export class UnauthorizedInvoiceAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this invoice.') {
    super(message);
    this.name = 'UnauthorizedInvoiceAccessError';
  }
}

export class InvoiceService {
  /**
   * Helper to format an invoice into a sanitized DTO.
   */
  public static sanitizeInvoice(
    invoice: IInvoice,
    property?: any,
    tenant?: any
  ): SanitizedInvoice {
    return {
      id: invoice._id.toString(),
      tenantId: invoice.tenantId.toString(),
      propertyId: invoice.propertyId.toString(),
      allocationId: invoice.allocationId?.toString(),
      agreementId: invoice.agreementId?.toString(),
      invoiceNumber: invoice.invoiceNumber,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      dueDate: invoice.dueDate,
      lineItems: (invoice.lineItems || []).map((li) => ({
        description: li.description,
        amountMinor: li.amountMinor,
        category: li.category,
      })),
      totalMinor: invoice.totalMinor,
      balanceMinor: invoice.balanceMinor,
      status: invoice.status,
      notes: invoice.notes,
      issuedAt: invoice.issuedAt,
      paidAt: invoice.paidAt,
      voidedAt: invoice.voidedAt,
      voidReason: invoice.voidReason,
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
            fullName: tenant.profileSnapshot?.fullName || 'Tenant',
            email: tenant.profileSnapshot?.email || '',
            phone: tenant.profileSnapshot?.phone,
            status: tenant.status,
          }
        : undefined,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    };
  }

  /**
   * Generate an authoritative unique invoice number.
   * Format: INV-YYYYMM-XXXX (SRS §9.2 invoices.invoiceNumber unique)
   * Collision resistant with crypto random bytes, timestamp millis, and sequence entropy.
   */
  public static generateInvoiceNumber(): string {
    const now = new Date();
    const yearMonth = now.toISOString().slice(0, 7).replace('-', '');
    const randomHex = randomBytes(4).toString('hex').toUpperCase();
    const timestampMillis = Date.now().toString().slice(-4);
    return `INV-${yearMonth}-${timestampMillis}-${randomHex}`;
  }


  /**
   * Create rent invoice (Owner/staff grant; SRS Table 23, Table 26).
   */
  public static async createInvoice(
    userContext: UserAuthorizationContext,
    dto: CreateInvoiceDto
  ): Promise<SanitizedInvoice> {
    if (!Types.ObjectId.isValid(dto.tenantId) || !Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Tenant ID or Property ID format.');
    }

    const tenantObjId = new Types.ObjectId(dto.tenantId);
    const propObjId = new Types.ObjectId(dto.propertyId);

    return withRequiredTransaction(async (session) => {
      // 1. Verify property existence and scope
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
        throw new UnauthorizedInvoiceAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedInvoiceAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedInvoiceAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedInvoiceAccessError('Insufficient role to create invoice records.');
    }

    // 2. Verify tenant exists and belongs to this property
    const tenant = await TenantModel.findOne({
      _id: tenantObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!tenant || !tenant.propertyId.equals(propObjId)) {
      throw new IneligibleInvoiceTenantError('Tenant does not exist or does not belong to this property.');
    }

    // 3. Optional Allocation and Agreement validation
    let allocObjId: Types.ObjectId | undefined;
    if (dto.allocationId) {
      if (!Types.ObjectId.isValid(dto.allocationId)) {
        throw new Error('Invalid Allocation ID format.');
      }
      allocObjId = new Types.ObjectId(dto.allocationId);
      const allocation = await AllocationModel.findOne({
        _id: allocObjId,
        tenantId: tenantObjId,
        propertyId: propObjId,
      }).lean();
      if (!allocation) {
        throw new Error('Allocation does not match this tenant and property.');
      }
    }

    let agreeObjId: Types.ObjectId | undefined;
    if (dto.agreementId) {
      if (!Types.ObjectId.isValid(dto.agreementId)) {
        throw new Error('Invalid Agreement ID format.');
      }
      agreeObjId = new Types.ObjectId(dto.agreementId);
      const agreement = await AgreementModel.findOne({
        _id: agreeObjId,
        tenantId: tenantObjId,
        propertyId: propObjId,
      }).lean();
      if (!agreement) {
        throw new Error('Agreement does not match this tenant and property.');
      }
    }

    // 4. Compute total minor from line items
    const totalMinor = dto.lineItems.reduce((acc, item) => acc + item.amountMinor, 0);
    const balanceMinor = totalMinor;

    const invoiceStatus: InvoiceStatus = dto.status || 'draft';

    // Retry loop on rare collision (up to 3 attempts)
    let invoiceDoc: any = null;
    let attempts = 0;
    while (!invoiceDoc && attempts < 3) {
      attempts++;
      const invoiceNumber = this.generateInvoiceNumber();
      try {
        const [created] = await InvoiceModel.create(
          [
            {
              tenantId: tenantObjId,
              propertyId: propObjId,
              allocationId: allocObjId,
              agreementId: agreeObjId,
              invoiceNumber,
              periodStart: new Date(dto.periodStart),
              periodEnd: new Date(dto.periodEnd),
              dueDate: new Date(dto.dueDate),
              lineItems: dto.lineItems,
              totalMinor,
              balanceMinor,
              status: invoiceStatus,
              notes: dto.notes,
              issuedAt: invoiceStatus === 'issued' ? new Date() : undefined,
              createdBy: new Types.ObjectId(userContext.internalUserId),
              isDeleted: false,
            },
          ],
          { session }
        );
        invoiceDoc = created;
      } catch (err: any) {
        if ((err.code === 11000 || err.name === 'MongoServerError') && attempts < 3) {
          console.warn(`[InvoiceService] Collision on invoiceNumber "${invoiceNumber}". Retrying generation (attempt ${attempts + 1})...`);
          continue;
        }
        throw err;
      }
    }

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'INVOICE_CREATED',
        entityType: 'Invoice',
        entityId: invoiceDoc._id.toString(),
        scope: propObjId.toString(),
        after: {
          invoiceNumber: invoiceDoc.invoiceNumber,
          tenantId: tenantObjId.toString(),
          totalMinor: invoiceDoc.totalMinor,
          balanceMinor: invoiceDoc.balanceMinor,
          status: invoiceDoc.status,
        },
      },
      session
    );

    return this.sanitizeInvoice(invoiceDoc.toObject() as IInvoice, property, tenant);
    });

  }

  /**
   * List invoices visible within caller's authorized scope (SRS Table 23).
   */
  public static async listInvoices(
    userContext: UserAuthorizationContext,
    query: InvoiceQueryDto
  ): Promise<InvoiceListResponse> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.dueDate) {
      filter.dueDate = { $lte: new Date(query.dueDate) };
    }

    // Role-based scope filters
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
          invoices: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        };
      }

      if (query.tenantId) {
        const requestedId = new Types.ObjectId(query.tenantId);
        if (!tenantIds.some((id) => id.equals(requestedId))) {
          return {
            invoices: [],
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
            invoices: [],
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
            invoices: [],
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
            invoices: [],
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
        invoices: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    // Automatically flag overdue invoices: if status in ['issued', 'partially_paid'] and dueDate < now
    try {
      await InvoiceModel.updateMany(
        {
          status: { $in: ['issued', 'partially_paid'] },
          dueDate: { $lt: new Date() },
          isDeleted: { $ne: true },
        },
        { status: 'overdue' }
      );
    } catch {
      // Non-fatal if batch update fails
    }

    const [docs, total] = await Promise.all([
      InvoiceModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('propertyId', 'name slug city address')
        .populate('tenantId', 'profileSnapshot status')
        .lean(),
      InvoiceModel.countDocuments(filter),
    ]);

    const invoices = docs.map((doc: any) =>
      this.sanitizeInvoice(doc as IInvoice, doc.propertyId, doc.tenantId)
    );

    return {
      invoices,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get invoice detail by ID with anti-probing 404 (SRS §5.3).
   */
  public static async getInvoiceById(
    userContext: UserAuthorizationContext,
    invoiceId: string
  ): Promise<SanitizedInvoice> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    const invoice = await InvoiceModel.findOne({
      _id: new Types.ObjectId(invoiceId),
      isDeleted: { $ne: true },
    })
      .populate('propertyId', 'name slug city address ownerId')
      .populate('tenantId', 'userId profileSnapshot status')
      .lean();

    if (!invoice) {
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    // Verify scope access
    await this.validateInvoiceScope(userContext, invoice);

    return this.sanitizeInvoice(invoice as IInvoice, invoice.propertyId, invoice.tenantId);
  }

  /**
   * Update draft invoice (SRS line 350: do not overwrite issued invoice history).
   */
  public static async updateDraftInvoice(
    userContext: UserAuthorizationContext,
    invoiceId: string,
    dto: UpdateInvoiceDto
  ): Promise<SanitizedInvoice> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new InvoiceNotFoundError('Invoice not found.');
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
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    await this.validateInvoiceScope(userContext, invoice.toObject());

    if (invoice.status !== 'draft') {
      throw new InvalidInvoiceStateError('Only draft invoices can be modified.');
    }

    if (dto.lineItems) {
      invoice.lineItems = dto.lineItems as any;
      const total = dto.lineItems.reduce((acc, item) => acc + item.amountMinor, 0);
      invoice.totalMinor = total;
      invoice.balanceMinor = total;
    }

    if (dto.periodStart) {
      invoice.periodStart = new Date(dto.periodStart);
    }

    if (dto.periodEnd) {
      invoice.periodEnd = new Date(dto.periodEnd);
    }

    if (dto.dueDate) {
      invoice.dueDate = new Date(dto.dueDate);
    }

    if (dto.notes !== undefined) {
      invoice.notes = dto.notes;
    }

    invoice.updatedBy = new Types.ObjectId(userContext.internalUserId);
    await invoice.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'INVOICE_DRAFT_UPDATED',
        entityType: 'Invoice',
        entityId: invoice._id.toString(),
        scope: (invoice.propertyId as any)?._id?.toString() || invoice.propertyId.toString(),
        after: {
          status: invoice.status,
          totalMinor: invoice.totalMinor,
          balanceMinor: invoice.balanceMinor,
        },
      },
      session
    );

    return this.sanitizeInvoice(invoice.toObject() as IInvoice, invoice.propertyId, invoice.tenantId);
    });
  }

  /**
   * Issue draft invoice (transition draft -> issued).
   */
  public static async issueInvoice(
    userContext: UserAuthorizationContext,
    invoiceId: string
  ): Promise<SanitizedInvoice> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new InvoiceNotFoundError('Invoice not found.');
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
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    await this.validateInvoiceScope(userContext, invoice.toObject());

    if (invoice.status !== 'draft') {
      throw new InvalidInvoiceStateError('Invoice is not in draft status.');
    }

    invoice.status = 'issued';
    invoice.issuedAt = new Date();
    invoice.updatedBy = new Types.ObjectId(userContext.internalUserId);
    await invoice.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'INVOICE_ISSUED',
        entityType: 'Invoice',
        entityId: invoice._id.toString(),
        scope: (invoice.propertyId as any)?._id?.toString() || invoice.propertyId.toString(),
        before: { status: 'draft' },
        after: {
          status: 'issued',
          issuedAt: invoice.issuedAt,
          totalMinor: invoice.totalMinor,
          balanceMinor: invoice.balanceMinor,
        },
      },
      session
    );

    return this.sanitizeInvoice(invoice.toObject() as IInvoice, invoice.propertyId, invoice.tenantId);
    });
  }

  /**
   * Void invoice (SRS line 350: draft/issued -> void).
   */
  public static async voidInvoice(
    userContext: UserAuthorizationContext,
    invoiceId: string,
    dto: VoidInvoiceDto
  ): Promise<SanitizedInvoice> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new InvoiceNotFoundError('Invoice not found.');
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
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    await this.validateInvoiceScope(userContext, invoice.toObject());

    if (invoice.status === 'void') {
      throw new InvalidInvoiceStateError('Invoice is already void.');
    }

    if (invoice.status === 'paid') {
      throw new InvalidInvoiceStateError('Cannot void a fully paid invoice.');
    }

    // Check if there are active verified payments
    const verifiedPayment = await ManualPaymentModel.findOne({
      invoiceId: invoice._id,
      status: 'verified',
    }).session(session);

    if (verifiedPayment) {
      throw new InvalidInvoiceStateError(
        'Cannot void an invoice that has verified payments. Reverse all verified payments first.'
      );
    }

    const prevStatus = invoice.status;
    invoice.status = 'void';
    invoice.voidedAt = new Date();
    invoice.voidReason = dto.voidReason;
    invoice.updatedBy = new Types.ObjectId(userContext.internalUserId);
    await invoice.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'INVOICE_VOIDED',
        entityType: 'Invoice',
        entityId: invoice._id.toString(),
        scope: (invoice.propertyId as any)?._id?.toString() || invoice.propertyId.toString(),
        reason: dto.voidReason,
        before: { status: prevStatus },
        after: {
          status: 'void',
          voidedAt: invoice.voidedAt,
          totalMinor: invoice.totalMinor,
          balanceMinor: invoice.balanceMinor,
        },
      },
      session
    );

    return this.sanitizeInvoice(invoice.toObject() as IInvoice, invoice.propertyId, invoice.tenantId);
    });
  }

  /**
   * Internal scope validator. Throws anti-probing 404 if outside authorized scope.
   */
  public static async validateInvoiceScope(
    userContext: UserAuthorizationContext,
    invoice: any
  ): Promise<void> {
    const property = invoice.propertyId;
    const tenant = invoice.tenantId;

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return;
    }

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (tenant?.userId && tenant.userId.toString() === userContext.internalUserId) {
        return;
      }
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const ownerId = property?.ownerId ? property.ownerId.toString() : null;
      if (ownerId === userContext.internalUserId) {
        return;
      }
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (property?.city && assignedCities.includes(property.city)) {
        return;
      }
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      const propId = property?._id ? property._id.toString() : property?.toString();
      if (propId && assignedPropIds.includes(propId)) {
        return;
      }
      throw new InvoiceNotFoundError('Invoice not found.');
    }

    throw new InvoiceNotFoundError('Invoice not found.');
  }
}
