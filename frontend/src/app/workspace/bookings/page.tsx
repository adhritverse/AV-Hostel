'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { bookingApi } from '../../../lib/booking-api';
import { formatMinorUnitsToInr, formatDate } from '../../../lib/format';
import { SanitizedBooking, BookingStatus } from '../../../types/booking';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function BookingsWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isStudent } = usePermissions();

  const [bookings, setBookings] = useState<SanitizedBooking[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBookingForDetail, setSelectedBookingForDetail] = useState<SanitizedBooking | null>(null);

  // Cancel Modal State
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Decision Modal State (Owner Action)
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

      const backendStatus =
        statusFilter !== 'all' && statusFilter !== 'cancelled_rejected'
          ? (statusFilter as BookingStatus)
          : undefined;

      const res = await bookingApi.listBookings(
        token,
        {
          status: backendStatus,
          limit: 100,
        },
        activeRoleKey || undefined
      );

      const items = Array.isArray(res)
        ? res
        : Array.isArray(res?.bookings)
        ? res.bookings
        : [];
      setBookings(items);
      setTotal(res?.pagination?.total ?? items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve bookings.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, statusFilter, activeRoleKey]);

  // Derived KPI statistics for the active view
  const kpis = useMemo(() => {
    const totalCount = bookings.length;
    const requestedCount = bookings.filter((b) => b.status === 'requested').length;
    const acceptedCount = bookings.filter((b) => b.status === 'accepted').length;
    const confirmedCount = bookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'checked_in'
    ).length;
    const cancelledCount = bookings.filter(
      (b) => b.status === 'cancelled' || b.status === 'rejected'
    ).length;
    return { totalCount, requestedCount, acceptedCount, confirmedCount, cancelledCount };
  }, [bookings]);

  // Client filtered bookings (search + status tab)
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'cancelled_rejected') {
          if (b.status !== 'cancelled' && b.status !== 'rejected') return false;
        } else if (b.status !== statusFilter) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesStudent =
          b.student?.displayName?.toLowerCase().includes(q) ||
          b.student?.email?.toLowerCase().includes(q) ||
          (b.student?.phone && b.student.phone.includes(q));
        const matchesProperty =
          b.property?.name?.toLowerCase().includes(q) ||
          b.property?.city?.toLowerCase().includes(q) ||
          b.property?.locality?.toLowerCase().includes(q);
        const matchesBed =
          b.bed?.bedCode?.toLowerCase().includes(q) ||
          b.bed?.roomNumber?.toLowerCase().includes(q) ||
          b.bedId?.toLowerCase().includes(q);
        const matchesId = b.id?.toLowerCase().includes(q);

        if (!matchesStudent && !matchesProperty && !matchesBed && !matchesId) {
          return false;
        }
      }

      return true;
    });
  }, [bookings, statusFilter, searchQuery]);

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
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
            Accepted by Owner
          </span>
        );
      case 'confirmed':
        return <Badge variant="forest">Confirmed Resident</Badge>;
      case 'checked_in':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            Checked In
          </span>
        );
      case 'completed':
        return <Badge variant="neutral">Completed</Badge>;
      case 'rejected':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            Rejected
          </span>
        );
      case 'cancelled':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-700">
            Cancelled
          </span>
        );
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <>
      <div className="space-y-8 max-w-5xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                {isOwner ? 'Owner Booking Desk' : 'Resident Reservations'}
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Role: {activeRoleKey || 'student_tenant'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              {isOwner ? 'Resident Booking Requests' : 'My Hostel Bookings'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              {isOwner
                ? 'Review prospective tenant bed reservations, accept/reject requests, and track check-ins.'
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
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-center justify-between">
            <span>{successMessage}</span>
            <button onClick={() => setSuccessMessage(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === 'all'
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
            onClick={() => setStatusFilter('requested')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === 'requested'
                ? 'bg-amber-50/80 border-amber-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-amber-700 block uppercase tracking-wider">
              {isOwner ? 'New Requests' : 'Pending Approval'}
            </span>
            <span className="text-2xl font-black text-amber-900 mt-1 block">
              {kpis.requestedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('confirmed')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === 'confirmed'
                ? 'bg-emerald-50/80 border-emerald-500 shadow-xs'
                : 'bg-white border-[#E2E8F0] hover:border-gray-300'
            }`}
          >
            <span className="text-[11px] font-semibold text-emerald-700 block uppercase tracking-wider">
              Confirmed
            </span>
            <span className="text-2xl font-black text-emerald-900 mt-1 block">
              {kpis.confirmedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('cancelled_rejected')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              statusFilter === 'cancelled_rejected'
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

        {/* Filter and Search Toolbar */}
        <Card variant="base" padding="md" rounded="card" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by student, booking ID, property, room, bed..."
                className="w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]"
              />
              <span className="absolute left-2.5 top-2.5 text-xs text-gray-400">🔍</span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-xs text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadBookings()}
                className="text-xs px-3 py-2 rounded-xl font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 transition-colors"
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0]">
            {[
              { id: 'all', label: `All (${kpis.totalCount})` },
              { id: 'requested', label: `Requested (${kpis.requestedCount})` },
              { id: 'accepted', label: `Accepted (${kpis.acceptedCount})` },
              { id: 'confirmed', label: `Confirmed (${kpis.confirmedCount})` },
              { id: 'cancelled_rejected', label: `Cancelled/Rejected (${kpis.cancelledCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#102A43] text-white shadow-xs'
                    : 'text-[#64748B] hover:bg-gray-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </Card>

        {/* Bookings List */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading booking records...
          </div>
        ) : filteredBookings.length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">🛏️</span>
            <h3 className="text-base font-bold text-[#102A43]">No Bookings Found</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              {searchQuery
                ? `No bookings match "${searchQuery}". Try clearing search filters.`
                : isOwner
                ? 'No reservation requests have been submitted for your properties.'
                : 'You have not reserved any accommodation yet. Browse properties and book a bed.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((b) => {
              const canCancel =
                b.status === 'requested' || b.status === 'accepted' || b.status === 'confirmed';
              const canConfirm = isStudent && b.status === 'accepted';
              const canDecide = isOwner && b.status === 'requested';

              return (
                <Card
                  key={b.id}
                  variant="base"
                  padding="lg"
                  rounded="card"
                  className="space-y-4 border border-[#E2E8F0]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-[#102A43]">
                          {b.property?.name || 'Property'}
                        </h3>
                        {getStatusBadge(b.status)}
                      </div>
                      {b.property && (
                        <p className="text-xs text-[#64748B]">
                          📍 {b.property.locality}, {b.property.city}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-gray-500">
                        Booking ID: <span className="font-semibold text-gray-700">{b.id}</span>
                      </p>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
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
                      <span className="text-[10px] text-[#64748B] block mt-1">
                        Requested: {formatDate(b.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Student Status Guidance Banner */}
                  {isStudent && b.status === 'requested' && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                      <span className="text-base">⏳</span>
                      <span>
                        Your booking request has been submitted and is awaiting property owner review. You will be notified once the owner approves.
                      </span>
                    </div>
                  )}

                  {/* Financial & Stay Schedule Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Monthly Rent
                      </span>
                      <span className="font-extrabold text-sm text-[#2563EB] mt-0.5 block">
                        {b.bed ? formatMinorUnitsToInr(b.bed.rentAmountMinor) : '—'}
                      </span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Security Deposit
                      </span>
                      <span className="font-extrabold text-sm text-[#102A43] mt-0.5 block">
                        {b.bed ? formatMinorUnitsToInr(b.bed.depositAmountMinor) : '—'}
                      </span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Check-in Start
                      </span>
                      <span className="font-bold text-[#102A43] mt-0.5 block">
                        {formatDate(b.requestedStart)}
                      </span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Check-out End
                      </span>
                      <span className="font-bold text-[#102A43] mt-0.5 block">
                        {formatDate(b.requestedEnd)}
                      </span>
                    </div>
                  </div>

                  {/* Student Info Card for Owner */}
                  {b.student && isOwner && (
                    <div className="p-3 bg-white rounded-xl border border-[#E2E8F0] text-xs">
                      <span className="text-[10px] text-[#64748B] block font-semibold uppercase">
                        Prospective Resident Contact
                      </span>
                      <span className="font-bold text-[#102A43] block mt-0.5">
                        {b.student.displayName || 'Student'}
                      </span>
                      <span className="text-[#64748B] text-[11px] block">
                        {b.student.email} {b.student.phone && `• ${b.student.phone}`}
                      </span>
                    </div>
                  )}

                  {/* Rejection / Cancellation Notes */}
                  {b.rejectionReason && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                      <strong>Rejection Reason: </strong>
                      <span>{b.rejectionReason}</span>
                    </div>
                  )}

                  {b.cancellationReason && (
                    <div className="p-3 bg-gray-100 rounded-xl text-xs text-gray-700">
                      <strong>Cancellation Reason: </strong>
                      <span>{b.cancellationReason}</span>
                    </div>
                  )}

                  {/* Actions Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForDetail(b)}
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
                      {/* Student Confirm Action */}
                      {canConfirm && (
                        <button
                          onClick={() => handleConfirmBooking(b.id)}
                          className="text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs"
                        >
                          Confirm &amp; Finalize Booking
                        </button>
                      )}

                      {/* Owner Decision Actions */}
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

                      {/* Cancellation Action */}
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
          </div>
        )}
      </div>

      {/* Booking Detail Modal */}
      {selectedBookingForDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#102A43]">
                  Booking Details
                </h3>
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
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-2xl border border-gray-200">
              <div>
                <span className="text-[10px] text-gray-500 uppercase font-semibold block">Property</span>
                <span className="text-sm font-bold text-[#102A43]">
                  {selectedBookingForDetail.property?.name || 'Property'}
                </span>
                <p className="text-xs text-gray-500">
                  {selectedBookingForDetail.property?.locality}, {selectedBookingForDetail.property?.city}
                </p>
              </div>
              <div>{getStatusBadge(selectedBookingForDetail.status)}</div>
            </div>

            {/* Room & Bed Details */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                <span className="text-[10px] text-blue-700 font-semibold block uppercase">Room</span>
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
                <span className="text-[10px] text-blue-700 font-semibold block uppercase">Bed</span>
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
                  <span className="text-gray-600 block">{selectedBookingForDetail.student.email}</span>
                  {selectedBookingForDetail.student.phone && (
                    <span className="text-gray-600 block">{selectedBookingForDetail.student.phone}</span>
                  )}
                </div>
              </div>
            )}

            {/* Timeline Events */}
            {selectedBookingForDetail.timeline && selectedBookingForDetail.timeline.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-3 text-xs space-y-2">
                <h4 className="font-bold text-[#102A43]">Booking History &amp; Timeline</h4>
                <div className="space-y-2">
                  {selectedBookingForDetail.timeline.map((evt, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-[11px] p-2 bg-gray-50 rounded-lg">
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
              <button onClick={() => setCancellingBookingId(null)} className="text-gray-400 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleCancelSubmit} className="space-y-4">
              <p className="text-xs text-[#64748B]">
                Are you sure you want to cancel this booking? This action releases the reserved bed back to inventory.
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
              <button onClick={() => setDecidingBooking(null)} className="text-gray-400 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleDecisionSubmit} className="space-y-4">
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
                  {isDeciding ? 'Saving...' : decisionType === 'accept' ? 'Accept Request' : 'Reject Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
