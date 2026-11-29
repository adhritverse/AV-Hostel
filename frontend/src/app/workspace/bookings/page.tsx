'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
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

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');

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

      const res = await bookingApi.listBookings(
        token,
        {
          status: statusFilter !== 'all' ? (statusFilter as BookingStatus) : undefined,
          limit: 50,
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
    <AppShell>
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

        {/* Filter Toolbar */}
        <Card variant="base" padding="md" rounded="card" className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[#102A43]">Filter:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
            >
              <option value="all">All Bookings ({total})</option>
              <option value="requested">Requested</option>
              <option value="accepted">Accepted</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked In</option>
              <option value="cancelled">Cancelled</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <button
            onClick={() => void loadBookings()}
            className="text-xs text-[#2563EB] font-semibold hover:underline"
          >
            ↻ Refresh List
          </button>
        </Card>

        {/* Bookings List */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading booking records...
          </div>
        ) : (bookings || []).length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">🛏️</span>
            <h3 className="text-base font-bold text-[#102A43]">No Bookings Found</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              {isOwner
                ? 'No reservation requests have been submitted for your properties.'
                : 'You have not reserved any accommodation yet. Browse properties and book a bed.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {(bookings || []).map((b) => {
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
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-bold text-[#2563EB] block">
                        Bed: {b.bed?.bedCode || b.bedId.substring(0, 8)}
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        Created: {formatDate(b.createdAt)}
                      </span>
                    </div>
                  </div>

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

                  {b.student && isOwner && (
                    <div className="p-3 bg-white rounded-xl border border-[#E2E8F0] text-xs">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Student Contact
                      </span>
                      <span className="font-bold text-[#102A43] block">{b.student.displayName}</span>
                      <span className="text-[#64748B] text-[11px] block">
                        {b.student.email} {b.student.phone && `• ${b.student.phone}`}
                      </span>
                    </div>
                  )}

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
                    {b.property && (
                      <Link
                        href={`/marketplace/${b.property.slug}`}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        View Property →
                      </Link>
                    )}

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
                            onClick={() => {
                              setDecidingBooking(b);
                              setDecisionType('accept');
                            }}
                            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            Accept Request
                          </button>
                          <button
                            onClick={() => {
                              setDecidingBooking(b);
                              setDecisionType('reject');
                            }}
                            className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {/* Cancellation Action */}
                      {canCancel && (
                        <button
                          onClick={() => {
                            setCancellingBookingId(b.id);
                            setCancelReason('');
                          }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-xl text-rose-600 hover:text-rose-800 hover:bg-rose-50"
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
    </AppShell>
  );
}
