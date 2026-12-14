'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { bookingApi } from '../../../lib/booking-api';
import {
  BOOKING_SORT_OPTIONS,
  BOOKING_STATUS_OPTIONS,
  BookingFilterState,
  CHECKIN_STATUS_OPTIONS,
  DEFAULT_BOOKING_FILTERS,
  DEFAULT_ROOM_TYPES,
  StatusFilterValue,
  buildBookingQueryOptions,
  getActiveBookingFilterChips,
  getOccupancyDisplay,
  removeSingleBookingFilter,
  validateBookingFilterDates,
} from '../../../lib/booking-filters';
import { formatMinorUnitsToInr, formatDate } from '../../../lib/format';
import {
  BookingFilterPropertyOption,
  BookingSortBy,
  BookingStatus,
  BookingStatusCounts,
  SanitizedBooking,
} from '../../../types/booking';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function BookingsWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isStudent, isSuperAdmin, isPlatformManager, isWarden } = usePermissions();

  const isManagementRole = isSuperAdmin || isPlatformManager || isOwner || isWarden;

  const [bookings, setBookings] = useState<SanitizedBooking[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<BookingStatusCounts | null>(null);
  const [availableProperties, setAvailableProperties] = useState<BookingFilterPropertyOption[]>([]);
  const [availableRoomTypes, setAvailableRoomTypes] = useState<string[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterValidationError, setFilterValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter & Sort State
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [draftFilters, setDraftFilters] = useState<BookingFilterState>(DEFAULT_BOOKING_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<BookingFilterState>(DEFAULT_BOOKING_FILTERS);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Detail & Action Modals
  const [selectedBookingForDetail, setSelectedBookingForDetail] =
    useState<SanitizedBooking | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const handleOpenBookingDetail = useCallback(
    async (b: SanitizedBooking) => {
      setSelectedBookingForDetail(b);
      if ('events' in b && Array.isArray((b as { events?: unknown[] }).events) && ((b as { events?: unknown[] }).events?.length ?? 0) > 0) return;
      setDetailLoading(true);
      try {
        const token = await getToken();
        if (!token) return;
        const full = await bookingApi.getBooking(b.id, token, activeRoleKey || undefined);
        setSelectedBookingForDetail(full);
      } catch {
        // Keep summary booking data if detail fetch fails
      } finally {
        setDetailLoading(false);
      }
    },
    [getToken, activeRoleKey]
  );
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const [decidingBooking, setDecidingBooking] = useState<SanitizedBooking | null>(null);
  const [decisionType, setDecisionType] = useState<'accept' | 'reject'>('accept');
  const [decisionReason, setDecisionReason] = useState('');
  const [isDeciding, setIsDeciding] = useState(false);

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const queryOptions = buildBookingQueryOptions(appliedFilters);
      const res = await bookingApi.listBookings(
        token,
        queryOptions,
        activeRoleKey || undefined
      );

      const items = Array.isArray(res)
        ? res
        : Array.isArray(res?.bookings)
        ? res.bookings
        : [];
      setBookings(items);
      setTotal(res?.pagination?.total ?? items.length);
      setTotalPages(Math.max(1, res?.pagination?.totalPages ?? 1));
      if (res?.statusCounts) setStatusCounts(res.statusCounts);
      if (res?.filterOptions?.properties) setAvailableProperties(res.filterOptions.properties);
      if (res?.filterOptions?.roomTypes) setAvailableRoomTypes(res.filterOptions.roomTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve bookings.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, appliedFilters, activeRoleKey]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadBookings();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadBookings]);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  // Derive fallback property & room type options cleanly from data if metadata unavailable
  const propertyOptions = useMemo(() => {
    if (availableProperties.length > 0) return availableProperties;
    const seen = new Map<string, BookingFilterPropertyOption>();
    for (const b of bookings) {
      if (b.property?.id && !seen.has(b.property.id)) {
        seen.set(b.property.id, {
          id: b.property.id,
          name: b.property.name,
          city: b.property.city,
        });
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [availableProperties, bookings]);

  const roomTypeOptions = useMemo(() => {
    const merged = new Set<string>(DEFAULT_ROOM_TYPES);
    for (const rt of availableRoomTypes) merged.add(rt.toLowerCase());
    for (const b of bookings) {
      if (b.bed?.sharingType) merged.add(b.bed.sharingType.trim().toLowerCase());
    }
    return Array.from(merged);
  }, [availableRoomTypes, bookings]);

  // Derived KPI counts using scoped backend statusCounts (with local fallback)
  const kpis = useMemo(() => {
    if (statusCounts) {
      return {
        totalCount: statusCounts.all,
        requestedCount: statusCounts.requested,
        acceptedCount: statusCounts.accepted,
        confirmedCount: statusCounts.confirmed + statusCounts.checked_in,
        cancelledCount: statusCounts.cancelled + statusCounts.rejected,
      };
    }
    return {
      totalCount: total || bookings.length,
      requestedCount: bookings.filter((b) => b.status === 'requested').length,
      acceptedCount: bookings.filter((b) => b.status === 'accepted').length,
      confirmedCount: bookings.filter(
        (b) => b.status === 'confirmed' || b.status === 'checked_in'
      ).length,
      cancelledCount: bookings.filter(
        (b) => b.status === 'cancelled' || b.status === 'rejected'
      ).length,
    };
  }, [statusCounts, total, bookings]);

  const activeChips = useMemo(
    () => getActiveBookingFilterChips(appliedFilters, propertyOptions),
    [appliedFilters, propertyOptions]
  );

  // Sync status tab & KPI clicks with both draft and applied filters
  const handleQuickStatusChange = (nextStatus: StatusFilterValue) => {
    setFilterValidationError(null);
    setDraftFilters((prev) => ({ ...prev, statusFilter: nextStatus, page: 1 }));
    setAppliedFilters((prev) => ({ ...prev, statusFilter: nextStatus, page: 1 }));
  };

  // Debounced live search synced with backend
  const handleSearchChange = (value: string) => {
    setDraftFilters((prev) => ({ ...prev, search: value }));
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setAppliedFilters((prev) => ({ ...prev, search: value, page: 1 }));
    }, 300);
  };

  const handleQuickSortChange = (nextSort: BookingSortBy) => {
    setDraftFilters((prev) => ({ ...prev, sortBy: nextSort, page: 1 }));
    setAppliedFilters((prev) => ({ ...prev, sortBy: nextSort, page: 1 }));
  };

  const handleApplyFilters = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    const validationErr = validateBookingFilterDates(draftFilters);
    if (validationErr) {
      setFilterValidationError(validationErr);
      return;
    }
    setFilterValidationError(null);
    setAppliedFilters({ ...draftFilters, page: 1 });
  };

  const handleResetFilters = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setFilterValidationError(null);
    setDraftFilters(DEFAULT_BOOKING_FILTERS);
    setAppliedFilters(DEFAULT_BOOKING_FILTERS);
  };

  const handleRemoveChip = (chipKey: Parameters<typeof removeSingleBookingFilter>[1]) => {
    setFilterValidationError(null);
    const nextApplied = removeSingleBookingFilter(appliedFilters, chipKey);
    const nextDraft = removeSingleBookingFilter(draftFilters, chipKey);
    setAppliedFilters(nextApplied);
    setDraftFilters(nextDraft);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) return;
    setAppliedFilters((prev) => ({ ...prev, page: nextPage }));
    setDraftFilters((prev) => ({ ...prev, page: nextPage }));
  };

  // Action: Confirm Accepted Booking (Student)
  const handleConfirmBooking = async (bookingId: string) => {
    if (!confirm('Confirm your reservation for this accommodation?')) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await bookingApi.confirmBooking(token, bookingId, {}, activeRoleKey || undefined);
      setSuccessMessage('Booking confirmed! Your bed is now reserved.');
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm booking.');
    }
  };

  // Action: Cancel Booking (Student or Owner)
  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingBookingId || !cancelReason.trim() || cancelReason.trim().length < 3) {
      alert('Please enter a cancellation reason of at least 3 characters.');
      return;
    }

    setIsCancelling(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await bookingApi.cancelBooking(
        token,
        cancellingBookingId,
        { reason: cancelReason.trim() },
        activeRoleKey || undefined
      );

      setSuccessMessage('Booking request cancelled.');
      setCancellingBookingId(null);
      setCancelReason('');
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel booking.');
    } finally {
      setIsCancelling(false);
    }
  };

  // Action: Decide on Booking (Owner)
  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decidingBooking) return;

    setIsDeciding(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await bookingApi.decideBooking(
        token,
        decidingBooking.id,
        {
          decision: decisionType,
          reason: decisionReason.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setSuccessMessage(`Booking request ${decisionType === 'accept' ? 'accepted' : 'rejected'}.`);
      setDecidingBooking(null);
      setDecisionReason('');
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record decision.');
    } finally {
      setIsDeciding(false);
    }
  };

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'requested':
        return <Badge variant="lime">Requested</Badge>;
      case 'accepted':
        return (
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
            Accepted by Owner
          </span>
        );
      case 'confirmed':
        return <Badge variant="forest">Confirmed</Badge>;
      case 'checked_in':
        return (
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            Checked In
          </span>
        );
      case 'completed':
        return <Badge variant="neutral">Completed</Badge>;
      case 'rejected':
        return (
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            Rejected
          </span>
        );
      case 'cancelled':
        return (
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-700 border border-gray-200">
            Cancelled
          </span>
        );
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const pageHeaderTitle = isSuperAdmin
    ? 'Bookings & Demand Management'
    : isPlatformManager
    ? 'City Bookings & Demand'
    : isOwner || isWarden
    ? 'Resident Booking Requests'
    : 'My Hostel Bookings';

  const pageHeaderBadge = isSuperAdmin
    ? 'Platform Bookings'
    : isPlatformManager
    ? 'City Demand Desk'
    : isOwner
    ? 'Owner Booking Desk'
    : isWarden
    ? 'Warden Check-in Desk'
    : 'Resident Reservations';

  const startItem = total === 0 ? 0 : (appliedFilters.page - 1) * appliedFilters.limit + 1;
  const endItem = Math.min(total, appliedFilters.page * appliedFilters.limit);

  return (
    <>
      <div className="space-y-6 max-w-6xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-1.5">
              <Badge variant="lime" dot>
                {pageHeaderBadge}
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Role: {activeRoleKey || 'student_tenant'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              {pageHeaderTitle}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              {isManagementRole
                ? 'Filter, triage, and review resident bed bookings across properties, schedules, and occupancy states.'
                : 'Track your room and bed reservations, confirmations, and stay schedules.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button href="/marketplace" variant="primary" size="sm">
              Explore Hostels
            </Button>
            <Button href="/workspace" variant="secondary" size="sm">
              ← Workspace Hub
            </Button>
          </div>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-center justify-between gap-3">
            <span>{error}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadBookings()}
                className="font-semibold underline hover:text-rose-950"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setError(null)}
                className="font-bold ml-1"
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-center justify-between">
            <span>{successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="font-bold ml-2"
              aria-label="Dismiss notice"
            >
              ✕
            </button>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => handleQuickStatusChange('all')}
            className={`p-3.5 rounded-2xl border text-left transition-all ${
              appliedFilters.statusFilter === 'all'
                ? 'bg-blue-50/70 border-blue-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-[#64748B] block uppercase tracking-wider">
              Total Bookings
            </span>
            <span className="text-2xl font-black text-[#102A43] mt-1 block">
              {kpis.totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickStatusChange('requested')}
            className={`p-3.5 rounded-2xl border text-left transition-all ${
              appliedFilters.statusFilter === 'requested'
                ? 'bg-amber-50/80 border-amber-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-amber-700 block uppercase tracking-wider">
              {isManagementRole ? 'New Requests' : 'Pending Approval'}
            </span>
            <span className="text-2xl font-black text-amber-900 mt-1 block">
              {kpis.requestedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickStatusChange('confirmed')}
            className={`p-3.5 rounded-2xl border text-left transition-all ${
              appliedFilters.statusFilter === 'confirmed'
                ? 'bg-emerald-50/80 border-emerald-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-emerald-700 block uppercase tracking-wider">
              Confirmed &amp; Active
            </span>
            <span className="text-2xl font-black text-emerald-900 mt-1 block">
              {kpis.confirmedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickStatusChange('cancelled_rejected')}
            className={`p-3.5 rounded-2xl border text-left transition-all ${
              appliedFilters.statusFilter === 'cancelled_rejected'
                ? 'bg-rose-50/80 border-rose-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-rose-700 block uppercase tracking-wider">
              Cancelled / Rejected
            </span>
            <span className="text-2xl font-black text-rose-900 mt-1 block">
              {kpis.cancelledCount}
            </span>
          </button>
        </div>

        {/* Search, Status Tabs, Sorting & Advanced Filters */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3.5">
          {/* Primary Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleApplyFilters();
              }}
              className="relative flex-1 max-w-lg"
            >
              <input
                type="text"
                value={draftFilters.search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search by student, booking ID, property, room, bed..."
                aria-label="Search bookings"
                className="w-full text-xs pl-8 pr-8 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
              />
              <span className="absolute left-2.5 top-2 text-xs text-gray-400">🔍</span>
              {draftFilters.search && (
                <button
                  type="button"
                  onClick={() => handleRemoveChip('search')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-xs text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              )}
            </form>

            {/* Right Controls: Sort, Advanced Filters Toggle, Refresh */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="booking-sort-select"
                  className="text-[11px] font-semibold text-[#64748B]"
                >
                  Sort:
                </label>
                <select
                  id="booking-sort-select"
                  value={appliedFilters.sortBy}
                  onChange={(e) => handleQuickSortChange(e.target.value as BookingSortBy)}
                  className="text-xs px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
                >
                  {BOOKING_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                aria-expanded={showAdvancedFilters}
                className={`text-xs px-3 py-1.5 rounded-xl font-semibold border transition-colors ${
                  showAdvancedFilters || activeChips.length > 0
                    ? 'bg-[#102A43] text-white border-[#102A43]'
                    : 'bg-white text-[#102A43] border-[#E2E8F0] hover:bg-gray-50'
                }`}
              >
                {showAdvancedFilters ? 'Hide Filters' : 'Advanced Filters'}
                {activeChips.length > 0 ? ` (${activeChips.length})` : ''}
              </button>

              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs px-2.5 py-1.5 rounded-xl font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors"
                >
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadBookings()}
                className="text-xs px-3 py-1.5 rounded-xl font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 transition-colors"
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {/* Synchronized Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all' as StatusFilterValue, label: `All (${kpis.totalCount})` },
                { id: 'requested' as StatusFilterValue, label: `Requested (${kpis.requestedCount})` },
                { id: 'accepted' as StatusFilterValue, label: `Accepted (${kpis.acceptedCount})` },
                { id: 'confirmed' as StatusFilterValue, label: `Confirmed (${kpis.confirmedCount})` },
                {
                  id: 'cancelled_rejected' as StatusFilterValue,
                  label: `Cancelled/Rejected (${kpis.cancelledCount})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleQuickStatusChange(tab.id)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    appliedFilters.statusFilter === tab.id
                      ? 'bg-[#102A43] text-white shadow-xs'
                      : 'text-[#64748B] hover:bg-gray-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-semibold text-[#64748B]">
              {total === 0
                ? '0 bookings'
                : `Showing ${startItem}–${endItem} of ${total} booking${total === 1 ? '' : 's'}`}
            </span>
          </div>

          {/* Collapsible Advanced Filters Panel */}
          {showAdvancedFilters && (
            <form
              onSubmit={handleApplyFilters}
              className="pt-3 border-t border-[#E2E8F0] space-y-3 bg-[#F8FAFC] -mx-4 sm:-mx-5 px-4 sm:px-5 pb-3 rounded-b-2xl"
            >
              {filterValidationError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                  {filterValidationError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Booking Status */}
                <div>
                  <label
                    htmlFor="adv-status"
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    Booking Status
                  </label>
                  <select
                    id="adv-status"
                    value={draftFilters.statusFilter}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        statusFilter: e.target.value as StatusFilterValue,
                      }))
                    }
                    className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#102A43]"
                  >
                    {BOOKING_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Property Filter */}
                <div>
                  <label
                    htmlFor="adv-property"
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    Hostel / Property
                  </label>
                  <select
                    id="adv-property"
                    value={draftFilters.propertyId}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({ ...prev, propertyId: e.target.value }))
                    }
                    className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#102A43]"
                  >
                    <option value="">All Authorized Properties</option>
                    {propertyOptions.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.name} ({prop.city})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Check-in / Occupancy Status */}
                <div>
                  <label
                    htmlFor="adv-checkin-status"
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    Check-in / Occupancy Status
                  </label>
                  <select
                    id="adv-checkin-status"
                    value={draftFilters.checkInStatus}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        checkInStatus: e.target.value as BookingFilterState['checkInStatus'],
                      }))
                    }
                    className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#102A43]"
                  >
                    {CHECKIN_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Room Type Filter */}
                <div>
                  <label
                    htmlFor="adv-room-type"
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    Room Type
                  </label>
                  <select
                    id="adv-room-type"
                    value={draftFilters.roomType}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({ ...prev, roomType: e.target.value }))
                    }
                    className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#102A43]"
                  >
                    <option value="">All Room Types</option>
                    {roomTypeOptions.map((rt) => (
                      <option key={rt} value={rt}>
                        {rt.charAt(0).toUpperCase() + rt.slice(1).replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date Range Filters */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Booking Request Date Range */}
                <div className="p-2.5 bg-white rounded-xl border border-[#E2E8F0]">
                  <span className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                    Booking Request Date
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      aria-label="Booking request start date"
                      value={draftFilters.requestedFrom}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, requestedFrom: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                    <input
                      type="date"
                      aria-label="Booking request end date"
                      value={draftFilters.requestedTo}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, requestedTo: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                  </div>
                </div>

                {/* Check-in Date Range */}
                <div className="p-2.5 bg-white rounded-xl border border-[#E2E8F0]">
                  <span className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                    Check-in Date Range
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      aria-label="Check-in start date"
                      value={draftFilters.checkInFrom}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, checkInFrom: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                    <input
                      type="date"
                      aria-label="Check-in end date"
                      value={draftFilters.checkInTo}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, checkInTo: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                  </div>
                </div>

                {/* Check-out Date Range */}
                <div className="p-2.5 bg-white rounded-xl border border-[#E2E8F0]">
                  <span className="block text-[11px] font-semibold text-[#475569] mb-1.5">
                    Check-out Date Range
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      aria-label="Check-out start date"
                      value={draftFilters.checkOutFrom}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, checkOutFrom: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                    <input
                      type="date"
                      aria-label="Check-out end date"
                      value={draftFilters.checkOutTo}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({ ...prev, checkOutTo: e.target.value }))
                      }
                      className="text-[11px] px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="adv-sort-by"
                    className="text-[11px] font-semibold text-[#475569]"
                  >
                    Sort Results By:
                  </label>
                  <select
                    id="adv-sort-by"
                    value={draftFilters.sortBy}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        sortBy: e.target.value as BookingSortBy,
                      }))
                    }
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#102A43]"
                  >
                    {BOOKING_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
                    Reset Filters
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Apply Filters
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* Active Filter Indicators */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0]">
              <span className="text-[11px] font-semibold text-[#64748B] mr-1">
                Active Filters:
              </span>
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-900 border border-blue-200"
                >
                  <span>
                    <strong>{chip.label}:</strong> {chip.value}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveChip(chip.key)}
                    aria-label={`Remove ${chip.label} filter`}
                    className="text-blue-700 hover:text-blue-950 font-bold"
                  >
                    ×
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-semibold text-rose-700 hover:underline ml-1"
              >
                Clear All
              </button>
            </div>
          )}
        </Card>

        {/* Bookings List */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl bg-slate-100 border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">🛏️</span>
            <h3 className="text-base font-bold text-[#102A43]">No Bookings Found</h3>
            <p className="text-xs text-[#64748B] max-w-md mx-auto">
              {activeChips.length > 0
                ? 'No bookings match the currently selected filters. Try removing a filter or resetting your criteria.'
                : isManagementRole
                ? 'No reservation requests match your current scope.'
                : 'You have not reserved any accommodation yet. Browse properties and book a bed.'}
            </p>
            {activeChips.length > 0 && (
              <div>
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Reset All Filters
                </Button>
              </div>
            )}
          </Card>
        ) : (
          <div className="space-y-3.5">
            {bookings.map((b) => {
              const canCancel =
                b.status === 'requested' || b.status === 'accepted' || b.status === 'confirmed';
              const canConfirm = isStudent && b.status === 'accepted';
              const canDecide = isOwner && b.status === 'requested';
              const occupancyDisplay = getOccupancyDisplay(b.checkInStatus);

              return (
                <Card
                  key={b.id}
                  variant="base"
                  padding="md"
                  rounded="card"
                  className="space-y-3 border border-[#E2E8F0] hover:border-slate-300 transition-colors"
                >
                  {/* Top Summary Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 border-b border-[#E2E8F0] pb-2.5">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#102A43] truncate">
                          {b.property?.name || 'Property'}
                        </h3>
                        {getStatusBadge(b.status)}
                        {occupancyDisplay && (
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${occupancyDisplay.badgeClass}`}
                          >
                            {occupancyDisplay.label}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#64748B]">
                        {b.property && (
                          <span>
                            📍 {b.property.locality ? `${b.property.locality}, ` : ''}
                            {b.property.city}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-500">
                          ID: <strong className="text-slate-700">{b.id}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0 space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200">
                        <span className="text-xs font-mono font-bold text-[#2563EB]">
                          {b.bed?.roomNumber ? `Room ${b.bed.roomNumber} • ` : ''}
                          Bed {b.bed?.bedCode || b.bedId.substring(0, 8)}
                        </span>
                        {b.bed?.sharingType && (
                          <span className="text-[10px] text-blue-700 capitalize">
                            ({b.bed.sharingType.replace('_', ' ')})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B] block">
                        Requested: {formatDate(b.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Student Status Guidance Banner */}
                  {isStudent && b.status === 'requested' && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                      <span>⏳</span>
                      <span>
                        Your booking request has been submitted and is awaiting property owner review.
                      </span>
                    </div>
                  )}

                  {/* Financial & Stay Schedule Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="px-3 py-2 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold uppercase">
                        Monthly Rent
                      </span>
                      <span className="font-extrabold text-sm text-[#2563EB] mt-0.5 block">
                        {b.bed ? formatMinorUnitsToInr(b.bed.rentAmountMinor) : '—'}
                      </span>
                    </div>

                    <div className="px-3 py-2 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold uppercase">
                        Security Deposit
                      </span>
                      <span className="font-extrabold text-sm text-[#102A43] mt-0.5 block">
                        {b.bed ? formatMinorUnitsToInr(b.bed.depositAmountMinor) : '—'}
                      </span>
                    </div>

                    <div className="px-3 py-2 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold uppercase">
                        Check-in Start
                      </span>
                      <span className="font-bold text-[#102A43] mt-0.5 block">
                        {formatDate(b.requestedStart)}
                      </span>
                    </div>

                    <div className="px-3 py-2 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold uppercase">
                        Check-out End
                      </span>
                      <span className="font-bold text-[#102A43] mt-0.5 block">
                        {formatDate(b.requestedEnd)}
                      </span>
                    </div>
                  </div>

                  {/* Compact Resident Strip (Visible to Admin, PM, Owner, Warden) */}
                  {b.student && isManagementRole && (
                    <div className="px-3 py-2 bg-slate-50/70 rounded-xl border border-[#E2E8F0] text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-[#64748B] font-semibold uppercase mr-2">
                          Resident:
                        </span>
                        <span className="font-bold text-[#102A43]">
                          {b.student.displayName || 'Student'}
                        </span>
                      </div>
                      <span className="text-[#64748B] text-[11px]">
                        {b.student.email}
                        {b.student.phone ? ` • ${b.student.phone}` : ''}
                      </span>
                    </div>
                  )}

                  {/* Rejection / Cancellation Notes */}
                  {b.rejectionReason && (
                    <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                      <strong>Rejection Reason: </strong>
                      <span>{b.rejectionReason}</span>
                    </div>
                  )}

                  {b.cancellationReason && (
                    <div className="px-3 py-2 bg-gray-100 rounded-xl text-xs text-gray-700">
                      <strong>Cancellation Reason: </strong>
                      <span>{b.cancellationReason}</span>
                    </div>
                  )}

                  {/* Actions Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenBookingDetail(b)}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        View Full Details →
                      </button>

                      {b.property && (
                        <Link
                          href={`/marketplace/${b.property.slug}`}
                          className="text-xs text-[#64748B] hover:text-[#102A43] hover:underline"
                        >
                          Marketplace Listing
                        </Link>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {canConfirm && (
                        <button
                          type="button"
                          onClick={() => void handleConfirmBooking(b.id)}
                          className="text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                        >
                          Confirm &amp; Finalize Booking
                        </button>
                      )}

                      {canDecide && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDecidingBooking(b);
                              setDecisionType('accept');
                            }}
                            className="text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                          >
                            Accept Request
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecidingBooking(b);
                              setDecisionType('reject');
                            }}
                            className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingBookingId(b.id);
                            setCancelReason('');
                          }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-xl text-rose-600 hover:text-rose-800 hover:bg-rose-50 transition-colors"
                        >
                          Cancel Booking
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}

            {/* Pagination Bar */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 px-1 text-xs text-[#64748B]">
                <span>
                  Page {appliedFilters.page} of {totalPages} ({total} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={appliedFilters.page <= 1}
                    onClick={() => handlePageChange(appliedFilters.page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={appliedFilters.page >= totalPages}
                    onClick={() => handlePageChange(appliedFilters.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Booking Detail Modal */}
      {selectedBookingForDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#102A43]">Booking Details</h3>
                <span className="text-[11px] font-mono text-gray-500">
                  {selectedBookingForDetail.id}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBookingForDetail(null)}
                className="text-gray-400 font-bold hover:text-gray-600 text-lg"
              >
                ✕
              </button>
            </div>

            {/* Status & Property */}
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-2xl border border-gray-200 gap-3">
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-semibold block">
                  Property
                </span>
                <span className="text-sm font-bold text-[#102A43]">
                  {selectedBookingForDetail.property?.name || 'Property'}
                </span>
                <p className="text-xs text-gray-500">
                  {selectedBookingForDetail.property?.locality},{' '}
                  {selectedBookingForDetail.property?.city}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                {getStatusBadge(selectedBookingForDetail.status)}
                {(() => {
                  const occ = getOccupancyDisplay(selectedBookingForDetail.checkInStatus);
                  return occ ? (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${occ.badgeClass}`}>
                      {occ.label}
                    </span>
                  ) : null;
                })()}
              </div>
            </div>

            {/* Room & Bed Details */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                <span className="text-[10px] text-blue-700 font-semibold block uppercase">
                  Room
                </span>
                <span className="text-sm font-black text-blue-950 block mt-0.5">
                  {selectedBookingForDetail.bed?.roomNumber
                    ? `Room ${selectedBookingForDetail.bed.roomNumber}`
                    : 'Unassigned Room'}
                </span>
                {selectedBookingForDetail.bed?.sharingType && (
                  <span className="text-[11px] text-blue-800 capitalize">
                    {selectedBookingForDetail.bed.sharingType.replace('_', ' ')}
                  </span>
                )}
              </div>

              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                <span className="text-[10px] text-blue-700 font-semibold block uppercase">
                  Bed
                </span>
                <span className="text-sm font-black text-blue-950 block mt-0.5">
                  {selectedBookingForDetail.bed?.bedCode || selectedBookingForDetail.bedId}
                </span>
                <span className="text-[11px] text-blue-800">
                  Bed ID: {selectedBookingForDetail.bed?.id || selectedBookingForDetail.bedId}
                </span>
              </div>
            </div>

            {/* Stay Dates & Financials */}
            <div className="space-y-2 border-t border-[#E2E8F0] pt-3 text-xs">
              <h4 className="font-bold text-[#102A43]">Stay &amp; Financial Summary</h4>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 bg-gray-50 rounded-xl">
                  <span className="text-[10px] text-gray-500 block">Check-in</span>
                  <span className="font-semibold text-gray-900">
                    {formatDate(selectedBookingForDetail.requestedStart)}
                  </span>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-xl">
                  <span className="text-[10px] text-gray-500 block">Check-out</span>
                  <span className="font-semibold text-gray-900">
                    {formatDate(selectedBookingForDetail.requestedEnd)}
                  </span>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-xl">
                  <span className="text-[10px] text-gray-500 block">Monthly Rent</span>
                  <span className="font-bold text-blue-600">
                    {selectedBookingForDetail.bed
                      ? formatMinorUnitsToInr(selectedBookingForDetail.bed.rentAmountMinor)
                      : '—'}
                  </span>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-xl">
                  <span className="text-[10px] text-gray-500 block">Security Deposit</span>
                  <span className="font-bold text-gray-900">
                    {selectedBookingForDetail.bed
                      ? formatMinorUnitsToInr(selectedBookingForDetail.bed.depositAmountMinor)
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Student Info */}
            {selectedBookingForDetail.student && (
              <div className="border-t border-[#E2E8F0] pt-3 text-xs space-y-1">
                <h4 className="font-bold text-[#102A43]">Resident Details</h4>
                <div className="p-3 bg-gray-50 rounded-xl space-y-0.5">
                  <span className="font-semibold text-gray-900 block">
                    {selectedBookingForDetail.student.displayName || 'Student'}
                  </span>
                  <span className="text-gray-600 block">
                    {selectedBookingForDetail.student.email}
                  </span>
                  {selectedBookingForDetail.student.phone && (
                    <span className="text-gray-600 block">
                      {selectedBookingForDetail.student.phone}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Timeline Events */}
            {selectedBookingForDetail.timeline &&
              selectedBookingForDetail.timeline.length > 0 && (
                <div className="border-t border-[#E2E8F0] pt-3 text-xs space-y-2">
                  <h4 className="font-bold text-[#102A43]">Booking History &amp; Timeline</h4>
                  <div className="space-y-2">
                    {selectedBookingForDetail.timeline.map((evt, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 text-[11px] p-2 bg-gray-50 rounded-lg"
                      >
                        <span className="text-blue-500 font-bold">•</span>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-gray-800 capitalize">
                              {evt.fromStatus} → {evt.toStatus}
                            </span>
                            <span className="text-[10px] text-gray-400 font-mono">
                              {formatDate(evt.occurredAt)}
                            </span>
                          </div>
                          {evt.reason && <p className="text-gray-600 mt-0.5">{evt.reason}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {detailLoading && (
              <div className="py-3 text-center text-xs text-gray-500">
                Loading booking timeline...
              </div>
            )}
            <div className="flex justify-end pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setSelectedBookingForDetail(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancellation Modal */}
      {cancellingBookingId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Cancel Reservation</h3>
              <button
                type="button"
                onClick={() => setCancellingBookingId(null)}
                className="text-gray-400 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4">
              <p className="text-xs text-[#64748B]">
                Are you sure you want to cancel this booking? This action releases the reserved bed
                back to inventory.
              </p>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Cancellation Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={1000}
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Change in college semester schedule; personal emergency..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setCancellingBookingId(null)}
                  className="px-3 py-1.5 text-xs text-[#64748B]"
                >
                  Keep Reservation
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={isCancelling}>
                  {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner Decision Modal */}
      {decidingBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">
                {decisionType === 'accept' ? 'Accept Reservation' : 'Reject Reservation'}
              </h3>
              <button
                type="button"
                onClick={() => setDecidingBooking(null)}
                className="text-gray-400 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void handleDecisionSubmit(e)} className="space-y-4">
              <p className="text-xs text-[#172B4D]">
                {decisionType === 'accept'
                  ? 'Accepting this request reserves the bed and notifies the student to confirm their stay.'
                  : 'Rejecting this request frees the bed and notifies the student with your rationale.'}
              </p>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  {decisionType === 'accept' ? 'Decision Notes (Optional)' : 'Rejection Reason'}
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  placeholder={
                    decisionType === 'accept'
                      ? 'e.g. Welcome! Please confirm before arrival...'
                      : 'e.g. Bed already allocated offline; occupancy full for this term.'
                  }
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setDecidingBooking(null)}
                  className="px-3 py-1.5 text-xs text-[#64748B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeciding}
                  className={`px-4 py-2 text-xs font-bold rounded-xl text-white ${
                    decisionType === 'accept'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {isDeciding
                    ? 'Saving...'
                    : decisionType === 'accept'
                    ? 'Accept Request'
                    : 'Reject Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
