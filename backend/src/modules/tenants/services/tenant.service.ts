import { Types } from 'mongoose';
import { TenantModel, ITenant, TenantStatus } from '../../../database/models/tenants/Tenant';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { UserModel } from '../../../database/models/users/User';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  SanitizedTenant,
  TenantListResult,
  TenantPaginationInfo,
} from '../types/tenant.types';
import {
  CreateTenantDto,
  UpdateTenantDto,
  TenantQueryDto,
} from '../validation/tenant.validation';

export class TenantNotFoundError extends Error {
  constructor(message = 'Tenant not found.') {
    super(message);
    this.name = 'TenantNotFoundError';
  }
}

export class IneligiblePropertyError extends Error {
  constructor(message = 'Property not found or not accessible.') {
    super(message);
    this.name = 'IneligiblePropertyError';
  }
}

export class InvalidBookingAssociationError extends Error {
  constructor(message = 'Invalid or unconfirmed booking association for tenant creation.') {
    super(message);
    this.name = 'InvalidBookingAssociationError';
  }
}

export class DuplicateTenantError extends Error {
  constructor(message = 'A tenant record already exists for this booking.') {
    super(message);
    this.name = 'DuplicateTenantError';
  }
}

export class UnauthorizedTenantAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this tenant record.') {
    super(message);
    this.name = 'UnauthorizedTenantAccessError';
  }
}

export class TenantService {
  /**
   * Helper to sanitize a tenant document into a safe DTO.
   */
  public static sanitizeTenant(
    tenant: ITenant,
    property?: any,
    activeAllocation?: any
  ): SanitizedTenant {
    return {
      id: tenant._id.toString(),
      userId: tenant.userId?.toString(),
      propertyId: tenant.propertyId.toString(),
      bookingId: tenant.bookingId?.toString(),
      profileSnapshot: {
        fullName: tenant.profileSnapshot.fullName,
        email: tenant.profileSnapshot.email,
        phone: tenant.profileSnapshot.phone,
        idProofType: tenant.profileSnapshot.idProofType,
        idProofNumber: tenant.profileSnapshot.idProofNumber,
      },
      emergencyContact: tenant.emergencyContact
        ? {
            name: tenant.emergencyContact.name,
            relationship: tenant.emergencyContact.relationship,
            phone: tenant.emergencyContact.phone,
          }
        : undefined,
      moveInDate: tenant.moveInDate,
      expectedMoveOutDate: tenant.expectedMoveOutDate,
      actualMoveOutDate: tenant.actualMoveOutDate,
      status: tenant.status,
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
      activeAllocation: activeAllocation
        ? {
            id: activeAllocation._id.toString(),
            tenantId: activeAllocation.tenantId.toString(),
            propertyId: activeAllocation.propertyId.toString(),
            bedId: activeAllocation.bedId.toString(),
            startDate: activeAllocation.startDate,
            endDate: activeAllocation.endDate,
            status: activeAllocation.status,
            checkInAt: activeAllocation.checkInAt,
            checkOutAt: activeAllocation.checkOutAt,
            previousAllocationId: activeAllocation.previousAllocationId?.toString(),
            notes: activeAllocation.notes,
            createdAt: activeAllocation.createdAt,
            updatedAt: activeAllocation.updatedAt,
          }
        : undefined,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
    };
  }

  /**
   * Create a tenant record (Owner / assigned staff grant, SRS Table 23).
   */
  public static async createTenant(
    userContext: UserAuthorizationContext,
    dto: CreateTenantDto
  ): Promise<SanitizedTenant> {
    if (!Types.ObjectId.isValid(dto.propertyId)) {
      throw new IneligiblePropertyError('Invalid Property ID format.');
    }

    const propObjId = new Types.ObjectId(dto.propertyId);

    // 1. Validate property existence and scope
    const property = await PropertyModel.findOne({
      _id: propObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new IneligiblePropertyError('Property not found.');
    }

    // Role-based scope check
    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedTenantAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedTenantAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedTenantAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedTenantAccessError('Insufficient role to create tenant records.');
    }

    let userObjId: Types.ObjectId | undefined = dto.userId ? new Types.ObjectId(dto.userId) : undefined;
    let bookingObjId: Types.ObjectId | undefined = dto.bookingId ? new Types.ObjectId(dto.bookingId) : undefined;

    // 2. Validate optional Booking linkage (SRS §9.1)
    if (bookingObjId) {
      const booking = await BookingModel.findOne({
        _id: bookingObjId,
        isDeleted: { $ne: true },
      }).lean();

      if (!booking || !booking.propertyId.equals(propObjId)) {
        throw new InvalidBookingAssociationError('Booking does not exist or does not belong to this property.');
      }

      if (booking.status !== 'confirmed' && booking.status !== 'accepted') {
        throw new InvalidBookingAssociationError(
          `Cannot convert booking in status '${booking.status}'. Booking must be accepted or confirmed.`
        );
      }

      // Check if a tenant already exists for this booking
      const existingTenant = await TenantModel.findOne({
        propertyId: propObjId,
        bookingId: bookingObjId,
        isDeleted: { $ne: true },
      });

      if (existingTenant) {
        throw new DuplicateTenantError('A tenant record already exists for this booking.');
      }

      if (!userObjId) {
        userObjId = booking.studentId;
      } else if (!userObjId.equals(booking.studentId)) {
        throw new InvalidBookingAssociationError('Provided userId does not match booking studentId.');
      }
    }

    // 3. Validate optional User existence
    if (userObjId) {
      const user = await UserModel.findOne({
        _id: userObjId,
        isDeleted: { $ne: true },
      }).lean();

      if (!user) {
        throw new Error('Associated user not found.');
      }
    }

    // 4. Create Tenant record
    const tenant = new TenantModel({
      userId: userObjId,
      propertyId: propObjId,
      bookingId: bookingObjId,
      profileSnapshot: {
        fullName: dto.profileSnapshot.fullName,
        email: dto.profileSnapshot.email,
        phone: dto.profileSnapshot.phone,
        idProofType: dto.profileSnapshot.idProofType,
        idProofNumber: dto.profileSnapshot.idProofNumber,
      },
      emergencyContact: dto.emergencyContact,
      moveInDate: dto.moveInDate ? new Date(dto.moveInDate) : undefined,
      expectedMoveOutDate: dto.expectedMoveOutDate ? new Date(dto.expectedMoveOutDate) : undefined,
      actualMoveOutDate: dto.actualMoveOutDate ? new Date(dto.actualMoveOutDate) : undefined,
      status: dto.status || 'active',
      isDeleted: false,
    });

    await tenant.save();

    return this.sanitizeTenant(tenant, property);
  }

  /**
   * List tenants visible within caller's authorized scope (SRS Table 11, Table 23).
   */
  public static async listTenants(
    userContext: UserAuthorizationContext,
    query: TenantQueryDto
  ): Promise<TenantListResult> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    // 1. Role-based Scope Filtering (SRS Table 11)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Student only sees their own tenant records
      mongoFilter.userId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      // Owner only sees tenants in properties they own
      const ownedProperties = await PropertyModel.find({
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const ownedIds = ownedProperties.map((p) => p._id);
      if (ownedIds.length === 0) {
        return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: ownedIds };
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      // Platform Manager only sees tenants in assigned cities
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedCities.length === 0) {
        return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      const cityProperties = await PropertyModel.find({
        city: { $in: assignedCities },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const cityPropIds = cityProperties.map((p) => p._id);
      if (cityPropIds.length === 0) {
        return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: cityPropIds };
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      // Property Manager / Warden only sees tenants in assigned properties
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedPropIds.length === 0) {
        return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: assignedPropIds.map((id) => new Types.ObjectId(id)) };
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global monitor per Table 11
    } else {
      return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }

    // 2. Query filters
    if (query.propertyId) {
      const requestedPropId = new Types.ObjectId(query.propertyId);
      if (mongoFilter.propertyId && typeof mongoFilter.propertyId === 'object' && '$in' in mongoFilter.propertyId) {
        const allowedIds = (mongoFilter.propertyId as { $in: Types.ObjectId[] }).$in;
        if (!allowedIds.some((id) => id.equals(requestedPropId))) {
          return { tenants: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.propertyId = requestedPropId;
    }

    if (query.status) {
      mongoFilter.status = query.status;
    }

    if (query.search) {
      const searchRegex = new RegExp(query.search.trim(), 'i');
      mongoFilter.$or = [
        { 'profileSnapshot.fullName': searchRegex },
        { 'profileSnapshot.email': searchRegex },
        { 'profileSnapshot.phone': searchRegex },
      ];
    }

    // Exclude tenants with active allocations if requested (authoritative eligibility filtering)
    if (query.withoutActiveAllocation) {
      const activeAllocations = await AllocationModel.find({
        status: 'active',
        isDeleted: { $ne: true },
      })
        .select('tenantId')
        .lean();
      const activeTenantIds = activeAllocations.map((a) => a.tenantId);
      mongoFilter._id = { $nin: activeTenantIds };
    }

    // 3. Paginated retrieval
    const [total, rawTenants] = await Promise.all([
      TenantModel.countDocuments(mongoFilter),
      TenantModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    if (rawTenants.length === 0) {
      return {
        tenants: [],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    // 4. Batch populate properties and active allocations
    const propertyIds = Array.from(new Set(rawTenants.map((t) => t.propertyId.toString())));
    const tenantIds = rawTenants.map((t) => t._id);

    const [properties, activeAllocations] = await Promise.all([
      PropertyModel.find({ _id: { $in: propertyIds } }).select('_id name slug city locality address').lean(),
      AllocationModel.find({
        tenantId: { $in: tenantIds },
        status: 'active',
        isDeleted: { $ne: true },
      }).lean(),
    ]);

    const propMap = new Map(properties.map((p) => [p._id.toString(), p]));
    const allocMap = new Map(activeAllocations.map((a) => [a.tenantId.toString(), a]));

    const sanitized = rawTenants.map((t) => {
      const prop = propMap.get(t.propertyId.toString());
      const alloc = allocMap.get(t._id.toString());
      return this.sanitizeTenant(t as unknown as ITenant, prop, alloc);
    });

    return {
      tenants: sanitized,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Retrieve single tenant detail with anti-probing 404 (SRS §5.3, Table 23).
   */
  public static async getTenantById(
    tenantId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedTenant> {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new TenantNotFoundError();
    }

    const tenant = await TenantModel.findOne({
      _id: new Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    }).lean();

    if (!tenant) {
      throw new TenantNotFoundError();
    }

    // Role & Scope verification with 404 ID-probing mitigation (SRS §5.3)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new TenantNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: tenant.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new TenantNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new TenantNotFoundError();
      }
    }

    const [property, activeAllocation] = await Promise.all([
      PropertyModel.findById(tenant.propertyId).select('_id name slug city locality address').lean(),
      AllocationModel.findOne({
        tenantId: tenant._id,
        status: 'active',
        isDeleted: { $ne: true },
      }).lean(),
    ]);

    return this.sanitizeTenant(tenant as unknown as ITenant, property, activeAllocation);
  }

  /**
   * Update tenant record (Scoped staff or student own profile subset, SRS Table 23).
   */
  public static async updateTenant(
    tenantId: string,
    dto: UpdateTenantDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedTenant> {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new TenantNotFoundError();
    }

    const tenant = await TenantModel.findOne({
      _id: new Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    });

    if (!tenant) {
      throw new TenantNotFoundError();
    }

    // Scope check
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (!tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new TenantNotFoundError();
      }
      // Students cannot update status
      if (dto.status) {
        throw new UnauthorizedTenantAccessError('Students cannot modify tenant status.');
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: tenant.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new TenantNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new TenantNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new TenantNotFoundError();
      }
    }

    if (dto.profileSnapshot) {
      if (dto.profileSnapshot.fullName) tenant.profileSnapshot.fullName = dto.profileSnapshot.fullName;
      if (dto.profileSnapshot.email) tenant.profileSnapshot.email = dto.profileSnapshot.email;
      if (dto.profileSnapshot.phone !== undefined) tenant.profileSnapshot.phone = dto.profileSnapshot.phone;
      if (dto.profileSnapshot.idProofType !== undefined) tenant.profileSnapshot.idProofType = dto.profileSnapshot.idProofType;
      if (dto.profileSnapshot.idProofNumber !== undefined) tenant.profileSnapshot.idProofNumber = dto.profileSnapshot.idProofNumber;
    }

    if (dto.emergencyContact) {
      tenant.emergencyContact = {
        name: dto.emergencyContact.name ?? tenant.emergencyContact?.name ?? '',
        relationship: dto.emergencyContact.relationship ?? tenant.emergencyContact?.relationship ?? '',
        phone: dto.emergencyContact.phone ?? tenant.emergencyContact?.phone ?? '',
      };
    }

    if (dto.status && userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT) {
      tenant.status = dto.status;
    }

    if (dto.moveInDate !== undefined && userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT) {
      tenant.moveInDate = dto.moveInDate ? new Date(dto.moveInDate) : undefined;
    }

    if (dto.expectedMoveOutDate !== undefined && userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT) {
      tenant.expectedMoveOutDate = dto.expectedMoveOutDate ? new Date(dto.expectedMoveOutDate) : undefined;
    }

    if (dto.actualMoveOutDate !== undefined && userContext.activeRole !== ROLE_KEYS.STUDENT_TENANT) {
      tenant.actualMoveOutDate = dto.actualMoveOutDate ? new Date(dto.actualMoveOutDate) : undefined;
    }

    await tenant.save();

    const property = await PropertyModel.findById(tenant.propertyId).select('_id name slug city locality address').lean();
    return this.sanitizeTenant(tenant, property);
  }
}
