import { Types } from 'mongoose';
import { BookingModel, IBooking, BookingStatus } from '../../../database/models/bookings/Booking';
import { BookingEventModel, IBookingEvent } from '../../../database/models/bookings/BookingEvent';
import { PropertyModel } from '../../../database/models/properties/Property';
import { BedModel } from '../../../database/models/inventory/Bed';
import { RoomModel } from '../../../database/models/inventory/Room';
import { EnquiryModel } from '../../../database/models/enquiries/Enquiry';
import { VisitModel } from '../../../database/models/enquiries/Visit';
import { UserModel } from '../../../database/models/users/User';
import { NotificationService } from '../../notifications/services/notification.service';
import { withTransaction } from '../../../database/transaction';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import {
  SanitizedBooking,
  SanitizedBookingEvent,
  BookingListResult,
  BookingPaginationInfo,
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
    timeline?: SanitizedBookingEvent[]
  ): SanitizedBooking {
    return {
      id: booking._id.toString(),
      studentId: booking.studentId.toString(),
      ownerId: booking.ownerId.toString(),
      propertyId: booking.propertyId.toString(),
      bedId: booking.bedId.toString(),
      requestedStart: booking.requestedStart,
      requestedEnd: booking.requestedEnd,
      status: booking.status,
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

    // 6. Concurrency & Overlapping Booking Conflict Prevention with Atomic Transaction (SRS §8.5, §9.2)
    const createdBooking = await withTransaction(async (session) => {
      // Concurrency lock strategy: Atomically acquire a write intent lock on the target Bed document
      // within the current transaction session. This forces MongoDB to sequence competing concurrent booking
      // transactions trying to reserve the exact same bed, preventing write-skew anomalies!
      const lockedBed = await BedModel.findOneAndUpdate(
        {
          _id: bedObjId,
          status: { $nin: ['maintenance', 'blocked'] },
          isDeleted: { $ne: true },
        },
        { $inc: { __v: 1 } },
        { session, new: true }
      );

      if (!lockedBed) {
        throw new BedUnavailableError('Target bed could not be acquired or is under maintenance.');
      }

      // Re-verify conflicts inside session with serialized write isolation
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


      // 7. Atomic Creation of Booking and Initial Timeline Event (SRS Table 10, Table 26)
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
            occurredAt: new Date(),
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

    // Notify hostel owner of the new booking request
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
   * List bookings visible within caller's authorized scope (SRS Table 11, Table 22).
   */
  public static async listBookings(
    userContext: UserAuthorizationContext,
    query: BookingQueryDto
  ): Promise<BookingListResult> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const mongoFilter: Record<string, any> = {
      isDeleted: { $ne: true },
    };

    // 1. Role-based Scope Filtering (SRS Table 11)
    if (userContext.activeRole === ROLE_KEYS.STUDENT_TENANT) {
      // Student only sees their own bookings
      mongoFilter.studentId = new Types.ObjectId(userContext.internalUserId);
    } else if (userContext.activeRole === ROLE_KEYS.HOSTEL_OWNER) {
      // Owner only sees bookings for properties they own
      const ownedProperties = await PropertyModel.find({
        ownerId: new Types.ObjectId(userContext.internalUserId),
        isDeleted: { $ne: true },
      })
        .select('_id')
        .lean();

      const ownedIds = ownedProperties.map((p) => p._id);
      if (ownedIds.length === 0) {
        return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: ownedIds };
    } else if (userContext.activeRole === ROLE_KEYS.PLATFORM_MANAGER) {
      // Platform Manager only sees bookings for properties in assigned scope (city or property)
      const scopeType = userContext.activeRoleAssignment?.scopeType;
      const scopeIds = userContext.activeRoleAssignment?.scopeIds || [];
      if (scopeIds.length === 0) {
        return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }

      if (scopeType === 'assigned_property') {
        const assignedPropIds = scopeIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        if (assignedPropIds.length === 0) {
          return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
        mongoFilter.propertyId = { $in: assignedPropIds };
      } else {
        const cityProperties = await PropertyModel.find({
          city: { $in: scopeIds },
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean();

        const cityPropIds = cityProperties.map((p) => p._id);
        if (cityPropIds.length === 0) {
          return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
        mongoFilter.propertyId = { $in: cityPropIds };
      }
    } else if (userContext.activeRole === ROLE_KEYS.PROPERTY_MANAGER_WARDEN) {
      // Property Manager / Warden only sees bookings for assigned properties
      const assignedPropIds = userContext.activeRoleAssignment.scopeIds || [];
      if (assignedPropIds.length === 0) {
        return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      mongoFilter.propertyId = { $in: assignedPropIds.map((id) => new Types.ObjectId(id)) };
    } else if (userContext.activeRole === ROLE_KEYS.SUPER_ADMIN) {
      // Global monitor per Table 11
    } else {
      return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }

    // 2. Query filters
    if (query.propertyId) {
      const requestedPropId = new Types.ObjectId(query.propertyId);
      if (mongoFilter.propertyId && typeof mongoFilter.propertyId === 'object' && '$in' in mongoFilter.propertyId) {
        const allowedIds = (mongoFilter.propertyId as { $in: Types.ObjectId[] }).$in;
        if (!allowedIds.some((id) => id.equals(requestedPropId))) {
          return { bookings: [], pagination: { page, limit, total: 0, totalPages: 0 } };
        }
      }
      mongoFilter.propertyId = requestedPropId;
    }

    if (query.bedId) {
      mongoFilter.bedId = new Types.ObjectId(query.bedId);
    }

    if (query.status) {
      mongoFilter.status = query.status;
    }

    // 3. Paginated retrieval
    const [total, rawBookings] = await Promise.all([
      BookingModel.countDocuments(mongoFilter),
      BookingModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    if (rawBookings.length === 0) {
      return {
        bookings: [],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    // 4. Batch populate safe relationships
    const propertyIds = Array.from(new Set(rawBookings.map((b) => b.propertyId.toString())));
    const bedIds = Array.from(new Set(rawBookings.map((b) => b.bedId.toString())));
    const studentIds = Array.from(new Set(rawBookings.map((b) => b.studentId.toString())));

    const [properties, beds, students] = await Promise.all([
      PropertyModel.find({ _id: { $in: propertyIds } }).select('_id name slug city locality address').lean(),
      BedModel.find({ _id: { $in: bedIds } }).select('_id bedCode roomId rentAmountMinor depositAmountMinor').lean(),
      UserModel.find({ _id: { $in: studentIds } }).select('_id displayName email phone').lean(),
    ]);

    const roomIds = Array.from(new Set(beds.map((b) => (b.roomId ? b.roomId.toString() : '')).filter(Boolean)));
    const rooms = await RoomModel.find({ _id: { $in: roomIds } }).select('_id roomNumber sharingType capacity').lean();
    const roomMap = new Map(rooms.map((r) => [r._id.toString(), r]));

    const propMap = new Map(properties.map((p) => [p._id.toString(), p]));
    const bedMap = new Map(
      beds.map((b) => {
        const rm = b.roomId ? roomMap.get(b.roomId.toString()) : undefined;
        return [
          b._id.toString(),
          {
            ...b,
            roomNumber: rm?.roomNumber,
            sharingType: rm?.sharingType,
          },
        ];
      })
    );
    const studentMap = new Map(students.map((s) => [s._id.toString(), s]));

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    const sanitized: SanitizedBooking[] = rawBookings.map((b) => {
      const prop = propMap.get(b.propertyId.toString());
      const bed = bedMap.get(b.bedId.toString());
      const stu = isStudentCaller ? undefined : studentMap.get(b.studentId.toString());

      return this.sanitizeBooking(b as unknown as IBooking, prop, bed, stu);
    });

    return {
      bookings: sanitized,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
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

    // State Machine Check (SRS Table 10): only 'requested' can transition to 'accepted' or 'rejected'
    if (booking.status !== 'requested') {
      throw new InvalidBookingWorkflowStateError(
        `Cannot decide on booking in status '${booking.status}'. Only 'requested' bookings can be accepted or rejected.`
      );
    }

    const prevStatus = booking.status;
    const actorId = new Types.ObjectId(userContext.internalUserId);
    const now = new Date();

    if (dto.decision === 'accept') {
      // Check for concurrent acceptance conflicts on the same bed and dates
      const conflict = await BookingModel.findOne({
        _id: { $ne: booking._id },
        bedId: booking.bedId,
        status: { $in: ['accepted', 'confirmed', 'checked_in'] },
        isDeleted: { $ne: true },
        requestedStart: { $lt: booking.requestedEnd },
        requestedEnd: { $gt: booking.requestedStart },
      }).lean();

      if (conflict) {
        throw new BookingConflictError(
          'Cannot accept booking: bed has already been accepted or confirmed for overlapping dates.'
        );
      }

      booking.status = 'accepted';
      booking.decisionBy = actorId;
      booking.decidedAt = now;
      await booking.save();

      await BookingEventModel.create({
        bookingId: booking._id,
        fromStatus: prevStatus,
        toStatus: 'accepted',
        actorId,
        reason: dto.reason || 'Booking request accepted by owner/staff',
        occurredAt: now,
      });
    } else {
      // Reject
      booking.status = 'rejected';
      booking.decisionBy = actorId;
      booking.decidedAt = now;
      booking.rejectionReason = dto.reason;
      await booking.save();

      await BookingEventModel.create({
        bookingId: booking._id,
        fromStatus: prevStatus,
        toStatus: 'rejected',
        actorId,
        reason: dto.reason || 'Booking request rejected by owner/staff',
        occurredAt: now,
      });
    }

    const [bed, student, rawEvents] = await Promise.all([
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

    // Notify student of owner decision
    if (dto.decision === 'accept') {
      void NotificationService.notifyUser(
        booking.studentId,
        'booking_confirmed',
        'Booking Request Accepted',
        `Your reservation request for ${property.name} (Bed: ${bed?.bedCode || 'Reserved'}) has been accepted by the hostel owner!`,
        'booking',
        booking._id
      );
    } else {
      void NotificationService.notifyUser(
        booking.studentId,
        'booking_cancelled',
        'Booking Request Rejected',
        `Your reservation request for ${property.name} was rejected${dto.reason ? ': ' + dto.reason : '.'}`,
        'booking',
        booking._id
      );
    }

    return this.sanitizeBooking(booking, property, bedWithRoom, student, timeline);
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

    booking.status = 'cancelled';
    booking.cancelledBy = actorId;
    booking.cancelledAt = now;
    booking.cancellationReason = dto.reason;
    await booking.save();

    await BookingEventModel.create({
      bookingId: booking._id,
      fromStatus: prevStatus,
      toStatus: 'cancelled',
      actorId,
      reason: dto.reason,
      occurredAt: now,
    });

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

    // Notify owner that student finalized/confirmed booking
    void NotificationService.notifyUser(
      booking.ownerId,
      'booking_confirmed',
      'Booking Confirmed by Resident',
      `Student has finalized and confirmed their reservation for ${property?.name || 'Property'}.`,
      'booking',
      booking._id
    );

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    return this.sanitizeBooking(
      booking,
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

    booking.status = 'confirmed';
    if (dto.notes) {
      booking.notes = dto.notes;
    }
    await booking.save();

    await BookingEventModel.create({
      bookingId: booking._id,
      fromStatus: prevStatus,
      toStatus: 'confirmed',
      actorId,
      reason: dto.notes || 'Booking confirmed',
      occurredAt: now,
    });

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

    // Notify owner that student finalized/confirmed booking
    void NotificationService.notifyUser(
      booking.ownerId,
      'booking_confirmed',
      'Booking Confirmed by Resident',
      `Student has finalized and confirmed their reservation for ${property?.name || 'Property'}.`,
      'booking',
      booking._id
    );

    const isStudentCaller = userContext.activeRole === ROLE_KEYS.STUDENT_TENANT;

    return this.sanitizeBooking(
      booking,
      property,
      bedWithRoom,
      isStudentCaller ? undefined : student,
      timeline
    );
  }
}
