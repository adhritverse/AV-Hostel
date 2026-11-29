'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '@/components/shell/AppShell';
import { useWorkspace } from '@/hooks/useWorkspace';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { ownerApi } from '@/lib/owner-api';
import { ROLE_KEYS } from '@/types/auth';

interface OwnerQueueItem {
  id: string;
  userId: string;
  businessName: string;
  contact: {
    phone?: string;
    email?: string;
    city?: string;
    state?: string;
    address?: string;
  };
  verificationStatus: string;
  documentRefs: Array<{
    assetId: string;
    documentType: string;
    originalFilename?: string;
    uploadedAt: string;
  }>;
  user?: {
    email: string;
    fullName?: string;
    phone?: string;
    status: string;
  };
  propertiesCount: number;
  createdAt: string;
}

export default function OwnerKycReviewPage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const [owners, setOwners] = useState<OwnerQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Review modal state
  const [selectedOwner, setSelectedOwner] = useState<OwnerQueueItem | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<'verified' | 'rejected' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = (await getToken()) || '';
      const res = await ownerApi.listOnboardingQueue(
        token,
        {
          status: statusFilter === 'all' ? undefined : statusFilter,
          search: searchTerm.trim() || undefined,
        },
        activeRoleKey || undefined
      );
      setOwners(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load owner KYC queue.');
    } finally {
      setLoading(false);
    }
  }, [getToken, statusFilter, searchTerm, activeRoleKey]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleOpenAudit = (item: OwnerQueueItem) => {
    setSelectedOwner(item);
    setDecisionStatus(null);
    setDecisionReason('');
    setActionSuccess(null);
  };

  const handleMakeDecision = async () => {
    if (!selectedOwner || !decisionStatus) return;
    try {
      setSubmitting(true);
      const token = (await getToken()) || '';
      await ownerApi.reviewOwnerKyc(
        token,
        selectedOwner.id,
        {
          status: decisionStatus,
          reason: decisionReason.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setActionSuccess(`Owner KYC successfully updated to ${decisionStatus.toUpperCase()}`);
      setTimeout(() => {
        setSelectedOwner(null);
        setDecisionStatus(null);
        fetchQueue();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit KYC decision.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
        {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#102A43] text-white">
              Compliance & Verification
            </span>
            <span className="text-xs text-[#64748B] font-mono">Scope: Municipal Owner Onboarding</span>
          </div>
          <h1 className="text-3xl font-black text-[#102A43] tracking-tight">
            Hostel Owner KYC & Onboarding Review
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Audit hostel owners, business registration proofs, government identities, and bank verification documents.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchQueue}
            disabled={loading}
          >
            🔄 Refresh Audits
          </Button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Owners' },
            { id: 'pending', label: 'Pending KYC Review' },
            { id: 'verified', label: 'Verified Partners' },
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
            placeholder="Search business, email, phone, city..."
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

      {/* KYC Table */}
      <Card variant="base" padding="none" rounded="card" className="overflow-hidden border border-[#E2E8F0]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#64748B] uppercase tracking-wider">
                <th className="py-3 px-4">Owner / Business Entity</th>
                <th className="py-3 px-4">Contact & Location</th>
                <th className="py-3 px-4">Uploaded Proofs</th>
                <th className="py-3 px-4">Properties</th>
                <th className="py-3 px-4">KYC Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#64748B]">
                    <div className="inline-block animate-spin mr-2">🔄</div>
                    Loading owner onboarding records...
                  </td>
                </tr>
              ) : owners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#64748B]">
                    <p className="font-semibold text-base text-[#102A43]">No owner onboarding records found</p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Owners registered in your assigned municipal scope will appear here for KYC compliance verification.
                    </p>
                  </td>
                </tr>
              ) : (
                owners.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-bold text-[#102A43]">{item.businessName || 'Unnamed Business'}</div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {item.user?.fullName ? `${item.user.fullName} (${item.user.email})` : item.user?.email || 'Registered Owner'}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="text-sm text-[#102A43] font-medium">
                        {item.contact?.phone || item.user?.phone || 'No phone recorded'}
                      </div>
                      <div className="text-xs text-[#2563EB] font-semibold">
                        {item.contact?.city || 'City pending'} {item.contact?.state ? `, ${item.contact.state}` : ''}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-[#102A43]">
                          {(item.documentRefs || []).length} Document{(item.documentRefs || []).length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="text-xs font-semibold text-[#102A43]">
                        {item.propertiesCount} listing{item.propertiesCount === 1 ? '' : 's'}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                          item.verificationStatus === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.verificationStatus === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {item.verificationStatus}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenAudit(item)}
                      >
                        Audit KYC
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Audit & Decision Modal */}
      {selectedOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E2E8F0] p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <h3 className="text-xl font-bold text-[#102A43]">
                  Owner KYC Compliance Audit
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Authority Scope: Inspect identity documents and approve onboarding credentials.
                </p>
              </div>
              <button
                onClick={() => setSelectedOwner(null)}
                className="text-[#64748B] hover:text-[#102A43] text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6">
              {/* Owner Overview */}
              <div className="p-4 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2 text-xs">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="font-bold text-[#64748B] uppercase">Business Entity</span>
                    <p className="text-base font-bold text-[#102A43]">{selectedOwner.businessName}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                      selectedOwner.verificationStatus === 'verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : selectedOwner.verificationStatus === 'pending'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {selectedOwner.verificationStatus}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                  <div>Contact Email: <span className="font-medium text-[#102A43]">{selectedOwner.contact?.email || selectedOwner.user?.email || 'N/A'}</span></div>
                  <div>Phone: <span className="font-medium text-[#102A43]">{selectedOwner.contact?.phone || selectedOwner.user?.phone || 'N/A'}</span></div>
                  <div>City: <span className="font-medium text-[#102A43]">{selectedOwner.contact?.city || 'N/A'}</span></div>
                  <div>Address: <span className="font-medium text-[#102A43]">{selectedOwner.contact?.address || 'N/A'}</span></div>
                </div>
              </div>

              {/* Submitted Proofs */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#102A43] uppercase tracking-wider">
                  Submitted Proofs & Regulatory Documents
                </h4>
                {(selectedOwner.documentRefs || []).length === 0 ? (
                  <div className="p-4 border border-dashed rounded-lg text-center text-xs text-[#64748B]">
                    No identity or property ownership documents uploaded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedOwner.documentRefs.map((doc, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                      >
                        <div>
                          <div className="font-bold text-[#102A43] uppercase tracking-wide">
                            📄 {doc.documentType.replace('_', ' ')}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 font-mono">
                            Ref: {doc.assetId} {doc.originalFilename ? `(${doc.originalFilename})` : ''}
                          </div>
                        </div>
                        <span className="text-[11px] text-emerald-700 font-semibold px-2 py-0.5 bg-emerald-50 rounded">
                          Uploaded
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Decision Section */}
              <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
                <h4 className="text-sm font-bold text-[#102A43]">Audit Decision:</h4>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDecisionStatus('verified')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                      decisionStatus === 'verified'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    ✓ Verify & Approve KYC
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecisionStatus('rejected')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                      decisionStatus === 'rejected'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
                    }`}
                  >
                    ✕ Reject / Request Re-submission
                  </button>
                </div>

                {decisionStatus && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[#102A43]">
                      Audit Remarks / Reason (Stored in Audit Trail)
                    </label>
                    <textarea
                      rows={3}
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="e.g. Government business registration verified against municipal records..."
                      className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedOwner(null)}
                    disabled={submitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleMakeDecision}
                    disabled={!decisionStatus || submitting}
                  >
                    {submitting ? 'Submitting...' : 'Confirm KYC Decision'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </AppShell>
  );
}
