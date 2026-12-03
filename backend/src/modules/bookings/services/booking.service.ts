import { ClientSession, Types } from 'mongoose';
import { BookingModel, IBooking, BookingStatus } from '../../../database/models/bookings/Booking';
import { BookingEventModel, IBookingEvent } from '../../../database/models/bookings/BookingEvent';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { RoomModel } from '../../../database/models/inventory/Room';
import { AllocationModel } from '../../../database/models/tenants/Allocation';
import { AuditLogModel } from '../../../database/models/audit/AuditLog';
import { EnquiryModel } from '../../../database/models/enquiries/Enquiry';
import { VisitModel } from '../../../database/models/enquiries/Visit';
import { UserModel } from '../../../database/models/users/User';
import { NotificationService } from '../../notifications/services/notification.service';
import { withRequiredTransaction } from '../../../database/transaction';
import { buildCitiesRegex, escapeRegex, isCityInAssignedScope } from '../../../shared/city-scope.utils';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  BookingCheckInStatus,
  BookingFilterOptions,
  BookingListResult,
  BookingPaginationInfo,
  BookingStatusCounts,
  SanitizedBooking,
  SanitizedBookingEvent,
} from '../types/booking.types';
import {
  CreateBookingDto,
  BookingDecisionDto,
  BookingCancelDto,
  BookingConfirmDto,
  BookingQueryDto,
} from '../validation/booking.validation';

export class BookingNotFoundError extends Error {
  constructor(message = 'Booking not found.') {
    super(message);
    this.name = 'BookingNotFoundError';
  }
}

export class IneligiblePropertyError extends Error {
  constructor(message = 'Bookings can only be submitted for active, verified marketplace properties.') {
    super(message);
    this.name = 'IneligiblePropertyError';
  }
}

export class BedUnavailableError extends Error {
  constructor(message = 'The requested bed is unavailable or not eligible for booking.') {
    super(message);
    this.name = 'BedUnavailableError';
  }
}

export class BookingConflictError extends Error {
  constructor(message = 'Bed is already requested or booked for the specified dates. Overlapping reservations are not permitted.') {
    super(message);
    this.name = 'BookingConflictError';
  }
}

export class InvalidAssociationError extends Error {
  constructor(message = 'Invalid entity association provided for booking.') {
    super(message);
    this.name = 'InvalidAssociationError';
  }
}

export class InvalidBookingWorkflowStateError extends Error {
  constructor(message = 'Invalid booking workflow transition.') {
    super(message);
    this.name = 'InvalidBookingWorkflowStateError';
  }
}

export class UnauthorizedBookingAccessError extends Error {
  constructor(message = 'Access denied: insufficient permission or scope to access this booking.') {
    super(message);
    this.name = 'UnauthorizedBookingAccessError';
  }
}

export class BookingService {
  /**
   * Helper to sanitize a booking document into a safe DTO.
   */
  private static sanitizeBooking(
    booking: IBooking,
    property?: any,
    bed?: any,
    student?: any,
    timeline?: SanitizedBookingEvent[],
    checkInStatus?: BookingCheckInStatus | null
  ): SanitizedBooking {
    const derivedCheckInStatus =
      checkInStatus !== undefined
        ? checkInStatus
        : BookingService.deriveCheckInStatus(booking.status, booking.requestedStart);
    return {
      id: booking._id.toString(),
      studentId: booking.studentId.toString(),
      ownerId: booking.ownerId.toString(),
      propertyId: booking.propertyId.toString(),
      bedId: booking.bedId.toString(),
      requestedStart: booking.requestedStart,
      requestedEnd: booking.requestedEnd,
      status: booking.status,
      checkInStatus: derivedCheckInStatus,
      decisionBy: booking.decisionBy?.toString(),
      decidedAt: booking.decidedAt,
      rejectionReason: booking.rejectionReason,
      cancellationReason: booking.cancellationReason,
      cancelledBy: booking.cancelledBy?.toString(),
      cancelledAt: booking.cancelledAt,
      idempotencyKey: booking.idempotencyKey,
      enquiryId: booking.enquiryId?.toString(),
      visitId: booking.visitId?.toString(),
      notes: booking.notes,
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
      bed: bed
        ? {
            id: bed._id ? bed._id.toString() : bed.id,
            bedCode: bed.bedCode,
            roomId: bed.roomId ? bed.roomId.toString() : '',
            roomNumber: bed.roomNumber,
            sharingType: bed.sharingType,
            rentAmountMinor: bed.rentAmountMinor,
            depositAmountMinor: bed.depositAmountMinor,
          }
        : undefined,
      student: student
        ? {
            id: student._id ? student._id.toString() : student.id,
            displayName: student.displayName || 'Student',
            email: student.email,
            phone: student.phone,
          }
        : undefined,
      timeline,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }

  /**
   * Create a booking request with idempotency protection and concurrency conflict checking (SRS §4.5, §7.5, §8.5, Table 22).
   */
  public static async createBooking(
    studentUserId: string,
    dto: CreateBookingDto
  ): Promise<SanitizedBooking> {
    if (!Types.ObjectId.isValid(studentUserId) || !Types.ObjectId.isValid(dto.propertyId)) {
      throw new Error('Invalid user or property identifier.');
    }

    const studentObjId = new Types.ObjectId(studentUserId);
    const propObjId = new Types.ObjectId(dto.propertyId);

    // 1. Validate Target Property is active & verified on the public marketplace (SRS §3.1, §4.5)
    const property = await PropertyModel.findOne({
      _id: propObjId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property || property.verificationStatus !== 'verified' || property.status !== 'active') {
      throw new IneligiblePropertyError('Bookings can only be submitted for active, verified marketplace properties.');
    }

    // 2. Resolve Target Bed: by 24-char ObjectId OR by bedCode within property/room (SRS §8.5, §9.1)
    let bed = null;
    const isHexObjectId = /^[0-9a-fA-F]{24}$/.test(dto.bedId.trim());
    if (isHexObjectId) {
      bed = await BedModel.findOne({
        _id: new Types.ObjectId(dto.bedId.trim()),
        isDeleted: { $ne: true },
      }).lean();
    }

    if (!bed) {
      // Lookup by bedCode
      const escapedCode = dto.bedId.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const query: Record<string, any> = {
        propertyId: propObjId,
        isDeleted: { $ne: true },
        $or: [
          { bedCode: dto.bedId.trim() },
          { bedCode: new RegExp(`^${escapedCode}$`, 'i') },
        ],
      };
      if (dto.roomId && Types.ObjectId.isValid(dto.roomId)) {
        query.roomId = new Types.ObjectId(dto.roomId);
      }
      bed = await BedModel.findOne(query).lean();
    }

    if (!bed) {
      throw new BedUnavailableError(`Selected bed "${dto.bedId}" was not found for this property.`);
    }

    const bedObjId = bed._id;

    if (!bed.propertyId.equals(propObjId)) {
      throw new BedUnavailableError('Selected bed does not belong to the target property.');
    }

    if (dto.roomId && Types.ObjectId.isValid(dto.roomId)) {
      if (!bed.roomId.equals(new Types.ObjectId(dto.roomId))) {
        throw new BedUnavailableError('Selected bed does not belong to the specified room.');
      }
    }

    if (bed.status !== 'available') {
      throw new BedUnavailableError(`Selected bed is currently ${bed.status} and cannot be booked.`);
    }

    // 3. Idempotency Check (SRS §7.5, §9.2)
    if (dto.idempotencyKey) {
      const existing = await BookingModel.findOne({
        studentId: studentObjId,
        idempotencyKey: dto.idempotencyKey,
        isDeleted: { $ne: true },
      });

      if (existing) {
        const [prop, bRecord, roomRecord] = await Promise.all([
          PropertyModel.findById(existing.propertyId).select('_id name slug city locality address').lean(),
          BedModel.findById(existing.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
          RoomModel.findById(bed.roomId).select('_id roomNumber sharingType capacity').lean(),
        ]);
        const bedWithRoom = bRecord ? {
          ...bRecord,
          roomNumber: roomRecord?.roomNumber,
          sharingType: roomRecord?.sharingType,
        } : undefined;
        return this.sanitizeBooking(existing, prop, bedWithRoom);
      }
    }

    // 4. Validate optional associations (Enquiry, Visit)
    if (dto.enquiryId) {
      if (!Types.ObjectId.isValid(dto.enquiryId)) {
        throw new InvalidAssociationError('Invalid Enquiry ID format.');
      }
      const enquiry = await EnquiryModel.findOne({
        _id: new Types.ObjectId(dto.enquiryId),
        isDeleted: { $ne: true },
      }).lean();

      if (!enquiry || !enquiry.studentId.equals(studentObjId) || !enquiry.propertyId.equals(propObjId)) {
        throw new InvalidAssociationError('Enquiry does not match the requesting student or property.');
      }
    }

    if (dto.visitId) {
      if (!Types.ObjectId.isValid(dto.visitId)) {
        throw new InvalidAssociationError('Invalid Visit ID format.');
      }
      const visit = await VisitModel.findOne({
        _id: new Types.ObjectId(dto.visitId),
        isDeleted: { $ne: true },
      }).lean();

      if (!visit || !visit.studentId.equals(studentObjId) || !visit.propertyId.equals(propObjId)) {
        throw new InvalidAssociationError('Visit does not match the requesting student or property.');
      }
    }

    // 5. Date Validation
    const requestedStart = new Date(dto.requestedStart);
    const requestedEnd = new Date(dto.requestedEnd);

    if (isNaN(requestedStart.getTime()) || isNaN(requestedEnd.getTime()) || requestedEnd <= requestedStart) {
      throw new Error('Invalid booking dates: requestedEnd must be strictly after requestedStart.');
    }

    // 6. Concurrency & Overlapping Booking Conflict Prevention with Mandatory Atomic Transaction (SRS §8.5, §9.2)
    let createdBooking: SanitizedBooking;
    try {
      createdBooking = await withRequiredTransaction(async (session) => {
        // Re-check idempotency inside transaction before acquiring lock
        if (dto.idempotencyKey) {
          const existingIdempotent = await BookingModel.findOne({
            studentId: studentObjId,
            idempotencyKey: dto.idempotencyKey,
            isDeleted: { $ne: true },
          })
            .session(session)
            .lean();

          if (existingIdempotent) {
            return this.sanitizeBooking(existingIdempotent, property, bed);
          }
        }

        // Concurrency lock strategy: Atomically acquire a write intent lock on the target Bed document
        // within the current transaction session, requiring status === 'available'.
        const lockedBed = await BedModel.findOneAndUpdate(
          {
            _id: bedObjId,
            status: 'available',
            isDeleted: { $ne: true },
          },
          { $inc: { __v: 1 } },
          { session, new: true }
        );

        if (!lockedBed) {
          throw new BedUnavailableError('Target bed is not available for booking.');
        }

        // Reject if an active tenant allocation already occupies this bed
        const activeAllocation = await AllocationModel.findOne({
          bedId: bedObjId,
          status: 'active',
          isDeleted: { $ne: true },
        })
          .session(session)
          .lean();

        if (activeAllocation) {
          throw new BedUnavailableError('Target bed already has an active tenant allocation.');
        }

        // Re-verify overlapping booking conflicts inside session with serialized write isolation
        const conflictingBooking = await BookingModel.findOne({
          bedId: bedObjId,
          status: { $in: ['requested', 'accepted', 'confirmed', 'checked_in'] },
          isDeleted: { $ne: true },
          requestedStart: { $lt: requestedEnd },
          requestedEnd: { $gt: requestedStart },
        })
          .session(session)
          .lean();

        if (conflictingBooking) {
          throw new BookingConflictError(
            'Bed is already requested or booked for the specified dates. Overlapping reservations are not permitted.'
          );
        }

        // 7. Atomic Creation of Booking, Timeline Event, and Audit Log (SRS Table 10, Table 26)
        const now = new Date();
        const booking = new BookingModel({
          studentId: studentObjId,
          ownerId: property.ownerId,
          propertyId: propObjId,
          bedId: bedObjId,
          requestedStart,
          requestedEnd,
          status: 'requested',
          idempotencyKey: dto.idempotencyKey,
          enquiryId: dto.enquiryId ? new Types.ObjectId(dto.enquiryId) : undefined,
          visitId: dto.visitId ? new Types.ObjectId(dto.visitId) : undefined,
          notes: dto.notes,
          isDeleted: false,
        });

        await booking.save({ session });

        const [event] = await BookingEventModel.create(
          [
            {
              bookingId: booking._id,
              fromStatus: 'requested',
              toStatus: 'requested',
              actorId: studentObjId,
              reason: dto.notes || 'Booking request submitted by student',
              occurredAt: now,
            },
          ],
          { session }
        );

        await AuditLogModel.create(
          [
            {
              actorId: studentObjId,
              activeRole: ROLE_KEYS.STUDENT_TENANT,
              action: 'BOOKING_CREATED',
              entityType: 'Booking',
              entityId: booking._id.toString(),
              after: {
                status: 'requested',
                propertyId: propObjId.toString(),
                bedId: bedObjId.toString(),
                requestedStart,
                requestedEnd,
              },
              occurredAt: now,
            },
          ],
          { session }
        );

        const timeline: SanitizedBookingEvent[] = [
          {
            id: event._id.toString(),
            bookingId: event.bookingId.toString(),
            fromStatus: event.fromStatus,
            toStatus: event.toStatus,
            actorId: event.actorId.toString(),
            reason: event.reason,
            occurredAt: event.occurredAt,
          },
        ];

        let bedWithRoom: any = bed;
        if (bed && bed.roomId) {
          const roomDoc = await RoomModel.findById(bed.roomId)
            .select('_id roomNumber sharingType capacity')
            .session(session)
            .lean();
          if (roomDoc) {
            bedWithRoom = {
              ...bed,
              roomNumber: roomDoc.roomNumber,
              sharingType: roomDoc.sharingType,
            };
          }
        }

        return this.sanitizeBooking(booking, property, bedWithRoom, undefined, timeline);
      });
    } catch (error: any) {
      // Idempotency race fallback: if two identical requests with the same idempotencyKey raced,
      // return the already-persisted booking record.
      if (error?.code === 11000 && dto.idempotencyKey) {
        const existingIdempotent = await BookingModel.findOne({
          studentId: studentObjId,
          idempotencyKey: dto.idempotencyKey,
          isDeleted: { $ne: true },
        }).lean();

        if (existingIdempotent) {
          return this.sanitizeBooking(existingIdempotent, property, bed);
        }
      }
      throw error;
    }

    // Notify hostel owner of the new booking request (post-commit)
    void NotificationService.notifyUser(
      property.ownerId,
      'booking_request',
      'New Booking Request Received',
      `A new bed reservation was submitted for ${property.name} (Bed: ${bed.bedCode}). Move-in: ${requestedStart.toISOString().split('T')[0]}.`,
      'booking',
      createdBooking.id
    );

    return createdBooking;
  }

  /**
   * Release a bed back to 'available' when a booking is rejected/cancelled,
   * only if the bed is currently 'booked' and has no active allocations or other active bookings.
   */
  private static async releaseBedIfNoActiveCommitments(
    bedId: Types.ObjectId,
    excludeBookingId: Types.ObjectId,
    session: ClientSession
  ): Promise<void> {
    const [activeAllocation, otherActiveBooking] = await Promise.all([
      AllocationModel.findOne({
        bedId,
        status: 'active',
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean(),
      BookingModel.findOne({
        _id: { $ne: excludeBookingId },
        bedId,
        status: { $in: ['accepted', 'confirmed', 'checked_in'] },
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean(),
    ]);

    if (!activeAllocation && !otherActiveBooking) {
      await BedModel.findOneAndUpdate(
        {
          _id: bedId,
          status: 'booked',
          isDeleted: { $ne: true },
        },
        {
          $set: { status: 'available' },
          $inc: { __v: 1 },
        },
        { session }
      );
    }
  }

  /**
   * Derive physical check-in / occupancy status from booking lifecycle & tenant allocation signals.
   */
  private static deriveCheckInStatus(
    status: BookingStatus,
    requestedStart?: Date | string,
    occupancy?: {
      hasActiveAllocation?: boolean;
      hasCompletedAllocation?: boolean;
      hasMovedOutTenant?: boolean;
    }
  ): BookingCheckInStatus | null {
    if (status === 'cancelled' || status === 'rejected') {
      return null;
    }
    if (
      status === 'completed' ||
      occupancy?.hasMovedOutTenant ||
      (occupancy?.hasCompletedAllocation && !occupancy?.hasActiveAllocation)
    ) {
      return 'checked_out';
    }
    if (status === 'checked_in' || occupancy?.hasActiveAllocation) {
      return 'checked_in';
    }
    const startOfTodayUtc = new Date();
    startOfTodayUtc.setUTCHours(0, 0, 0, 0);
    if (status === 'confirmed' && requestedStart && new Date(requestedStart) >= startOfTodayUtc) {
      return 'upcoming';
    }
    return 'pending_checkin';
  }

  /**
   * Build inclusive UTC date-range query expression for YYYY-MM-DD / ISO inputs.
   */
  private static buildDateRangeFilter(fromStr?: string, toStr?: string): Record<string, Date> | null {
    if (!fromStr && !toStr) return null;
    const range: Record<string, Date> = {};
    if (fromStr) {
      range.$gte = new Date(fromStr);
    }
    if (toStr) {
      const end = new Date(toStr);
      if (toStr.endsWith('T00:00:00.000Z')) {
        end.setUTCHours(23, 59, 59, 999);
      }
      range.$lte = end;
    }
    return range;
  }

  /**
   * Resolve caller's base MongoDB scope filter for bookings & authorized property IDs.
   */
  private static async resolveScopedBookingFilter(
    userContext: UserAuthorizationContext
  ): Promise<{
    hasAccess: boolean;
    baseFilter: Record<string, any>;
    scopedPropertyIds?: Types.ObjectId[];
    isStudentCaller: boolean;
  }> {
    const baseFilter: Record<string, any> = { isDeleted: { $ne: true } };

    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      baseFilter.studentId = new Types.ObjectId(userContext.internalUserId);
      return { hasAccess: true, baseFilter, isStudentCaller: true };
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      const owned = await PropertyModel.find({
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();
      const ids = owned.map((p) => p._id);
      if (ids.length === 0) {
        return { hasAccess: false, baseFilter, scopedPropertyIds: [], isStudentCaller: false };
      }
      baseFilter.propertyId = { $in: ids };
      return { hasAccess: true, baseFilter, scopedPropertyIds: ids, isStudentCaller: false };
    }

    if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeIds.length === 0) {
        return { hasAccess: false, baseFilter, scopedPropertyIds: [], isStudentCaller: false };
      }
      if (scopeType === 'assigned_property') {
        const assignedPropIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        if (assignedPropIds.length === 0) {
          return { hasAccess: false, baseFilter, scopedPropertyIds: [], isStudentCaller: false };
        }
        baseFilter.propertyId = { $in: assignedPropIds };
        return {
          hasAccess: true,
          baseFilter,
          scopedPropertyIds: assignedPropIds,
          isStudentCaller: false,
        };
      }
      const cityRegex = buildCitiesRegex(scopeIds);
      const cityProperties = await PropertyModel.find({
        city: cityRegex ? cityRegex : { $in: scopeIds },
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();
      const cityPropIds = cityProperties.map((p) => p._id);
      if (cityPropIds.length === 0) {
        return { hasAccess: false, baseFilter, scopedPropertyIds: [], isStudentCaller: false };
      }
      baseFilter.propertyId = { $in: cityPropIds };
      return { hasAccess: true, baseFilter, scopedPropertyIds: cityPropIds, isStudentCaller: false };
    }

    if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = (userContext.activeRoleAssignment.scopeIds || [])
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (assignedPropIds.length === 0) {
        return { hasAccess: false, baseFilter, scopedPropertyIds: [], isStudentCaller: false };
      }
      baseFilter.propertyId = { $in: assignedPropIds };
      return {
        hasAccess: true,
        baseFilter,
        scopedPropertyIds: assignedPropIds,
        isStudentCaller: false,
      };
    }

    if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      return { hasAccess: true, baseFilter, isStudentCaller: false };
    }

    return { hasAccess: false, baseFilter, isStudentCaller: false };
  }

  /**
   * Build empty statusCounts summary object.
   */
  private static createEmptyStatusCounts(): BookingStatusCounts {
    return {
      all: 0,
      requested: 0,
      accepted: 0,
      confirmed: 0,
      checked_in: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
    };
  }

  /**
   * Fetch scoped metadata (status counts, filterable properties, and room types) in parallel.
   */
  private static async loadScopedBookingMeta(
    baseFilter: Record<string, any>,
    scopedPropertyIds: Types.ObjectId[] | undefined,
    isStudentCaller: boolean
  ): Promise<{ statusCounts: BookingStatusCounts; filterOptions: BookingFilterOptions }> {
    const propertyQueryFilter: Record<string, any> = { isDeleted: { $ne: true } };
    let effectivePropIds = scopedPropertyIds;

    if (isStudentCaller) {
      effectivePropIds = (await BookingModel.distinct('propertyId', baseFilter)) as Types.ObjectId[];
      propertyQueryFilter._id = { $in: effectivePropIds };
    } else if (scopedPropertyIds) {
      propertyQueryFilter._id = { $in: scopedPropertyIds };
    }

    const roomFilter: Record<string, any> = { isDeleted: { $ne: true } };
    if (effectivePropIds) {
      roomFilter.propertyId = { $in: effectivePropIds };
    }

    const [statusAgg, properties, rawRoomTypes] = await Promise.all([
      BookingModel.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      PropertyModel.find(propertyQueryFilter)
        .select('_id name city')
        .sort({ name: 1 })
        .lean(),
      RoomModel.distinct('sharingType', roomFilter),
    ]);

    const statusCounts = this.createEmptyStatusCounts();
    for (const row of statusAgg) {
      const key = row._id as BookingStatus;
      if (key in statusCounts) {
        (statusCounts as unknown as Record<string, number>)[key] = row.count;
      }
      statusCounts.all += row.count;
    }

    const roomTypeSet = new Set<string>();
    for (const rt of rawRoomTypes) {
      if (typeof rt === 'string' && rt.trim()) {
        roomTypeSet.add(rt.trim().toLowerCase());
      }
    }

    return {
      statusCounts,
      filterOptions: {
        properties: properties.map((p) => ({
          id: p._id.toString(),
          name: p.name,
          city: p.city,
        })),
        roomTypes: Array.from(roomTypeSet).sort(),
      },
    };
  }

  /**
   * List bookings visible within caller's authorized scope with full MongoDB filtering, sorting, and pagination (SRS Table 11, Table 22).
   */
  public static async listBookings(
    userContext: UserAuthorizationContext,
    query: BookingQueryDto
  ): Promise<BookingListResult> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const scope = await this.resolveScopedBookingFilter(userContext);
    if (!scope.hasAccess) {
      return {
        bookings: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
        statusCounts: this.createEmptyStatusCounts(),
        filterOptions: { properties: [], roomTypes: [] },
      };
    }

    const { baseFilter, scopedPropertyIds, isStudentCaller } = scope;
    const metaPromise = this.loadScopedBookingMeta(baseFilter, scopedPropertyIds, isStudentCaller);

    const mongoFilter: Record<string, any> = { ...baseFilter };

    // Property scope enforcement against user-supplied propertyId parameter
    if (query.propertyId) {
      const requestedPropId = new Types.ObjectId(query.propertyId);
      if (scopedPropertyIds && !scopedPropertyIds.some((id) => id.equals(requestedPropId))) {
        const meta = await metaPromise;
        return {
          bookings: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
          ...meta,
        };
      }
      mongoFilter.propertyId = requestedPropId;
    }

    if (query.bedId) {
      mongoFilter.bedId = new Types.ObjectId(query.bedId);
    }

    if (query.status) {
      mongoFilter.status = query.status;
    } else if (query.statusGroup === 'cancelled_rejected') {
      mongoFilter.status = { $in: ['cancelled', 'rejected'] };
    }

    const createdRange = this.buildDateRangeFilter(query.requestedFrom, query.requestedTo);
    if (createdRange) mongoFilter.createdAt = createdRange;

    const checkInRange = this.buildDateRangeFilter(query.checkInFrom, query.checkInTo);
    if (checkInRange) mongoFilter.requestedStart = checkInRange;

    const checkOutRange = this.buildDateRangeFilter(query.checkOutFrom, query.checkOutTo);
    if (checkOutRange) mongoFilter.requestedEnd = checkOutRange;

    const startOfTodayUtc = new Date();
    startOfTodayUtc.setUTCHours(0, 0, 0, 0);

    const pipeline: any[] = [
      { $match: mongoFilter },
      { $lookup: { from: 'beds', localField: 'bedId', foreignField: '_id', as: 'bedDoc' } },
      { $unwind: { path: '$bedDoc', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'rooms', localField: 'bedDoc.roomId', foreignField: '_id', as: 'roomDoc' } },
      { $unwind: { path: '$roomDoc', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'properties', localField: 'propertyId', foreignField: '_id', as: 'propertyDoc' } },
      { $unwind: { path: '$propertyDoc', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'studentDoc' } },
      { $unwind: { path: '$studentDoc', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'tenants',
          let: { bId: '$_id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ['$bookingId', '$$bId'] }, { $ne: ['$isDeleted', true] }] } } },
            { $project: { _id: 1, status: 1 } },
          ],
          as: 'tenantDocs',
        },
      },
      {
        $lookup: {
          from: 'allocations',
          let: { tIds: '$tenantDocs._id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $in: ['$tenantId', '$$tIds'] }, { $ne: ['$isDeleted', true] }] } } },
            { $project: { status: 1 } },
          ],
          as: 'allocationDocs',
        },
      },
      {
        $addFields: {
          hasActiveAllocation: {
            $gt: [
              {
                $size: {
                  $filter: { input: '$allocationDocs', as: 'a', cond: { $eq: ['$$a.status', 'active'] } },
                },
              },
              0,
            ],
          },
          hasCompletedAllocation: {
            $gt: [
              {
                $size: {
                  $filter: { input: '$allocationDocs', as: 'a', cond: { $eq: ['$$a.status', 'completed'] } },
                },
              },
              0,
            ],
          },
          hasMovedOutTenant: {
            $gt: [
              {
                $size: {
                  $filter: { input: '$tenantDocs', as: 't', cond: { $eq: ['$$t.status', 'moved_out'] } },
                },
              },
              0,
            ],
          },
        },
      },
      {
        $addFields: {
          derivedCheckInStatus: {
            $switch: {
              branches: [
                {
                  case: { $in: ['$status', ['cancelled', 'rejected']] },
                  then: 'not_applicable',
                },
                {
                  case: {
                    $or: [
                      { $eq: ['$status', 'completed'] },
                      '$hasMovedOutTenant',
                      { $and: ['$hasCompletedAllocation', { $not: '$hasActiveAllocation' }] },
                    ],
                  },
                  then: 'checked_out',
                },
                {
                  case: { $or: [{ $eq: ['$status', 'checked_in'] }, '$hasActiveAllocation'] },
                  then: 'checked_in',
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$status', 'confirmed'] },
                      { $gte: ['$requestedStart', startOfTodayUtc] },
                    ],
                  },
                  then: 'upcoming',
                },
              ],
              default: 'pending_checkin',
            },
          },
          bookingIdStr: { $toString: '$_id' },
          hasStart: { $cond: [{ $ne: ['$requestedStart', null] }, 0, 1] },
          hasRent: { $cond: [{ $isNumber: '$bedDoc.rentAmountMinor' }, 0, 1] },
        },
      },
    ];

    const postJoinMatch: Record<string, any> = {};
    if (query.roomType) {
      postJoinMatch['roomDoc.sharingType'] = {
        $regex: new RegExp(`^${escapeRegex(query.roomType)}$`, 'i'),
      };
    }

    if (query.checkInStatus) {
      if (query.checkInStatus === 'pending_checkin') {
        postJoinMatch.derivedCheckInStatus = { $in: ['pending_checkin', 'upcoming'] };
      } else {
        postJoinMatch.derivedCheckInStatus = query.checkInStatus;
      }
    }

    if (query.search) {
      const searchRx = new RegExp(escapeRegex(query.search), 'i');
      const searchClauses: Record<string, any>[] = [
        { bookingIdStr: searchRx },
        { 'propertyDoc.name': searchRx },
        { 'propertyDoc.city': searchRx },
        { 'propertyDoc.locality': searchRx },
        { 'bedDoc.bedCode': searchRx },
        { 'roomDoc.roomNumber': searchRx },
      ];
      if (!isStudentCaller) {
        searchClauses.push(
          { 'studentDoc.displayName': searchRx },
          { 'studentDoc.email': searchRx },
          { 'studentDoc.phone': searchRx }
        );
      }
      postJoinMatch.$or = searchClauses;
    }

    if (Object.keys(postJoinMatch).length > 0) {
      pipeline.push({ $match: postJoinMatch });
    }

    const sortStage: Record<string, 1 | -1> = (() => {
      switch (query.sortBy) {
        case 'oldest':
          return { createdAt: 1, _id: 1 } as Record<string, 1 | -1>;
        case 'checkin_asc':
          return { hasStart: 1, requestedStart: 1, createdAt: -1 } as Record<string, 1 | -1>;
        case 'checkin_desc':
          return { hasStart: 1, requestedStart: -1, createdAt: -1 } as Record<string, 1 | -1>;
        case 'rent_desc':
          return { hasRent: 1, 'bedDoc.rentAmountMinor': -1, createdAt: -1 } as Record<string, 1 | -1>;
        case 'rent_asc':
          return { hasRent: 1, 'bedDoc.rentAmountMinor': 1, createdAt: -1 } as Record<string, 1 | -1>;
        case 'newest':
        default:
          return { createdAt: -1, _id: -1 } as Record<string, 1 | -1>;
      }
    })();

    pipeline.push({ $sort: sortStage });
    pipeline.push({
      $facet: {
        totalCount: [{ $count: 'count' }],
        items: [{ $skip: skip }, { $limit: limit }],
      },
    });

    const [aggRes, meta] = await Promise.all([
      BookingModel.aggregate(pipeline),
      metaPromise,
    ]);

    const facetResult = aggRes[0] || { totalCount: [], items: [] };
    const total = facetResult.totalCount[0]?.count ?? 0;
    const rawItems = facetResult.items || [];

    const sanitized: SanitizedBooking[] = rawItems.map((row: any) => {
      const bed = row.bedDoc
        ? {
            ...row.bedDoc,
            roomNumber: row.roomDoc?.roomNumber,
            sharingType: row.roomDoc?.sharingType,
          }
        : undefined;
      const stu = isStudentCaller ? undefined : row.studentDoc;
      const resolvedCheckInStatus: BookingCheckInStatus | null =
        row.derivedCheckInStatus === 'not_applicable'
          ? null
          : (row.derivedCheckInStatus as BookingCheckInStatus);

      return this.sanitizeBooking(
        row as unknown as IBooking,
        row.propertyDoc,
        bed,
        stu,
        undefined,
        resolvedCheckInStatus
      );
    });

    return {
      bookings: sanitized,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      ...meta,
    };
  }

  /**
   * Retrieve a single booking by ID with scope enforcement and anti-probing 404 (SRS Table 22).
   */
  public static async getBookingById(
    bookingId: string,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBooking> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BookingNotFoundError();
    }

    const booking = await BookingModel.findOne({
      _id: new Types.ObjectId(bookingId),
      isDeleted: { $ne: true },
    }).lean();

    if (!booking) {
      throw new BookingNotFoundError();
    }

    // Role & Scope verification with 404 ID-probing mitigation (SRS §5.3)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (booking.studentId.toString() !== userContext.internalUserId) {
        throw new BookingNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: booking.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new BookingNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new BookingNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const scopeType = userContext.activeRoleAssignment?.scopeType;
        const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
        if (scopeType === 'assigned_property') {
          if (!scopeIds.includes(property._id.toString())) {
            throw new BookingNotFoundError();
          }
        } else {
          if (!scopeIds.includes(property.city)) {
            throw new BookingNotFoundError();
          }
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new BookingNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new BookingNotFoundError();
      }
    }

    // Fetch related records and timeline
    const [property, bed, student, rawEvents] = await Promise.all([
      PropertyModel.findById(booking.propertyId).select('_id name slug city locality address').lean(),
      BedModel.findById(booking.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      UserModel.findById(booking.studentId).select('_id displayName email phone').lean(),
      BookingEventModel.find({ bookingId: booking._id }).sort({ occurredAt: 1 }).lean(),
    ]);

    let bedWithRoom = bed as any;
    if (bed && bed.roomId) {
      const room = await RoomModel.findById(bed.roomId).select('_id roomNumber sharingType capacity').lean();
      if (room) {
        bedWithRoom = {
          ...bed,
          roomNumber: room.roomNumber,
          sharingType: room.sharingType,
        };
      }
    }

    const timeline: SanitizedBookingEvent[] = rawEvents.map((e) => ({
      id: e._id.toString(),
      bookingId: e.bookingId.toString(),
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorId: e.actorId.toString(),
      reason: e.reason,
      occurredAt: e.occurredAt,
    }));

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    return this.sanitizeBooking(
      booking as unknown as IBooking,
      property,
      bedWithRoom,
      isStudentCaller ? undefined : student,
      timeline
    );
  }

  /**
   * Decide on a booking request (accept or reject) strictly adhering to SRS Table 10 and Table 22.
   */
  public static async decideBooking(
    bookingId: string,
    dto: BookingDecisionDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBooking> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BookingNotFoundError();
    }

    // Students cannot decide on booking requests
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      throw new UnauthorizedBookingAccessError('Students are not authorized to issue booking decisions.');
    }

    const booking = await BookingModel.findOne({
      _id: new Types.ObjectId(bookingId),
      isDeleted: { $ne: true },
    });

    if (!booking) {
      throw new BookingNotFoundError();
    }

    // Scope verification (Owner or authorized staff)
    const property = await PropertyModel.findOne({
      _id: booking.propertyId,
      isDeleted: { $ne: true },
    }).lean();

    if (!property) {
      throw new BookingNotFoundError();
    }

    if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      if (property.ownerId.toString() !== userContext.internalUserId) {
        throw new BookingNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeType === 'assigned_property') {
        if (!scopeIds.includes(property._id.toString())) {
          throw new BookingNotFoundError();
        }
      } else {
        if (!isCityInAssignedScope(property.city, scopeIds)) {
          throw new BookingNotFoundError();
        }
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (!assignedPropIds.includes(property._id.toString())) {
        throw new BookingNotFoundError();
      }
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Allowed
    } else {
      throw new BookingNotFoundError();
    }

    // State Machine Check (SRS Table 10): only 'requested' can transition to 'accepted' or 'rejected'
    if (booking.status !== 'requested') {
      throw new InvalidBookingWorkflowStateError(
        `Cannot decide on booking in status '${booking.status}'. Only 'requested' bookings can be accepted or rejected.`
      );
    }

    const prevStatus = booking.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);
    const now = new Date();

    const updatedBooking = await withRequiredTransaction(async (session) => {
      const lockedBooking = await BookingModel.findOneAndUpdate(
        {
          _id: booking._id,
          status: 'requested',
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, new: true }
      );

      if (!lockedBooking) {
        throw new InvalidBookingWorkflowStateError(
          `Cannot decide on booking in status '${booking.status}'. Only 'requested' bookings can be accepted or rejected.`
        );
      }

      if (dto.decision === 'accept') {
        // Acquire write lock on the target bed and transition it to 'booked'
        const lockedBed = await BedModel.findOneAndUpdate(
          {
            _id: lockedBooking.bedId,
            status: { $in: ['available', 'booked'] },
            isDeleted: { $ne: true },
          },
          {
            $set: { status: 'booked' },
            $inc: { __v: 1 },
          },
          { session, new: true }
        );

        if (!lockedBed) {
          throw new BedUnavailableError('Target bed is no longer available for booking acceptance.');
        }

        // Ensure no active allocation occupies the bed
        const activeAllocation = await AllocationModel.findOne({
          bedId: lockedBooking.bedId,
          status: 'active',
          isDeleted: { $ne: true },
        })
          .session(session)
          .lean();

        if (activeAllocation) {
          throw new BookingConflictError(
            'Cannot accept booking: bed already has an active tenant allocation.'
          );
        }

        // Check for concurrent acceptance conflicts on the same bed and dates
        const conflict = await BookingModel.findOne({
          _id: { $ne: lockedBooking._id },
          bedId: lockedBooking.bedId,
          status: { $in: ['accepted', 'confirmed', 'checked_in'] },
          isDeleted: { $ne: true },
          requestedStart: { $lt: lockedBooking.requestedEnd },
          requestedEnd: { $gt: lockedBooking.requestedStart },
        })
          .session(session)
          .lean();

        if (conflict) {
          throw new BookingConflictError(
            'Cannot accept booking: bed has already been accepted or confirmed for overlapping dates.'
          );
        }

        lockedBooking.status = 'accepted';
        lockedBooking.decisionBy = actorId;
        lockedBooking.decidedAt = now;
        await lockedBooking.save({ session });

        await BookingEventModel.create(
          [
            {
              bookingId: lockedBooking._id,
              fromStatus: prevStatus,
              toStatus: 'accepted',
              actorId,
              reason: dto.reason || 'Booking request accepted by owner/staff',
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
              action: 'BOOKING_ACCEPTED',
              entityType: 'Booking',
              entityId: lockedBooking._id.toString(),
              scope: userContext.activeRoleAssignment?.scopeType,
              reason: dto.reason || 'Booking accepted',
              before: { status: prevStatus },
              after: {
                status: 'accepted',
                propertyId: lockedBooking.propertyId.toString(),
                bedId: lockedBooking.bedId.toString(),
              },
              occurredAt: now,
            },
          ],
          { session }
        );
      } else {
        // Reject
        lockedBooking.status = 'rejected';
        lockedBooking.decisionBy = actorId;
        lockedBooking.decidedAt = now;
        lockedBooking.rejectionReason = dto.reason;
        await lockedBooking.save({ session });

        await BookingEventModel.create(
          [
            {
              bookingId: lockedBooking._id,
              fromStatus: prevStatus,
              toStatus: 'rejected',
              actorId,
              reason: dto.reason || 'Booking request rejected by owner/staff',
              occurredAt: now,
            },
          ],
          { session }
        );

        await this.releaseBedIfNoActiveCommitments(lockedBooking.bedId, lockedBooking._id, session);

        await AuditLogModel.create(
          [
            {
              actorId,
              activeRole: userContext.activeRole,
              action: 'BOOKING_REJECTED',
              entityType: 'Booking',
              entityId: lockedBooking._id.toString(),
              scope: userContext.activeRoleAssignment?.scopeType,
              reason: dto.reason,
              before: { status: prevStatus },
              after: {
                status: 'rejected',
                propertyId: lockedBooking.propertyId.toString(),
                reason: dto.reason,
              },
              occurredAt: now,
            },
          ],
          { session }
        );
      }

      return lockedBooking;
    });

    const [bed, student, rawEvents] = await Promise.all([
      BedModel.findById(updatedBooking.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      UserModel.findById(updatedBooking.studentId).select('_id displayName email phone').lean(),
      BookingEventModel.find({ bookingId: updatedBooking._id }).sort({ occurredAt: 1 }).lean(),
    ]);

    let bedWithRoom = bed as any;
    if (bed && bed.roomId) {
      const room = await RoomModel.findById(bed.roomId).select('_id roomNumber sharingType capacity').lean();
      if (room) {
        bedWithRoom = {
          ...bed,
          roomNumber: room.roomNumber,
          sharingType: room.sharingType,
        };
      }
    }

    const timeline: SanitizedBookingEvent[] = rawEvents.map((e) => ({
      id: e._id.toString(),
      bookingId: e.bookingId.toString(),
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorId: e.actorId.toString(),
      reason: e.reason,
      occurredAt: e.occurredAt,
    }));

    // Notify student of owner decision (post-commit)
    if (dto.decision === 'accept') {
      void NotificationService.notifyUser(
        updatedBooking.studentId,
        'booking_confirmed',
        'Booking Request Accepted',
        `Your reservation request for ${property.name} (Bed: ${bed?.bedCode || 'Reserved'}) has been accepted by the hostel owner!`,
        'booking',
        updatedBooking._id
      );
    } else {
      void NotificationService.notifyUser(
        updatedBooking.studentId,
        'booking_cancelled',
        'Booking Request Rejected',
        `Your reservation request for ${property.name} was rejected${dto.reason ? ': ' + dto.reason : '.'}`,
        'booking',
        updatedBooking._id
      );
    }

    return this.sanitizeBooking(updatedBooking, property, bedWithRoom, student, timeline);
  }

  /**
   * Cancel a booking request with actor and reason (SRS Table 10, Table 22).
   */
  public static async cancelBooking(
    bookingId: string,
    dto: BookingCancelDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBooking> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BookingNotFoundError();
    }

    const booking = await BookingModel.findOne({
      _id: new Types.ObjectId(bookingId),
      isDeleted: { $ne: true },
    });

    if (!booking) {
      throw new BookingNotFoundError();
    }

    // Caller authorization
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (booking.studentId.toString() !== userContext.internalUserId) {
        throw new BookingNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: booking.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new BookingNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new BookingNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
        const scopeType = userContext.activeRoleAssignment?.scopeType;
        const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
        if (scopeType === 'assigned_property') {
          if (!scopeIds.includes(property._id.toString())) {
            throw new BookingNotFoundError();
          }
        } else {
          if (!isCityInAssignedScope(property.city, scopeIds)) {
            throw new BookingNotFoundError();
          }
        }
      } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
        const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
        if (!assignedPropIds.includes(property._id.toString())) {
          throw new BookingNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new BookingNotFoundError();
      }
    }

    // State machine check (SRS Table 10): only non-terminal states can be cancelled
    const cancellableStatuses: BookingStatus[] = ['requested', 'accepted', 'confirmed'];
    if (!cancellableStatuses.includes(booking.status)) {
      throw new InvalidBookingWorkflowStateError(
        `Cannot cancel booking in terminal status '${booking.status}'.`
      );
    }

    const prevStatus = booking.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);
    const now = new Date();

    const updatedBooking = await withRequiredTransaction(async (session) => {
      const lockedBooking = await BookingModel.findOneAndUpdate(
        {
          _id: booking._id,
          status: { $in: cancellableStatuses },
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, new: true }
      );

      if (!lockedBooking) {
        throw new InvalidBookingWorkflowStateError(
          `Cannot cancel booking in terminal status '${booking.status}'.`
        );
      }

      lockedBooking.status = 'cancelled';
      lockedBooking.cancelledBy = actorId;
      lockedBooking.cancelledAt = now;
      lockedBooking.cancellationReason = dto.reason;
      await lockedBooking.save({ session });

      await BookingEventModel.create(
        [
          {
            bookingId: lockedBooking._id,
            fromStatus: prevStatus,
            toStatus: 'cancelled',
            actorId,
            reason: dto.reason,
            occurredAt: now,
          },
        ],
        { session }
      );

      await this.releaseBedIfNoActiveCommitments(lockedBooking.bedId, lockedBooking._id, session);

      await AuditLogModel.create(
        [
          {
            actorId,
            activeRole: userContext.activeRole,
            action: 'BOOKING_CANCELLED',
            entityType: 'Booking',
            entityId: lockedBooking._id.toString(),
            scope: userContext.activeRoleAssignment?.scopeType,
            reason: dto.reason,
            before: { status: prevStatus },
            after: {
              status: 'cancelled',
              propertyId: lockedBooking.propertyId.toString(),
              reason: dto.reason,
            },
            occurredAt: now,
          },
        ],
        { session }
      );

      return lockedBooking;
    });

    const [property, bed, student, rawEvents] = await Promise.all([
      PropertyModel.findById(updatedBooking.propertyId).select('_id name slug city locality address').lean(),
      BedModel.findById(updatedBooking.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      UserModel.findById(updatedBooking.studentId).select('_id displayName email phone').lean(),
      BookingEventModel.find({ bookingId: updatedBooking._id }).sort({ occurredAt: 1 }).lean(),
    ]);

    let bedWithRoom = bed as any;
    if (bed && bed.roomId) {
      const room = await RoomModel.findById(bed.roomId).select('_id roomNumber sharingType capacity').lean();
      if (room) {
        bedWithRoom = {
          ...bed,
          roomNumber: room.roomNumber,
          sharingType: room.sharingType,
        };
      }
    }

    const timeline: SanitizedBookingEvent[] = rawEvents.map((e) => ({
      id: e._id.toString(),
      bookingId: e.bookingId.toString(),
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorId: e.actorId.toString(),
      reason: e.reason,
      occurredAt: e.occurredAt,
    }));

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    // Notify counterparty of booking cancellation (post-commit)
    if (isStudentCaller) {
      void NotificationService.notifyUser(
        updatedBooking.ownerId,
        'booking_cancelled',
        'Booking Cancelled by Resident',
        `Resident cancelled their booking for ${property?.name || 'Property'}${dto.reason ? ': ' + dto.reason : '.'}`,
        'booking',
        updatedBooking._id
      );
    } else {
      void NotificationService.notifyUser(
        updatedBooking.studentId,
        'booking_cancelled',
        'Booking Cancelled',
        `Your booking for ${property?.name || 'Property'} was cancelled${dto.reason ? ': ' + dto.reason : '.'}`,
        'booking',
        updatedBooking._id
      );
    }

    return this.sanitizeBooking(
      updatedBooking,
      property,
      bedWithRoom,
      isStudentCaller ? undefined : student,
      timeline
    );
  }

  /**
   * Confirm an accepted booking (SRS Table 10: accepted → confirmed).
   */
  public static async confirmBooking(
    bookingId: string,
    dto: BookingConfirmDto,
    userContext: UserAuthorizationContext
  ): Promise<SanitizedBooking> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BookingNotFoundError();
    }

    const booking = await BookingModel.findOne({
      _id: new Types.ObjectId(bookingId),
      isDeleted: { $ne: true },
    });

    if (!booking) {
      throw new BookingNotFoundError();
    }

    // Caller authorization
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      if (booking.studentId.toString() !== userContext.internalUserId) {
        throw new BookingNotFoundError();
      }
    } else {
      const property = await PropertyModel.findOne({
        _id: booking.propertyId,
        isDeleted: { $ne: true },
      }).lean();

      if (!property) {
        throw new BookingNotFoundError();
      }

      if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
        if (property.ownerId.toString() !== userContext.internalUserId) {
          throw new BookingNotFoundError();
        }
      } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
        // Allowed
      } else {
        throw new BookingNotFoundError();
      }
    }

    // State machine check (SRS Table 10)
    if (booking.status !== 'accepted') {
      throw new InvalidBookingWorkflowStateError(
        `Cannot confirm booking in status '${booking.status}'. Only 'accepted' bookings can be confirmed.`
      );
    }

    const prevStatus = booking.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);
    const now = new Date();

    const updatedBooking = await withRequiredTransaction(async (session) => {
      const lockedBooking = await BookingModel.findOneAndUpdate(
        {
          _id: booking._id,
          status: 'accepted',
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, new: true }
      );

      if (!lockedBooking) {
        throw new InvalidBookingWorkflowStateError(
          `Cannot confirm booking in status '${booking.status}'. Only 'accepted' bookings can be confirmed.`
        );
      }

      const lockedBed = await BedModel.findOneAndUpdate(
        {
          _id: lockedBooking.bedId,
          status: { $in: ['available', 'booked'] },
          isDeleted: { $ne: true },
        },
        {
          $set: { status: 'booked' },
          $inc: { __v: 1 },
        },
        { session, new: true }
      );

      if (!lockedBed) {
        throw new BedUnavailableError('Target bed is no longer available for booking confirmation.');
      }

      const activeAllocation = await AllocationModel.findOne({
        bedId: lockedBooking.bedId,
        status: 'active',
        isDeleted: { $ne: true },
      })
        .session(session)
        .lean();

      if (activeAllocation) {
        throw new BookingConflictError(
          'Cannot confirm booking: bed already has an active tenant allocation.'
        );
      }

      lockedBooking.status = 'confirmed';
      if (dto.notes) {
        lockedBooking.notes = dto.notes;
      }
      await lockedBooking.save({ session });

      await BookingEventModel.create(
        [
          {
            bookingId: lockedBooking._id,
            fromStatus: prevStatus,
            toStatus: 'confirmed',
            actorId,
            reason: dto.notes || 'Booking confirmed',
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
            action: 'BOOKING_CONFIRMED',
            entityType: 'Booking',
            entityId: lockedBooking._id.toString(),
            scope: userContext.activeRoleAssignment?.scopeType,
            reason: dto.notes || 'Booking confirmed',
            before: { status: prevStatus },
            after: {
              status: 'confirmed',
              propertyId: lockedBooking.propertyId.toString(),
              bedId: lockedBooking.bedId.toString(),
            },
            occurredAt: now,
          },
        ],
        { session }
      );

      return lockedBooking;
    });

    const [property, bed, student, rawEvents] = await Promise.all([
      PropertyModel.findById(updatedBooking.propertyId).select('_id name slug city locality address').lean(),
      BedModel.findById(updatedBooking.bedId).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      UserModel.findById(updatedBooking.studentId).select('_id displayName email phone').lean(),
      BookingEventModel.find({ bookingId: updatedBooking._id }).sort({ occurredAt: 1 }).lean(),
    ]);

    let bedWithRoom = bed as any;
    if (bed && bed.roomId) {
      const room = await RoomModel.findById(bed.roomId).select('_id roomNumber sharingType capacity').lean();
      if (room) {
        bedWithRoom = {
          ...bed,
          roomNumber: room.roomNumber,
          sharingType: room.sharingType,
        };
      }
    }

    const timeline: SanitizedBookingEvent[] = rawEvents.map((e) => ({
      id: e._id.toString(),
      bookingId: e.bookingId.toString(),
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorId: e.actorId.toString(),
      reason: e.reason,
      occurredAt: e.occurredAt,
    }));

    // Notify owner that student finalized/confirmed booking (post-commit)
    void NotificationService.notifyUser(
      updatedBooking.ownerId,
      'booking_confirmed',
      'Booking Confirmed by Resident',
      `Student has finalized and confirmed their reservation for ${property?.name || 'Property'}.`,
      'booking',
      updatedBooking._id
    );

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    return this.sanitizeBooking(
      updatedBooking,
      property,
      bedWithRoom,
      isStudentCaller ? undefined : student,
      timeline
    );
  }
}
