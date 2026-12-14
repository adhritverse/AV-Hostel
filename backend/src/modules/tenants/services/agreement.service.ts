import { Types } from 'mongoose';
import { withRequiredTransaction } from '../../../database/transaction';
import { AuditService } from '../../audit/services/audit.service';
import { AgreementModel, IAgreement, AgreementStatus } from '../../../database/models/tenants/Agreement';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { PropertyModel } from '../../../database/models/properties/Property';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  generateUploadSignature,
  getProtectedAssetUrl,
  UploadSignatureResult,
} from '../../../services/cloudinary.service';
import { CloudinaryLifecycleService } from '../../../services/cloudinary-lifecycle.service';
import {
  SanitizedAgreement,
  AgreementListResult,
  AgreementDocumentAccessResult,
} from '../types/agreement.types';
import {
  CreateAgreementDto,
  UpdateAgreementDto,
  TerminateAgreementDto,
  AttachAgreementDocumentDto,
  AgreementQueryDto,
} from '../validation/agreement.validation';

export class AgreementNotFoundError extends Error {
  constructor(message = 'Agreement not found.') {
    super(message);
    this.name = 'AgreementNotFoundError';
  }
}

export class IneligibleTenantError extends Error {
  constructor(message = 'Tenant does not exist or does not belong to the target property.') {
    super(message);
    this.name = 'IneligibleTenantError';
  }
}

export class InvalidAgreementStateError extends Error {
  constructor(message = 'Invalid agreement state transition.') {
    super(message);
    this.name = 'InvalidAgreementStateError';
  }
}

export class UnauthorizedAgreementAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this agreement.') {
    super(message);
    this.name = 'UnauthorizedAgreementAccessError';
  }
}

export class AgreementDocumentNotFoundError extends Error {
  constructor(message = 'No document attached to this agreement.') {
    super(message);
    this.name = 'AgreementDocumentNotFoundError';
  }
}

export class AgreementService {
  /**
   * Helper to sanitize an agreement document into a safe DTO.
   */
  public static sanitizeAgreement(
    agreement: IAgreement,
    property?: any,
    tenant?: any
  ): SanitizedAgreement {
    return {
      id: agreement._id.toString(),
      tenantId: agreement.tenantId.toString(),
      propertyId: agreement.propertyId.toString(),
      allocationId: agreement.allocationId?.toString(),
      documentAssetId: agreement.documentAssetId,
      startDate: agreement.startDate,
      endDate: agreement.endDate,
      status: agreement.status,
      signedAt: agreement.signedAt,
      termsSummary: agreement.termsSummary,
      terminationReason: agreement.terminationReason,
      terminatedAt: agreement.terminatedAt,
      hasDocument: Boolean(agreement.documentAssetId),
      property: property
        ? {
            id: property._id ? property._id.toString() : property.id,
            name: property.name,
            slug: property.slug,
            city: property.city,
            locality: property.locality,
            address: property.address,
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
      createdAt: agreement.createdAt,
      updatedAt: agreement.updatedAt,
    };
  }

  /**
   * Create an agreement record (Owner / assigned staff grant, SRS Table 26).
   */
  public static async createAgreement(
    userContext: UserAuthorizationContext,
    dto: CreateAgreementDto
  ): Promise<SanitizedAgreement> {
    if (!Types.ObjectId.isValid(dto.tenantId) || !Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid Tenant ID or Property ID format.');
    }

    const tenantObjId = new Types.ObjectId(dto.tenantId);
    const propObjId = new Types.ObjectId(dto.propertyId);

    return withRequiredTransaction(async (session) => {
      // 1. Validate property existence and scope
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
        throw new UnauthorizedAgreementAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedAgreementAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedAgreementAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAgreementAccessError('Insufficient role to create agreement records.');
    }

    // 2. Validate Tenant belongs to this property
    const tenant = await TenantModel.findOne({
      _id: tenantObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!tenant || !tenant.propertyId.equals(propObjId)) {
      throw new IneligibleTenantError('Tenant does not exist or does not belong to this property.');
    }

    // 3. Optional Allocation validation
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
        isDeleted: { $ne: true },
      }).lean();

      if (!allocation) {
        throw new Error('Allocation does not belong to this tenant and property.');
      }
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    const agreement = new AgreementModel({
      tenantId: tenantObjId,
      propertyId: propObjId,
      allocationId: allocObjId,
      documentAssetId: dto.documentAssetId,
      startDate,
      endDate,
      status: dto.documentAssetId ? 'active' : 'draft',
      signedAt: dto.documentAssetId ? new Date() : undefined,
      termsSummary: dto.termsSummary,
      isDeleted: false,
    });

    await agreement.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'AGREEMENT_CREATED',
        entityType: 'Agreement',
        entityId: agreement._id.toString(),
        scope: propObjId.toString(),
        after: {
          tenantId: tenantObjId.toString(),
          status: agreement.status,
          startDate: agreement.startDate,
          endDate: agreement.endDate,
        },
      },
      session
    );

    return this.sanitizeAgreement(agreement, property, tenant);
    });
  }

  /**
   * List agreements visible within caller's authorized scope (SRS Table 11).
   */
  public static async listAgreements(
    userContext: UserAuthorizationContext,
    query: AgreementQueryDto
  ): Promise<AgreementListResult> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    // 1. Role-based Scope Filtering (SRS Table 11)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Find tenant records for this student
      const userTenants = await TenantModel.find({
        userId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const tenantIds = userTenants.map((t) => t._id);
      if (tenantIds.length === 0) {
        return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.tenantId = { $in: tenantIds };
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const ownedProperties = await PropertyModel.find({
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const ownedIds = ownedProperties.map((p) => p._id);
      if (ownedIds.length === 0) {
        return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: ownedIds };
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedCities.length === 0) {
        return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      const cityProperties = await PropertyModel.find({
        city: { $in: assignedCities },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const cityPropIds = cityProperties.map((p) => p._id);
      if (cityPropIds.length === 0) {
        return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: cityPropIds };
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedPropIds.length === 0) {
        return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: assignedPropIds.map((id) => new Types.ObjectId(id)) };
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global
    } else {
      return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }

    // 2. Query filters
    if (query.tenantId) {
      const requestedTenantId = new Types.ObjectId(query.tenantId);
      if (mongoFilter.tenantId && typeof mongoFilter.tenantId === 'object' && '$in' in mongoFilter.tenantId) {
        const allowedTenantIds = (mongoFilter.tenantId as { $in: Types.ObjectId[] }).$in;
        if (!allowedTenantIds.some((id) => id.equals(requestedTenantId))) {
          return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.tenantId = requestedTenantId;
    }

    if (query.propertyId) {
      const requestedPropId = new Types.ObjectId(query.propertyId);
      if (mongoFilter.propertyId && typeof mongoFilter.propertyId === 'object' && '$in' in mongoFilter.propertyId) {
        const allowedIds = (mongoFilter.propertyId as { $in: Types.ObjectId[] }).$in;
        if (!allowedIds.some((id) => id.equals(requestedPropId))) {
          return { agreements: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.propertyId = requestedPropId;
    }

    if (query.status) {
      mongoFilter.status = query.status;
    }

    // 3. Paginated retrieval
    const [total, rawAgreements] = await Promise.all([
      AgreementModel.countDocuments(mongoFilter),
      AgreementModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    if (rawAgreements.length === 0) {
      return {
        agreements: [],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    // 4. Batch populate properties and tenants
    const propertyIds = Array.from(new Set(rawAgreements.map((a) => a.propertyId.toString())));
    const tenantIds = Array.from(new Set(rawAgreements.map((a) => a.tenantId.toString())));

    const [properties, tenants] = await Promise.all([
      PropertyModel.find({ _id: { $in: propertyIds } }).select('_id name slug city locality address').lean(),
      TenantModel.find({ _id: { $in: tenantIds } }).select('_id profileSnapshot status').lean(),
    ]);

    const propMap = new Map(properties.map((p) => [p._id.toString(), p]));
    const tenantMap = new Map(tenants.map((t) => [t._id.toString(), t]));

    const sanitized = rawAgreements.map((a) => {
      const prop = propMap.get(a.propertyId.toString());
      const ten = tenantMap.get(a.tenantId.toString());
      return this.sanitizeAgreement(a as unknown as IAgreement, prop, ten);
    });

    return {
      agreements: sanitized,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Retrieve single agreement by ID with anti-probing 404 (SRS §5.3).
   */
  public static async getAgreementById(
    agreementId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAgreement> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    const agreement = await AgreementModel.findOne({
      _id: new Types.ObjectId(agreementId),
      isDeleted: { $ne: true },
    }).lean();

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Role & Scope verification with 404 ID-probing mitigation (SRS §5.3)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const tenant = await TenantModel.findOne({
        _id: agreement.tenantId,
        isDeleted: { $ne: true },
      }).lean();

      if (!tenant || !tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: agreement.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new AgreementNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new AgreementNotFoundError();
      }
    }

    const [property, tenant] = await Promise.all([
      PropertyModel.findById(agreement.propertyId).select('_id name slug city locality address').lean(),
      TenantModel.findById(agreement.tenantId).select('_id profileSnapshot status').lean(),
    ]);

    return this.sanitizeAgreement(agreement as unknown as IAgreement, property, tenant);
  }

  /**
   * Update agreement record (Owner / assigned staff grant).
   */
  public static async updateAgreement(
    agreementId: string,
    dto: UpdateAgreementDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAgreement> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    return withRequiredTransaction(async (session) => {
      const agreement = await AgreementModel.findOne({
        _id: new Types.ObjectId(agreementId),
        isDeleted: { $ne: true },
      }).session(session);

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Scope check
    const property = await PropertyModel.findOne({
      _id: agreement.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new AgreementNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAgreementAccessError('Insufficient role to update agreements.');
    }

    if (dto.termsSummary !== undefined) {
      agreement.termsSummary = dto.termsSummary;
    }

    if (dto.endDate) {
      const newEndDate = new Date(dto.endDate);
      if (newEndDate <= agreement.startDate) {
        throw new Error('endDate must be strictly after startDate.');
      }
      agreement.endDate = newEndDate;
    }

    if (dto.status) {
      agreement.status = dto.status;
    }

    if (dto.allocationId) {
      agreement.allocationId = new Types.ObjectId(dto.allocationId);
    }

    await agreement.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'AGREEMENT_UPDATED',
        entityType: 'Agreement',
        entityId: agreement._id.toString(),
        scope: agreement.propertyId.toString(),
        after: {
          status: agreement.status,
          endDate: agreement.endDate,
        },
      },
      session
    );

    const [prop, tenant] = await Promise.all([
      PropertyModel.findById(agreement.propertyId).select('_id name slug city locality address').session(session).lean(),
      TenantModel.findById(agreement.tenantId).select('_id profileSnapshot status').session(session).lean(),
    ]);

    return this.sanitizeAgreement(agreement, prop, tenant);
    });
  }

  /**
   * Terminate agreement with reason (Owner / assigned staff grant).
   */
  public static async terminateAgreement(
    agreementId: string,
    dto: TerminateAgreementDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAgreement> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    return withRequiredTransaction(async (session) => {
      const agreement = await AgreementModel.findOne({
        _id: new Types.ObjectId(agreementId),
        isDeleted: { $ne: true },
      }).session(session);

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Scope check
    const property = await PropertyModel.findOne({
      _id: agreement.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new AgreementNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAgreementAccessError('Insufficient role to terminate agreements.');
    }

    if (agreement.status === 'terminated' || agreement.status === 'expired') {
      throw new InvalidAgreementStateError(
        `Cannot terminate agreement in status '${agreement.status}'.`
      );
    }

    const prevStatus = agreement.status;
    agreement.status = 'terminated';
    agreement.terminationReason = dto.reason;
    agreement.terminatedAt = new Date();
    agreement.terminatedBy = new Types.ObjectId(userContext.internalUserId);
    await agreement.save({ session });

    await AuditService.logEvent(
      {
        actorId: userContext.internalUserId,
        activeRole: userContext.activeRole,
        action: 'AGREEMENT_TERMINATED',
        entityType: 'Agreement',
        entityId: agreement._id.toString(),
        scope: agreement.propertyId.toString(),
        reason: dto.reason,
        before: { status: prevStatus },
        after: {
          status: agreement.status,
          terminatedAt: agreement.terminatedAt,
        },
      },
      session
    );

    const [prop, tenant] = await Promise.all([
      PropertyModel.findById(agreement.propertyId).select('_id name slug city locality address').session(session).lean(),
      TenantModel.findById(agreement.tenantId).select('_id profileSnapshot status').session(session).lean(),
    ]);

    return this.sanitizeAgreement(agreement, prop, tenant);
    });
  }

  /**
   * Generate Cloudinary signed upload parameters for agreement document (SRS §7.7, Table 24).
   */
  public static async generateAgreementUploadAuth(
    agreementId: string,
    userContext: UserAuthorizationContext
  ): Promise<UploadSignatureResult> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    const agreement = await AgreementModel.findOne({
      _id: new Types.ObjectId(agreementId),
      isDeleted: { $ne: true },
    }).lean();

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Scope check
    const property = await PropertyModel.findOne({
      _id: agreement.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new AgreementNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAgreementAccessError('Insufficient role to generate agreement upload signature.');
    }

    const folder = `properties/${agreement.propertyId.toString()}/agreements/${agreement._id.toString()}`;

    return generateUploadSignature({
      folder,
      resourceType: 'image',
      accessMode: 'authenticated',
      allowedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    });
  }

  /**
   * Attach uploaded signed agreement document reference to agreement (SRS §7.7, Table 26).
   */
  public static async attachAgreementDocument(
    agreementId: string,
    dto: AttachAgreementDocumentDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAgreement> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    return withRequiredTransaction(async (session) => {
      const agreement = await AgreementModel.findOne({
        _id: new Types.ObjectId(agreementId),
        isDeleted: { $ne: true },
      }).session(session);

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Scope check
    const property = await PropertyModel.findOne({
      _id: agreement.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new AgreementNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new AgreementNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAgreementAccessError('Insufficient role to attach agreement document.');
    }

    const previousAssetId = agreement.documentAssetId;
    agreement.documentAssetId = dto.documentAssetId;
    if (agreement.status === 'draft') {
      agreement.status = 'active';
      agreement.signedAt = new Date();
    }
    await agreement.save();

    if (previousAssetId && previousAssetId !== dto.documentAssetId) {
      await CloudinaryLifecycleService.enqueueAssetCleanup([
        {
          publicId: previousAssetId,
          resourceType: 'image',
          deliveryType: 'authenticated',
          entityType: 'agreement',
          entityId: agreement._id.toString(),
          reason: 'agreement_document_replaced',
          requestedBy: userContext.internalUserId,
        },
      ]);
    }

    const [prop, tenant] = await Promise.all([
      PropertyModel.findById(agreement.propertyId).select('_id name slug city locality address').lean(),
      TenantModel.findById(agreement.tenantId).select('_id profileSnapshot status').lean(),
    ]);

    return this.sanitizeAgreement(agreement, prop, tenant);
    });
  }

  /**
   * Issue short-lived signed access URL for private agreement document (SRS §7.7, Table 24).
   */
  public static async getAgreementDocumentAccess(
    agreementId: string,
    userContext: UserAuthorizationContext
  ): Promise<AgreementDocumentAccessResult> {
    if (!Types.ObjectId.isValid(agreementId)) {
      throw new AgreementNotFoundError();
    }

    const agreement = await AgreementModel.findOne({
      _id: new Types.ObjectId(agreementId),
      isDeleted: { $ne: true },
    }).lean();

    if (!agreement) {
      throw new AgreementNotFoundError();
    }

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const tenant = await TenantModel.findOne({
        _id: agreement.tenantId,
        isDeleted: { $ne: true },
      }).lean();

      if (!tenant || !tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new AgreementNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: agreement.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new AgreementNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new AgreementNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new AgreementNotFoundError();
      }
    }

    if (!agreement.documentAssetId) {
      throw new AgreementDocumentNotFoundError('No document has been attached to this agreement.');
    }

    // Generate short-lived signed URL (300 seconds expiration per SRS §7.7)
    const accessUrl = getProtectedAssetUrl(agreement.documentAssetId, {
      expiresInSeconds: 300,
    });

    return {
      accessUrl,
      expiresInSeconds: 300,
      documentAssetId: agreement.documentAssetId,
    };
  }
}
