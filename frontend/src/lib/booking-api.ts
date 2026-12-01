/**
 * AV-Hostel Booking API Service
 * Aligned with backend /api/v1/bookings endpoints (SRS §4.5, §7.5, §8.5, Table 22).
 */

import { apiFetch, apiFetchEnvelope } from './api-client';
import {
  SanitizedBooking,
  CreateBookingPayload,
  BookingDecisionPayload,
  BookingCancelPayload,
  BookingConfirmPayload,
  BookingQueryOptions,
  BookingListResponse,
  BookingPaginationInfo,
  BookingStatusCounts,
  BookingFilterOptions,
} from '../types/booking';
import { ROLE_KEYS } from '../types/auth';

export const bookingApi = {
  /**
   * POST /api/v1/bookings
   * Create a booking request for an active property bed (strictly Student/Tenant role).
   */
  async createBooking(
    token: string,
    payload: CreateBookingPayload,
    activeRole: string = ROLE_KEYS.STUDENT_TENANT
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    const headers: Record<string, string> = {};
    if (payload.idempotencyKey) {
      headers['X-Idempotency-Key'] = payload.idempotencyKey;
    }

    return apiFetch<{ message: string; booking: SanitizedBooking }>('/api/v1/bookings', {
      method: 'POST',
      token,
      activeRole,
      headers,
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/v1/bookings
   * List bookings visible to the caller (Student, Owner, Super Admin).
   */
  async listBookings(
    token: string,
    query?: BookingQueryOptions,
    activeRole?: string
  ): Promise<BookingListResponse> {
    const params = new URLSearchParams();
    if (query?.propertyId) params.set('propertyId', query.propertyId);
    if (query?.bedId) params.set('bedId', query.bedId);
    if (query?.status) params.set('status', query.status);
    if (query?.statusGroup) params.set('statusGroup', query.statusGroup);
    if (query?.checkInStatus) params.set('checkInStatus', query.checkInStatus);
    if (query?.search?.trim()) params.set('search', query.search.trim());
    if (query?.roomType?.trim()) params.set('roomType', query.roomType.trim());
    if (query?.requestedFrom) params.set('requestedFrom', query.requestedFrom);
    if (query?.requestedTo) params.set('requestedTo', query.requestedTo);
    if (query?.checkInFrom) params.set('checkInFrom', query.checkInFrom);
    if (query?.checkInTo) params.set('checkInTo', query.checkInTo);
    if (query?.checkOutFrom) params.set('checkOutFrom', query.checkOutFrom);
    if (query?.checkOutTo) params.set('checkOutTo', query.checkOutTo);
    if (query?.sortBy) params.set('sortBy', query.sortBy);
    if (query?.page) params.set('page', String(query.page));
    if (query?.limit) params.set('limit', String(query.limit));

    const qs = params.toString();
    const env = await apiFetchEnvelope<SanitizedBooking[]>(`/api/v1/bookings${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      token,
      activeRole,
    });

    const dataRecord = env.data as unknown as Record<string, unknown> | undefined;
    const metaRecord = env.meta as Record<string, unknown> | undefined;
    const bookings = Array.isArray(env.data)
      ? env.data
      : Array.isArray(dataRecord?.bookings)
      ? (dataRecord?.bookings as SanitizedBooking[])
      : [];

    const pagination = (env.meta?.pagination || (dataRecord?.pagination as BookingPaginationInfo) || {
      page: query?.page || 1,
      limit: query?.limit || 20,
      total: bookings.length,
      totalPages: Math.ceil(bookings.length / (query?.limit || 20)) || 1,
    }) as BookingPaginationInfo;

    const statusCounts = (metaRecord?.statusCounts || dataRecord?.statusCounts) as
      | BookingStatusCounts
      | undefined;
    const filterOptions = (metaRecord?.filterOptions || dataRecord?.filterOptions) as
      | BookingFilterOptions
      | undefined;

    return { bookings, pagination, statusCounts, filterOptions };
  },

  /**
   * GET /api/v1/bookings/:id
   * Retrieve single booking with timeline and safe associations.
   */
  async getBooking(
    token: string,
    id: string,
    activeRole?: string
  ): Promise<SanitizedBooking> {
    return apiFetch<SanitizedBooking>(`/api/v1/bookings/${id}`, {
      method: 'GET',
      token,
      activeRole,
    });
  },

  /**
   * POST /api/v1/bookings/:id/decision
   * Decide on a booking request (accept or reject) — Owner/Staff action.
   */
  async decideBooking(
    token: string,
    id: string,
    payload: BookingDecisionPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    return apiFetch<{ message: string; booking: SanitizedBooking }>(`/api/v1/bookings/${id}/decision`, {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * Aliases for decideBooking
   */
  async submitDecision(
    token: string,
    id: string,
    payload: BookingDecisionPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    return bookingApi.decideBooking(token, id, payload, activeRole);
  },

  async recordDecision(
    token: string,
    id: string,
    payload: BookingDecisionPayload,
    activeRole: string = ROLE_KEYS.HOSTEL_OWNER
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    return bookingApi.decideBooking(token, id, payload, activeRole);
  },

  /**
   * POST /api/v1/bookings/:id/cancel
   * Cancel an active booking request (Student or Owner/Staff action).
   */
  async cancelBooking(
    token: string,
    id: string,
    payload: BookingCancelPayload,
    activeRole?: string
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    return apiFetch<{ message: string; booking: SanitizedBooking }>(`/api/v1/bookings/${id}/cancel`, {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },

  /**
   * POST /api/v1/bookings/:id/confirm
   * Confirm an accepted booking request.
   */
  async confirmBooking(
    token: string,
    id: string,
    payload: BookingConfirmPayload = {},
    activeRole?: string
  ): Promise<{ message: string; booking: SanitizedBooking }> {
    return apiFetch<{ message: string; booking: SanitizedBooking }>(`/api/v1/bookings/${id}/confirm`, {
      method: 'POST',
      token,
      activeRole,
      body: JSON.stringify(payload),
    });
  },
};
