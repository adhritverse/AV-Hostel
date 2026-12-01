import { BookingStatus } from '../../../database/models/bookings/Booking';

export type BookingCheckInStatus =
  | 'upcoming'
  | 'checked_in'
  | 'checked_out'
  | 'pending_checkin';

export type BookingSortBy =
  | 'newest'
  | 'oldest'
  | 'checkin_asc'
  | 'checkin_desc'
  | 'rent_desc'
  | 'rent_asc';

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
  checkInStatus?: BookingCheckInStatus | null;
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

export interface BookingStatusCounts {
  all: number;
  requested: number;
  accepted: number;
  confirmed: number;
  checked_in: number;
  completed: number;
  cancelled: number;
  rejected: number;
}

export interface BookingFilterPropertyOption {
  id: string;
  name: string;
  city: string;
}

export interface BookingFilterOptions {
  properties: BookingFilterPropertyOption[];
  roomTypes: string[];
}

export interface BookingListResult {
  bookings: SanitizedBooking[];
  pagination: BookingPaginationInfo;
  statusCounts?: BookingStatusCounts;
  filterOptions?: BookingFilterOptions;
}
