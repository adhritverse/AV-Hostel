'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { moveOutApi } from '../../../lib/moveout-api';
import { propertyApi } from '../../../lib/property-api';
import {
  SanitizedMoveOutRequest,
  MoveOutStatus,
  CreateMoveOutRequestPayload,
  ReviewMoveOutRequestPayload,
} from '../../../types/moveout';
import { Property } from '../../../types/property';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';
import { formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

function MoveOutContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const isTenant = activeRoleKey === ROLE_KEYS.STUDENT_TENANT;
  const canReview = can('tenant.allocation.manage') || !isTenant;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [requests, setRequests] = useState<SanitizedMoveOutRequest[]>([]);
  const [requestTotal, setRequestTotal] = useState(0);
  const [properties, setProperties] = useState<Property[]>([]);

  // Filters
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Modal: Submit Request (Resident)
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [reqPropertyId, setReqPropertyId] = useState('');
  const [reqExitDate, setReqExitDate] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqAccountNo, setReqAccountNo] = useState('');
  const [reqIfsc, setReqIfsc] = useState('');
  const [reqHolderName, setReqHolderName] = useState('');
  const [reqBankName, setReqBankName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal: Review Request (Staff / Owner)
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedReqForReview, setSelectedReqForReview] = useState<SanitizedMoveOutRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject' | 'complete' | 'cancel'>('approve');
  const [reviewNotes, setReviewNotes] = useState('');
  const [settlementRef, setSettlementRef] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  // Load properties
  const fetchProperties = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props);
      if (props.length > 0 && !reqPropertyId) {
        setReqPropertyId(props[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, [getToken, activeRoleKey, reqPropertyId]);

  // Load move-out requests
  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await moveOutApi.listMoveOutRequests(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          status: statusFilter !== 'all' ? (statusFilter as MoveOutStatus) : undefined,
          page,
          limit: 10,
        },
        activeRoleKey || undefined
      );

      setRequests(res.requests);
      setRequestTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load move-out requests.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, statusFilter, page]);

  useEffect(() => {
    queueMicrotask(() => {
      fetchProperties();
      loadRequests();
    });
  }, [fetchProperties, loadRequests]);

  // Submit Move-Out Request Handler
  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqExitDate || !reqReason.trim()) {
      setError('Requested exit date and reason for moving out are required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: CreateMoveOutRequestPayload = {
        requestedExitDate: new Date(reqExitDate).toISOString(),
        reason: reqReason.trim(),
      };

      if (reqPropertyId) {
        payload.propertyId = reqPropertyId;
      }

      if (reqAccountNo.trim() && reqIfsc.trim() && reqHolderName.trim()) {
        payload.bankDetailsForRefund = {
          accountNumber: reqAccountNo.trim(),
          ifscCode: reqIfsc.trim(),
          accountHolderName: reqHolderName.trim(),
          bankName: reqBankName.trim() || undefined,
        };
      }

      await moveOutApi.createMoveOutRequest(token, payload, activeRoleKey || undefined);

      setSuccessMessage('Move-out request submitted successfully.');
      setShowSubmitModal(false);
      setReqExitDate('');
      setReqReason('');
      setReqAccountNo('');
      setReqIfsc('');
      setReqHolderName('');
      setReqBankName('');
      await loadRequests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit move-out request.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Review Move-Out Request Handler
  const handleReviewRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReqForReview) return;

    setIsReviewing(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: ReviewMoveOutRequestPayload = {
        action: reviewAction,
      };

      if (reviewNotes.trim()) {
        payload.reviewNotes = reviewNotes.trim();
      }
      if (settlementRef.trim()) {
        payload.settlementRef = settlementRef.trim();
      }

      await moveOutApi.reviewMoveOutRequest(
        token,
        selectedReqForReview.id,
        payload,
        activeRoleKey || undefined
      );

      setSuccessMessage(`Move-out request processed: ${reviewAction}.`);
      setShowReviewModal(false);
      setSelectedReqForReview(null);
      setReviewNotes('');
      setSettlementRef('');
      await loadRequests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to process move-out review.';
      setError(msg);
    } finally {
      setIsReviewing(false);
    }
  };

  // Badge Helper
  const getMoveOutStatusBadge = (status: MoveOutStatus) => {
    switch (status) {
      case 'submitted':
      case 'requested':
        return <Badge variant="lime">Submitted</Badge>;
      case 'under_review':
        return <Badge variant="outline">Under Review</Badge>;
      case 'approved':
        return <Badge variant="forest">Approved</Badge>;
      case 'rejected':
        return <Badge variant="outline">Rejected</Badge>;
      case 'completed':
        return <Badge variant="neutral">Completed</Badge>;
      case 'cancelled':
        return <Badge variant="outline">Cancelled</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Move-Out Requests & Room Inspections"
        subtitle={
          isTenant
            ? 'Submit departure notices, schedule room handover inspections, and provide refund bank details.'
            : 'Process departure requests, conduct physical room checkout inspections, and log inventory condition.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Move-Out' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {requestTotal} Requests
          </span>
        }
        actions={
          isTenant ? (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Request Move-Out</span>
            </button>
          ) : undefined
        }
      />

      {/* Global Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-600 hover:text-red-900 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-900 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!isTenant && properties.length > 1 && (
            <select
              value={selectedPropertyId}
              onChange={(e) => {
                setSelectedPropertyId(e.target.value);
                setPage(1);
              }}
              className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
            >
              <option value="all">All Properties ({properties.length})</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
          >
            <option value="all">All Request Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64748B]">
          Showing {requests.length} of {requestTotal} requests
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
        {isLoading && requests.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            Loading move-out requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            No move-out requests found matching the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#172B4D] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Resident</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Requested Exit Date</th>
                  <th className="px-4 py-3">Reason / Details</th>
                  <th className="px-4 py-3">Refund Bank Details</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF6FF]">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-sm text-[#102A43] block">
                        {r.tenant?.fullName || 'Resident'}
                      </span>
                      {r.tenant?.phone && (
                        <span className="text-[11px] text-[#64748B]">
                          {r.tenant.phone}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs text-[#102A43]">
                        {r.property?.name || 'Hostel Property'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-xs text-[#2563EB] block">
                        {formatDate(r.requestedExitDate)}
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        Logged: {formatDate(r.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className="text-xs text-[#172B4D] line-clamp-2 block">
                        {r.reason}
                      </span>
                      {r.reviewNotes && (
                        <span className="text-[10px] text-[#2563EB] block mt-1">
                          Review note: {r.reviewNotes}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.bankDetailsForRefund ? (
                        <div className="text-[11px]">
                          <span className="font-mono text-[#102A43] block">
                            A/C: {r.bankDetailsForRefund.accountNumber}
                          </span>
                          <span className="text-[#64748B] block">
                            IFSC: {r.bankDetailsForRefund.ifscCode}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#64748B] italic">Not provided</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getMoveOutStatusBadge(r.status)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      {canReview && r.status !== 'completed' && r.status !== 'rejected' && (
                        <button
                          onClick={() => {
                            setSelectedReqForReview(r);
                            setReviewAction(r.status === 'submitted' ? 'approve' : 'complete');
                            setReviewNotes('');
                            setSettlementRef(r.settlementRef || '');
                            setShowReviewModal(true);
                          }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                        >
                          Review →
                        </button>
                      )}
                      {isTenant && (r.status === 'submitted' || r.status === 'under_review') && (
                        <button
                          onClick={async () => {
                            if (!window.confirm('Cancel your move-out request?')) return;
                            try {
                              const token = await getToken();
                              if (!token) return;
                              await moveOutApi.reviewMoveOutRequest(token, r.id, { action: 'cancel' }, activeRoleKey || undefined);
                              setSuccessMessage('Move-out request cancelled.');
                              await loadRequests();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to cancel.');
                            }
                          }}
                          className="text-xs font-semibold px-2.5 py-1 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {requestTotal > 10 && (
          <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="text-xs text-[#64748B]">
              Page {page} of {Math.ceil(requestTotal / 10)}
            </span>
            <button
              disabled={page * 10 >= requestTotal}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* MODAL 1: SUBMIT MOVE-OUT REQUEST */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Submit Move-Out Notice</h3>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Expected Exit Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={reqExitDate}
                  onChange={(e) => setReqExitDate(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Reason for Moving Out <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Completed semester / Relocating closer to college..."
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              {/* Bank Details for Refund */}
              <div className="p-3 bg-[#FAFDFB] rounded-xl border border-[#EFF6FF] space-y-3">
                <span className="block font-bold text-[#2563EB] text-xs uppercase tracking-wider">
                  Bank Account for Deposit Settlement
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-[#172B4D] mb-1">Account Number</label>
                    <input
                      type="text"
                      placeholder="e.g. 123456789012"
                      value={reqAccountNo}
                      onChange={(e) => setReqAccountNo(e.target.value)}
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#172B4D] mb-1">IFSC Code</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC0001234"
                      value={reqIfsc}
                      onChange={(e) => setReqIfsc(e.target.value)}
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-[#172B4D] mb-1">Account Holder Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Rahul Sharma"
                      value={reqHolderName}
                      onChange={(e) => setReqHolderName(e.target.value)}
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#172B4D] mb-1">Bank Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC Bank"
                      value={reqBankName}
                      onChange={(e) => setReqBankName(e.target.value)}
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSubmitModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Move-Out Notice'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REVIEW MOVE-OUT REQUEST */}
      {showReviewModal && selectedReqForReview && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Review Move-Out Request</h3>
              <button
                onClick={() => setShowReviewModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReviewRequest} className="space-y-4 text-xs">
              <div>
                <span className="text-[11px] font-bold text-[#64748B] uppercase block">
                  Resident
                </span>
                <span className="font-bold text-sm text-[#102A43] block mt-0.5">
                  {selectedReqForReview.tenant?.fullName || 'Resident'} • Exit Date: {formatDate(selectedReqForReview.requestedExitDate)}
                </span>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Action</label>
                <select
                  value={reviewAction}
                  onChange={(e) => setReviewAction(e.target.value as 'approve' | 'reject' | 'complete' | 'cancel')}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                >
                  <option value="approve">Approve Move-Out</option>
                  <option value="reject">Reject Request</option>
                  <option value="complete">Complete Checkout & Settlement</option>
                  <option value="cancel">Cancel</option>
                </select>
              </div>

              {reviewAction === 'complete' && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Deposit Settlement Reference
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DEP-SETTLE-2026-0089"
                    value={settlementRef}
                    onChange={(e) => setSettlementRef(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Review Notes</label>
                <textarea
                  rows={3}
                  placeholder="Notes on room inspection, key return, or deposit deductions..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowReviewModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isReviewing}
                >
                  {isReviewing ? 'Processing...' : 'Confirm Review'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MoveOutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-[#64748B]">
          Loading move-out requests...
        </div>
      }
    >
      <MoveOutContent />
    </Suspense>
  );
}
