/**
 * AV-Hostel Booking Types
 * Aligned with backend/src/modules/bookings/types/booking.types.ts and SRS v1.1 Table 10, Table 11, Table 22, Table 26.
 */

export type BookingStatus =
  | 'requested'
  | 'accepted'
  | 'rejected'
  | 'confirmed'
  | 'cancelled'
  | 'checked_in'
  | 'completed';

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
  occurredAt: string | Date;
}

export interface SanitizedBooking {
  id: string;
  studentId: string;
  ownerId: string;
  propertyId: string;
  bedId: string;
  requestedStart: string | Date;
  requestedEnd: string | Date;
  status: BookingStatus;
  checkInStatus?: BookingCheckInStatus | null;
  decisionBy?: string;
  decidedAt?: string | Date;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledAt?: string | Date;
  idempotencyKey?: string;
  enquiryId?: string;
  visitId?: string;
  notes?: string;
  property?: SanitizedBookingProperty;
  bed?: SanitizedBookingBed;
  student?: SanitizedBookingStudent;
  timeline?: SanitizedBookingEvent[];
  createdAt: string | Date;
  updatedAt: string | Date;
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

export interface BookingListResponse {
  bookings: SanitizedBooking[];
  pagination: BookingPaginationInfo;
  statusCounts?: BookingStatusCounts;
  filterOptions?: BookingFilterOptions;
}

export interface CreateBookingPayload {
  propertyId: string;
  roomId?: string;
  bedId: string;
  requestedStart: string;
  requestedEnd: string;
  checkInDate?: string;
  checkOutDate?: string;
  idempotencyKey?: string;
  enquiryId?: string;
  visitId?: string;
  notes?: string;
}

export interface BookingDecisionPayload {
  decision: 'accept' | 'reject';
  reason?: string;
}

export interface BookingCancelPayload {
  reason: string;
}

export interface BookingConfirmPayload {
  notes?: string;
}

export interface BookingQueryOptions {
  propertyId?: string;
  bedId?: string;
  status?: BookingStatus;
  statusGroup?: 'cancelled_rejected';
  checkInStatus?: BookingCheckInStatus;
  search?: string;
  roomType?: string;
  requestedFrom?: string;
  requestedTo?: string;
  checkInFrom?: string;
  checkInTo?: string;
  checkOutFrom?: string;
  checkOutTo?: string;
  sortBy?: BookingSortBy;
  page?: number;
  limit?: number;
}
