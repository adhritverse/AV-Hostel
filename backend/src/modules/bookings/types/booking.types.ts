import { BookingStatus } from '../../../database/models/bookings/Booking';

export interface SanitizedBookingProperty {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality?: string;
  address?: string;
}

export interface SanitizedBookingBed {
  id: string;
  bedCode: string;
  roomId: string;
  roomNumber?: string;
  sharingType?: string;
  rentAmountMinor: number;
  depositAmountMinor: number;
}

export interface SanitizedBookingStudent {
  id: string;
  displayName: string;
  email: string;
  phone?: string;
}

export interface SanitizedBookingEvent {
  id: string;
  bookingId: string;
  fromStatus: BookingStatus;
  toStatus: BookingStatus;
  actorId: string;
  actorName?: string;
  reason?: string;
  occurredAt: Date;
}

export interface SanitizedBooking {
  id: string;
  studentId: string;
  ownerId: string;
  propertyId: string;
  bedId: string;
  requestedStart: Date;
  requestedEnd: Date;
  status: BookingStatus;
  decisionBy?: string;
  decidedAt?: Date;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledAt?: Date;
  idempotencyKey?: string;
  enquiryId?: string;
  visitId?: string;
  notes?: string;
  property?: SanitizedBookingProperty;
  bed?: SanitizedBookingBed;
  student?: SanitizedBookingStudent;
  timeline?: SanitizedBookingEvent[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingPaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BookingListResult {
  bookings: SanitizedBooking[];
  pagination: BookingPaginationInfo;
}
