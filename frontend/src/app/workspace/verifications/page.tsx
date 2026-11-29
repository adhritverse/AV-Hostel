'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '@/components/shell/AppShell';
import { useWorkspace } from '@/hooks/useWorkspace';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { operationsApi } from '@/lib/operations-api';
import { ROLE_KEYS } from '@/types/auth';

interface VerificationItem {
  id: string;
  name: string;
  slug: string;
  city: string;
  locality: string;
  propertyType: string;
  genderCategory: string;
  verificationStatus: string;
  submittedAt?: string;
  owner: {
    id: string;
    userId: string;
    businessName: string;
    contact?: {
      phone?: string | null;
      email?: string | null;
      city?: string | null;
    };
  };
}

export default function PropertyVerificationsPage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const [queue, setQueue] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Review modal state
  const [selectedProperty, setSelectedProperty] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [decisionAction, setDecisionAction] = useState<'approve' | 'reject' | 'request_changes' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await operationsApi.verifications.getQueue(
        token,
        {
          status: statusFilter === 'all' ? undefined : statusFilter,
        },
        activeRoleKey || undefined
      );
      const queueItems = Array.isArray(res) ? res : (res?.queue || []);
      setQueue(queueItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property verification queue.');
    } finally {
      setLoading(false);
    }
  }, [getToken, statusFilter, activeRoleKey]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleOpenReview = async (item: VerificationItem) => {
    setSelectedProperty(null);
    setDecisionAction(null);
    setDecisionReason('');
    setActionSuccess(null);
    try {
      setLoadingDetail(true);
      const token = (await getToken()) || '';
      const detail = await operationsApi.verifications.getReviewDetail(
        token,
        item.id,
        activeRoleKey || undefined
      );
      setSelectedProperty(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property review details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleMakeDecision = async () => {
    if (!selectedProperty?.property?.id || !decisionAction) return;
    try {
      setSubmittingDecision(true);
      const token = (await getToken()) || '';
      await operationsApi.verifications.makeDecision(
        token,
        selectedProperty.property.id,
        {
          decision: decisionAction,
          reason: decisionReason.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setActionSuccess(`Property verification decision recorded: ${decisionAction.replace('_', ' ').toUpperCase()}`);
      setTimeout(() => {
        setSelectedProperty(null);
        setDecisionAction(null);
        fetchQueue();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit verification decision.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const filteredQueue = queue.filter((item) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      item.name.toLowerCase().includes(term) ||
      item.city.toLowerCase().includes(term) ||
      item.locality.toLowerCase().includes(term) ||
      item.owner?.businessName?.toLowerCase().includes(term)
    );
  });

  return (
    <AppShell>
      <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
        {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#102A43] text-white">
              Municipal Governance
            </span>
            <span className="text-xs text-[#64748B] font-mono">Scope: Assigned Cities & Platform</span>
          </div>
          <h1 className="text-3xl font-black text-[#102A43] tracking-tight">
            Property Verifications Queue
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Review submitted hostel accommodations, verify physical standards, safety compliance, and approve listings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchQueue}
            disabled={loading}
          >
            🔄 Refresh Queue
          </Button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Listings' },
            { id: 'submitted', label: 'Submitted / Pending' },
            { id: 'under_review', label: 'Under Review' },
            { id: 'changes_requested', label: 'Changes Requested' },
            { id: 'verified', label: 'Verified & Approved' },
            { id: 'rejected', label: 'Rejected' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all min-h-[38px] ${
                statusFilter === tab.id
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-[#64748B] border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#102A43]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <input
            type="text"
            placeholder="Search property or owner..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)} className="text-rose-600 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          ✅ {actionSuccess}
        </div>
      )}

      {/* Verification Queue Table */}
      <Card variant="base" padding="none" rounded="card" className="overflow-hidden border border-[#E2E8F0]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#64748B] uppercase tracking-wider">
                <th className="py-3 px-4">Property Identity</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Type & Category</th>
                <th className="py-3 px-4">Hostel Owner</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#64748B]">
                    <div className="inline-block animate-spin mr-2">🔄</div>
                    Loading verification queue...
                  </td>
                </tr>
              ) : filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#64748B]">
                    <p className="font-semibold text-base text-[#102A43]">No properties found in this verification queue</p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Properties submitted by hostel owners in your assigned city scope will appear here for review.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-bold text-[#102A43]">{item.name}</div>
                      <div className="text-xs text-[#64748B] font-mono mt-0.5">ID: {item.id.slice(-6)}</div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="text-sm text-[#102A43] font-medium">{item.locality}</div>
                      <div className="text-xs text-[#2563EB] font-semibold">{item.city}</div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="capitalize px-2 py-0.5 text-xs rounded bg-slate-100 text-[#102A43] font-medium mr-2">
                        {item.propertyType}
                      </span>
                      <span className="capitalize px-2 py-0.5 text-xs rounded bg-sky-50 text-sky-700 font-medium">
                        {item.genderCategory}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="text-sm font-medium text-[#102A43]">
                        {item.owner?.businessName || 'Owner Profile Pending'}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {item.owner?.contact?.phone || item.owner?.contact?.email || 'Contact on file'}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                          item.verificationStatus === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.verificationStatus === 'submitted'
                            ? 'bg-amber-100 text-amber-800'
                            : item.verificationStatus === 'changes_requested'
                            ? 'bg-orange-100 text-orange-800'
                            : item.verificationStatus === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {item.verificationStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenReview(item)}
                      >
                        Review Property
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Review & Decision Modal */}
      {(selectedProperty || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-[#E2E8F0] p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <h3 className="text-xl font-bold text-[#102A43]">
                  Property Verification Audit & Decision
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Authority Scope: Review submitted listing details, safety rules, and media.
                </p>
              </div>
              <button
                onClick={() => setSelectedProperty(null)}
                className="text-[#64748B] hover:text-[#102A43] text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-12 text-center text-[#64748B]">
                <div className="inline-block animate-spin mr-2">🔄</div>
                Loading complete property records...
              </div>
            ) : selectedProperty ? (
              <div className="space-y-6">
                {/* Property Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                  <div>
                    <span className="text-xs font-bold text-[#64748B] uppercase">Property Name</span>
                    <p className="text-base font-bold text-[#102A43]">{selectedProperty.property.name}</p>
                    <p className="text-xs text-[#64748B] mt-1">{selectedProperty.property.address}, {selectedProperty.property.locality}, {selectedProperty.property.city}</p>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#64748B] uppercase">Classification</span>
                    <p className="text-sm font-semibold text-[#102A43] capitalize">
                      {selectedProperty.property.propertyType} • {selectedProperty.property.genderCategory}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Current Verification: <span className="font-bold text-[#2563EB]">{selectedProperty.property.verificationStatus}</span>
                    </p>
                  </div>
                </div>

                {/* Amenities & Rules */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg border border-[#E2E8F0]">
                    <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">Amenities</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedProperty.property.amenities || []).map((amenity: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded text-xs bg-slate-100 text-[#102A43]">
                          {amenity}
                        </span>
                      ))}
                      {(!selectedProperty.property.amenities || selectedProperty.property.amenities.length === 0) && (
                        <span className="text-xs text-[#64748B]">None listed</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-[#E2E8F0]">
                    <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">House Rules</h4>
                    <ul className="text-xs text-[#64748B] space-y-1 list-disc pl-4">
                      {(selectedProperty.property.rules || []).map((rule: string, idx: number) => (
                        <li key={idx}>{rule}</li>
                      ))}
                      {(!selectedProperty.property.rules || selectedProperty.property.rules.length === 0) && (
                        <li>Standard guidelines apply</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Media Proofs */}
                <div>
                  <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider mb-2">Uploaded Media & Proofs</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(selectedProperty.property.media || []).map((m: any, idx: number) => (
                      <div key={idx} className="rounded-lg border border-[#E2E8F0] overflow-hidden bg-slate-100 p-2 text-center">
                        <div className="text-xs font-bold text-[#102A43] truncate">{m.category}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{m.caption || m.assetId}</div>
                        {m.isCover && <span className="inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Cover</span>}
                      </div>
                    ))}
                    {(!selectedProperty.property.media || selectedProperty.property.media.length === 0) && (
                      <div className="col-span-3 text-xs text-[#64748B] py-3 text-center border border-dashed rounded-lg">
                        No property media attached.
                      </div>
                    )}
                  </div>
                </div>

                {/* Owner Information */}
                {selectedProperty.ownerProfile && (
                  <div className="p-4 rounded-lg bg-sky-50 border border-sky-100 text-xs text-[#102A43] space-y-1">
                    <div className="font-bold uppercase tracking-wider text-sky-900">Owner Verification Record</div>
                    <div>Business: <span className="font-semibold">{selectedProperty.ownerProfile.businessName}</span></div>
                    <div>KYC Status: <span className="font-semibold uppercase">{selectedProperty.ownerProfile.verificationStatus}</span></div>
                    <div>Contact: {selectedProperty.ownerProfile.contact?.phone || 'No phone'} • {selectedProperty.ownerProfile.contact?.email || 'No email'}</div>
                  </div>
                )}

                {/* Decision Action Selector */}
                <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
                  <h4 className="text-sm font-bold text-[#102A43]">Review Decision:</h4>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setDecisionAction('approve')}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                        decisionAction === 'approve'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                      }`}
                    >
                      ✓ Approve Listing
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecisionAction('request_changes')}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                        decisionAction === 'request_changes'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50'
                      }`}
                    >
                      ⚠️ Request Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecisionAction('reject')}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                        decisionAction === 'reject'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
                      }`}
                    >
                      ✕ Reject Listing
                    </button>
                  </div>

                  {decisionAction && (
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-[#102A43]">
                        Decision Feedback / Reason (Visible to Owner)
                      </label>
                      <textarea
                        rows={3}
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                        placeholder="e.g. Approved following municipal inspection / Please upload clear fire exit certificate..."
                        className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedProperty(null)}
                      disabled={submittingDecision}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleMakeDecision}
                      disabled={!decisionAction || submittingDecision}
                    >
                      {submittingDecision ? 'Submitting...' : 'Confirm Decision'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
      </div>
    </AppShell>
  );
}
