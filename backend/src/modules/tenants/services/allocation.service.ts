import { Types } from 'mongoose';
import { AllocationModel, IAllocation, AllocationStatus } from '../../../database/models/tenants/Allocation';
import { TenantModel } from '../../../database/models/tenants/Tenant';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { RoomModel } from '../../../database/models/inventory/Room';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { BookingModel } from '../../../database/models/bookings/Booking';
import { NotificationService } from '../../notifications/services/notification.service';
import { withRequiredTransaction } from '../../../database/transaction';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  SanitizedAllocation,
  AllocationListResult,
  AllocationPaginationInfo,
} from '../types/allocation.types';
import {
  CreateAllocationDto,
  TransferAllocationDto,
  EndAllocationDto,
  AllocationQueryDto,
} from '../validation/allocation.validation';

export class AllocationNotFoundError extends Error {
  constructor(message = 'Allocation not found.') {
    super(message);
    this.name = 'AllocationNotFoundError';
  }
}

export class BedAlreadyAllocatedError extends Error {
  constructor(message = 'Selected bed is already actively allocated to another tenant.') {
    super(message);
    this.name = 'BedAlreadyAllocatedError';
  }
}

export class TenantAlreadyAllocatedError extends Error {
  constructor(message = 'Tenant already has an active bed allocation. Use transfer API to reassign beds.') {
    super(message);
    this.name = 'TenantAlreadyAllocatedError';
  }
}

export class BedUnavailableError extends Error {
  constructor(message = 'Selected bed is unavailable or not eligible for allocation.') {
    super(message);
    this.name = 'BedUnavailableError';
  }
}

export class InvalidAllocationStateError extends Error {
  constructor(message = 'Invalid allocation state transition.') {
    super(message);
    this.name = 'InvalidAllocationStateError';
  }
}

export class UnauthorizedAllocationAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this allocation.') {
    super(message);
    this.name = 'UnauthorizedAllocationAccessError';
  }
}

export class AllocationService {
  /**
   * Helper to sanitize an allocation document into a safe DTO.
   */
  public static sanitizeAllocation(
    allocation: IAllocation,
    bed?: any,
    tenant?: any,
    property?: any,
    room?: any
  ): SanitizedAllocation {
    return {
      id: allocation._id.toString(),
      tenantId: allocation.tenantId.toString(),
      propertyId: allocation.propertyId.toString(),
      bedId: allocation.bedId.toString(),
      startDate: allocation.startDate,
      endDate: allocation.endDate,
      status: allocation.status,
      checkInAt: allocation.checkInAt,
      checkOutAt: allocation.checkOutAt,
      previousAllocationId: allocation.previousAllocationId?.toString(),
      notes: allocation.notes,
      bed: bed
        ? {
            id: bed._id ? bed._id.toString() : bed.id,
            bedCode: bed.bedCode,
            roomId: bed.roomId ? bed.roomId.toString() : '',
            roomNumber: room?.roomNumber,
            rentAmountMinor: bed.rentAmountMinor,
            depositAmountMinor: bed.depositAmountMinor,
          }
        : undefined,
      property: property
        ? {
            id: property._id ? property._id.toString() : property.id,
            name: property.name || 'Property',
            city: property.city || '',
            locality: property.locality,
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
      createdAt: allocation.createdAt,
      updatedAt: allocation.updatedAt,
    };
  }

  /**
   * Allocate a bed to a tenant (Owner/warden grant, SRS §9.1, §9.2, Table 23).
   */
  public static async createAllocation(
    userContext: UserAuthorizationContext,
    dto: CreateAllocationDto
  ): Promise<SanitizedAllocation> {
    if (!Types.ObjectId.isValid(dto.tenantId) || !Types.ObjectId.isValid(dto.bedId)) {
      throw new Error('Invalid Tenant ID or Bed ID format.');
    }

    const tenantObjId = new Types.ObjectId(dto.tenantId);
    const bedObjId = new Types.ObjectId(dto.bedId);

    // 1. Validate Tenant exists
    const tenant = await TenantModel.findOne({
      _id: tenantObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!tenant) {
      throw new AllocationNotFoundError('Tenant record not found.');
    }

    // 2. Validate Property Scope
    const property = await PropertyModel.findOne({
      _id: tenant.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new Error('Property associated with tenant not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedAllocationAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedAllocationAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedAllocationAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAllocationAccessError('Insufficient role to create bed allocations.');
    }

    // 3. Validate Bed belongs to property and is available
    const bed = await BedModel.findOne({
      _id: bedObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!bed || !bed.propertyId.equals(tenant.propertyId)) {
      throw new BedUnavailableError("Selected bed does not belong to the tenant's property.");
    }

    let expectedBedStatus: 'available' | 'booked' = 'available';
    if (bed.status === 'booked') {
      const matchingConfirmedBooking = tenant.bookingId
        ? await BookingModel.findOne({
            _id: tenant.bookingId,
            bedId: bedObjId,
            status: 'confirmed',
            isDeleted: { $ne: true },
          }).lean()
        : null;
      if (!matchingConfirmedBooking) {
        throw new BedUnavailableError(
          `Selected bed is currently '${bed.status}'. Only 'available' beds can be allocated.`
        );
      }
      expectedBedStatus = 'booked';
    } else if (bed.status !== 'available') {
      throw new BedUnavailableError(
        `Selected bed is currently '${bed.status}'. Only 'available' beds can be allocated.`
      );
    }

    const result = await withRequiredTransaction(async (session) => {
      // 4. Single active allocation per bed check (SRS §9.1)
      const activeBedAlloc = await AllocationModel.findOne({
        bedId: bedObjId,
        status: 'active',
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

      if (activeBedAlloc) {
        throw new BedAlreadyAllocatedError('Selected bed is already actively allocated to another tenant.');
      }

      // 5. Single active allocation per tenant check
      const activeTenantAlloc = await AllocationModel.findOne({
        tenantId: tenantObjId,
        status: 'active',
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

      if (activeTenantAlloc) {
        throw new TenantAlreadyAllocatedError('Tenant already has an active bed allocation. Use transfer API to reassign beds.');
      }

      // Atomically verify and claim the bed status to 'occupied'
      const updatedBed = await BedModel.findOneAndUpdate(
        { _id: bedObjId, status: expectedBedStatus, isDeleted: { $ne: true } },
        { status: 'occupied' },
        { session, returnDocument: 'after' }
      );

      if (!updatedBed) {
        throw new BedAlreadyAllocatedError('Selected bed was claimed by another operation or is no longer available.');
      }

      // 6. Create Allocation
      const allocation = new AllocationModel({
        tenantId: tenantObjId,
        propertyId: tenant.propertyId,
        bedId: bedObjId,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: 'active',
        checkInAt: dto.checkInAt ? new Date(dto.checkInAt) : new Date(),
        notes: dto.notes,
        isDeleted: false,
      });

      await allocation.save({ session });

      // 8. Update Tenant: set status to 'active' and record moveInDate if not set
      await TenantModel.findByIdAndUpdate(
        tenantObjId,
        {
          status: 'active',
          $setOnInsert: { isDeleted: false },
          ...(tenant.moveInDate ? {} : { moveInDate: dto.checkInAt ? new Date(dto.checkInAt) : new Date() }),
          ...(dto.endDate && !tenant.expectedMoveOutDate ? { expectedMoveOutDate: new Date(dto.endDate) } : {}),
        },
        { session }
      );

      // 9. If tenant has linked booking, mark booking as 'checked_in'
      if (tenant.bookingId) {
        await BookingModel.findByIdAndUpdate(
          tenant.bookingId,
          { status: 'checked_in' },
          { session }
        );
      }

      // 10. Audit event for check-in / allocation (durable inside transaction)
      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: 'tenant.checkin_allocation',
            entityType: 'allocation',
            entityId: allocation._id.toString(),
            scope: userContext.activeRoleAssignment.scopeType,
            reason: dto.notes || 'Bed allocation and resident check-in performed.',
            after: {
              allocationId: allocation._id.toString(),
              tenantId: tenantObjId.toString(),
              bedId: bedObjId.toString(),
              propertyId: tenant.propertyId.toString(),
              checkInAt: allocation.checkInAt,
            },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      return this.sanitizeAllocation(allocation, bed, tenant);
    });

    if (tenant.userId) {
      void NotificationService.notifyUser(
        tenant.userId,
        'booking',
        'Bed Allocation Assigned',
        `You have been allocated a bed at ${property.name}. Check-in scheduled for ${new Date(dto.startDate).toLocaleDateString()}.`,
        'allocation',
        result.id
      );
    }

    return result;
  }

  /**
   * Transfer bed preserving old allocation history (Owner/warden grant, SRS Table 23).
   * Fully atomic operation within a transaction.
   */
  public static async transferAllocation(
    allocationId: string,
    dto: TransferAllocationDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAllocation> {
    if (!Types.ObjectId.isValid(allocationId) || !Types.ObjectId.isValid(dto.newBedId)) {
      throw new Error('Invalid Allocation ID or New Bed ID format.');
    }

    const allocObjId = new Types.ObjectId(allocationId);
    const newBedObjId = new Types.ObjectId(dto.newBedId);

    // 1. Find existing active allocation
    const oldAllocation = await AllocationModel.findOne({
      _id: allocObjId,
      isDeleted: { $ne: true },
    });

    if (!oldAllocation) {
      throw new AllocationNotFoundError('Active allocation not found.');
    }

    if (oldAllocation.status !== 'active') {
      throw new InvalidAllocationStateError(
        `Cannot transfer allocation in status '${oldAllocation.status}'. Only active allocations can be transferred.`
      );
    }

    // 2. Scope check
    const property = await PropertyModel.findOne({
      _id: oldAllocation.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new Error('Property associated with allocation not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedAllocationAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedAllocationAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedAllocationAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAllocationAccessError('Insufficient role to transfer allocations.');
    }

    // 3. Cannot transfer to the same bed
    if (oldAllocation.bedId.equals(newBedObjId)) {
      throw new BedUnavailableError('New bed must be different from current bed.');
    }

    // 4. Validate new bed exists and belongs to the same property
    const newBed = await BedModel.findOne({
      _id: newBedObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!newBed || !newBed.propertyId.equals(oldAllocation.propertyId)) {
      throw new BedUnavailableError('New bed does not belong to the same property.');
    }

    if (newBed.status !== 'available') {
      throw new BedUnavailableError(
        `New bed is currently '${newBed.status}'. Only 'available' beds can be transferred to.`
      );
    }

    const transferDate = dto.transferDate ? new Date(dto.transferDate) : new Date();

    const result = await withRequiredTransaction(async (session) => {
      // 5. Check if new bed has an active allocation inside transaction
      const activeNewBedAlloc = await AllocationModel.findOne({
        bedId: newBedObjId,
        status: 'active',
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

      if (activeNewBedAlloc) {
        throw new BedAlreadyAllocatedError('Target bed is already actively allocated to another tenant.');
      }

      // Re-check old allocation status inside transaction to prevent repeat transfers
      const currentOldAlloc = await AllocationModel.findOne({
        _id: allocObjId,
        status: 'active',
        isDeleted: { $ne: true },
      }).session(session);

      if (!currentOldAlloc) {
        throw new InvalidAllocationStateError('Allocation is no longer active and cannot be transferred.');
      }

      // Atomically claim the new bed to 'occupied'
      const updatedNewBed = await BedModel.findOneAndUpdate(
        { _id: newBedObjId, status: 'available', isDeleted: { $ne: true } },
        { status: 'occupied' },
        { session, returnDocument: 'after' }
      );

      if (!updatedNewBed) {
        throw new BedAlreadyAllocatedError('Target bed was claimed by another operation or is no longer available.');
      }

      // 6. Close old allocation as 'transferred'
      currentOldAlloc.status = 'transferred';
      currentOldAlloc.checkOutAt = transferDate;
      await currentOldAlloc.save({ session });

      // Release old bed to 'available'
      await BedModel.findByIdAndUpdate(
        currentOldAlloc.bedId,
        { status: 'available' },
        { session }
      );

      // 7. Create new allocation linked to old via previousAllocationId (SRS Table 26)
      const newAllocation = new AllocationModel({
        tenantId: currentOldAlloc.tenantId,
        propertyId: currentOldAlloc.propertyId,
        bedId: newBedObjId,
        previousAllocationId: currentOldAlloc._id,
        startDate: transferDate,
        endDate: currentOldAlloc.endDate,
        status: 'active',
        checkInAt: transferDate,
        notes: dto.notes,
        isDeleted: false,
      });

      await newAllocation.save({ session });

      // 8. Audit log for transfer (durable inside transaction)
      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: 'tenant.transfer_bed',
            entityType: 'allocation',
            entityId: newAllocation._id.toString(),
            scope: userContext.activeRoleAssignment.scopeType,
            reason: dto.notes || 'Resident bed transfer completed.',
            before: {
              allocationId: currentOldAlloc._id.toString(),
              bedId: currentOldAlloc.bedId.toString(),
            },
            after: {
              allocationId: newAllocation._id.toString(),
              bedId: newBedObjId.toString(),
              transferDate,
            },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      const tenant = await TenantModel.findById(currentOldAlloc.tenantId).session(session).lean();
      return this.sanitizeAllocation(newAllocation, updatedNewBed, tenant);
    });

    return result;
  }

  /**
   * End / complete an active allocation (SRS §4.7: check-out releases allocation and bed).
   * Fully atomic operation within a transaction.
   */
  public static async endAllocation(
    allocationId: string,
    dto: EndAllocationDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAllocation> {
    if (!Types.ObjectId.isValid(allocationId)) {
      throw new Error('Invalid Allocation ID format.');
    }

    const allocObjId = new Types.ObjectId(allocationId);

    const allocation = await AllocationModel.findOne({
      _id: allocObjId,
      isDeleted: { $ne: true },
    });

    if (!allocation) {
      throw new AllocationNotFoundError('Allocation not found.');
    }

    if (allocation.status !== 'active') {
      throw new InvalidAllocationStateError(
        `Cannot end allocation in status '${allocation.status}'. Only active allocations can be ended.`
      );
    }

    // Scope check
    const property = await PropertyModel.findOne({
      _id: allocation.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new Error('Property not found.');
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new UnauthorizedAllocationAccessError('You do not own this property.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedCities.includes(property.city)) {
        throw new UnauthorizedAllocationAccessError('Property is outside your assigned city scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new UnauthorizedAllocationAccessError('Property is not within your assigned property scope.');
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new UnauthorizedAllocationAccessError('Insufficient role to manage allocations.');
    }

    const checkOutAt = dto.checkOutAt ? new Date(dto.checkOutAt) : new Date();

    const result = await withRequiredTransaction(async (session) => {
      // Re-verify allocation status inside transaction to prevent repeat check-outs
      const currentAlloc = await AllocationModel.findOne({
        _id: allocObjId,
        status: 'active',
        isDeleted: { $ne: true },
      }).session(session);

      if (!currentAlloc) {
        throw new InvalidAllocationStateError('Allocation is no longer active and cannot be ended.');
      }

      currentAlloc.status = 'completed';
      currentAlloc.checkOutAt = checkOutAt;
      if (dto.notes) {
        currentAlloc.notes = dto.notes;
      }
      await currentAlloc.save({ session });

      // Release bed to 'available'
      await BedModel.findByIdAndUpdate(
        currentAlloc.bedId,
        { status: 'available' },
        { session }
      );

      // Update Tenant actualMoveOutDate and mark moved_out if no other active allocations
      const remainingActive = await AllocationModel.countDocuments({
        tenantId: currentAlloc.tenantId,
        _id: { $ne: currentAlloc._id },
        status: 'active',
        isDeleted: { $ne: true },
      }).session(session);

      if (remainingActive === 0) {
        await TenantModel.findByIdAndUpdate(
          currentAlloc.tenantId,
          {
            status: 'moved_out',
            actualMoveOutDate: checkOutAt,
          },
          { session }
        );
        const tenantDoc = await TenantModel.findById(currentAlloc.tenantId).session(session).lean();
        if (tenantDoc?.bookingId) {
          await BookingModel.findByIdAndUpdate(
            tenantDoc.bookingId,
            { status: 'completed' },
            { session }
          );
        }
      }

      // Record checkout audit log (durable inside transaction)
      await AuditLogModel.create(
        [
          {
            actorId: new Types.ObjectId(userContext.internalUserId),
            activeRole: userContext.activeRole,
            action: 'tenant.checkout',
            entityType: 'allocation',
            entityId: currentAlloc._id.toString(),
            scope: userContext.activeRoleAssignment.scopeType,
            reason: dto.notes || 'Checkout recorded and bed released.',
            after: {
              allocationId: currentAlloc._id.toString(),
              tenantId: currentAlloc.tenantId.toString(),
              bedId: currentAlloc.bedId.toString(),
              checkOutAt,
            },
            occurredAt: new Date(),
          },
        ],
        { session }
      );

      const [bed, tenant] = await Promise.all([
        BedModel.findById(currentAlloc.bedId).session(session).lean(),
        TenantModel.findById(currentAlloc.tenantId).session(session).lean(),
      ]);

      return {
        sanitized: this.sanitizeAllocation(currentAlloc, bed, tenant),
        tenantUserId: tenant?.userId,
        allocationId: currentAlloc._id,
      };
    });

    if (result.tenantUserId) {
      void NotificationService.notifyUser(
        result.tenantUserId,
        'booking',
        'Check-out Completed',
        `Your check-out from ${property.name} has been processed.`,
        'allocation',
        result.allocationId
      );
    }

    return result.sanitized;
  }

  /**
   * List allocations visible within caller's authorized scope (SRS Table 11, Table 23).
   */
  public static async listAllocations(
    userContext: UserAuthorizationContext,
    query: AllocationQueryDto
  ): Promise<AllocationListResult> {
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
        return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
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
        return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: ownedIds };
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedCities.length === 0) {
        return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      const cityProperties = await PropertyModel.find({
        city: { $in: assignedCities },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const cityPropIds = cityProperties.map((p) => p._id);
      if (cityPropIds.length === 0) {
        return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: cityPropIds };
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedPropIds.length === 0) {
        return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: assignedPropIds.map((id) => new Types.ObjectId(id)) };
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global
    } else {
      return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }

    // 2. Query filters
    if (query.tenantId) {
      const requestedTenantId = new Types.ObjectId(query.tenantId);
      if (mongoFilter.tenantId && typeof mongoFilter.tenantId === 'object' && '$in' in mongoFilter.tenantId) {
        const allowedTenantIds = (mongoFilter.tenantId as { $in: Types.ObjectId[] }).$in;
        if (!allowedTenantIds.some((id) => id.equals(requestedTenantId))) {
          return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.tenantId = requestedTenantId;
    }

    if (query.bedId) {
      mongoFilter.bedId = new Types.ObjectId(query.bedId);
    }

    if (query.propertyId) {
      const requestedPropId = new Types.ObjectId(query.propertyId);
      if (mongoFilter.propertyId && typeof mongoFilter.propertyId === 'object' && '$in' in mongoFilter.propertyId) {
        const allowedIds = (mongoFilter.propertyId as { $in: Types.ObjectId[] }).$in;
        if (!allowedIds.some((id) => id.equals(requestedPropId))) {
          return { allocations: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.propertyId = requestedPropId;
    }

    if (query.status) {
      mongoFilter.status = query.status;
    }

    // 3. Paginated retrieval
    const [total, rawAllocations] = await Promise.all([
      AllocationModel.countDocuments(mongoFilter),
      AllocationModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    if (rawAllocations.length === 0) {
      return {
        allocations: [],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    // 4. Batch populate beds, rooms, properties, and tenants
    const bedIds = Array.from(new Set(rawAllocations.map((a) => a.bedId.toString())));
    const tenantIds = Array.from(new Set(rawAllocations.map((a) => a.tenantId.toString())));
    const propertyIds = Array.from(new Set(rawAllocations.map((a) => a.propertyId.toString())));

    const [beds, tenants, properties] = await Promise.all([
      BedModel.find({ _id: { $in: bedIds } }).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      TenantModel.find({ _id: { $in: tenantIds } }).select('_id profileSnapshot status').lean(),
      PropertyModel.find({ _id: { $in: propertyIds } }).select('_id name city locality').lean(),
    ]);

    const roomIds = Array.from(
      new Set(beds.map((b) => b.roomId?.toString()).filter(Boolean))
    );
    const rooms = roomIds.length > 0
      ? await RoomModel.find({ _id: { $in: roomIds } }).select('_id roomNumber').lean()
      : [];

    const bedMap = new Map(beds.map((b) => [b._id.toString(), b]));
    const tenantMap = new Map(tenants.map((t) => [t._id.toString(), t]));
    const propertyMap = new Map(properties.map((p) => [p._id.toString(), p]));
    const roomMap = new Map(rooms.map((r) => [r._id.toString(), r]));

    const sanitized = rawAllocations.map((a) => {
      const bed = bedMap.get(a.bedId.toString());
      const tenant = tenantMap.get(a.tenantId.toString());
      const property = propertyMap.get(a.propertyId.toString());
      const room = bed?.roomId ? roomMap.get(bed.roomId.toString()) : undefined;
      return this.sanitizeAllocation(a as unknown as IAllocation, bed, tenant, property, room);
    });

    return {
      allocations: sanitized,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Retrieve single allocation by ID with anti-probing 404 (SRS Table 23).
   */
  public static async getAllocationById(
    allocationId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedAllocation> {
    if (!Types.ObjectId.isValid(allocationId)) {
      throw new AllocationNotFoundError();
    }

    const allocation = await AllocationModel.findOne({
      _id: new Types.ObjectId(allocationId),
      isDeleted: { $ne: true },
    }).lean();

    if (!allocation) {
      throw new AllocationNotFoundError();
    }

    let property = await PropertyModel.findOne({
      _id: allocation.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    // Role & Scope verification with 404 ID-probing mitigation (SRS §5.3)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      const tenant = await TenantModel.findOne({
        _id: allocation.tenantId,
        isDeleted: { $ne: true },
      }).lean();

      if (!tenant || !tenant.userId || tenant.userId.toString() !== userContext.internalUserId) {
        throw new AllocationNotFoundError();
      }
    } else {
      if (!property) {
        throw new AllocationNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new AllocationNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const assignedCities = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedCities.includes(property.city)) {
          throw new AllocationNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new AllocationNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new AllocationNotFoundError();
      }
    }

    const [bed, tenant] = await Promise.all([
      BedModel.findById(allocation.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      TenantModel.findById(allocation.tenantId).select('_id profileSnapshot status').lean(),
    ]);

    const room = bed?.roomId ? await RoomModel.findById(bed.roomId).select('_id roomNumber').lean() : undefined;

    return this.sanitizeAllocation(allocation as unknown as IAllocation, bed, tenant, property, room);
  }
}
