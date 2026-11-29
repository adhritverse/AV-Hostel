'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { enquiryApi } from '../../../lib/enquiry-api';
import { formatDate } from '../../../lib/format';
import { SanitizedEnquiry, EnquiryStatus } from '../../../types/enquiry';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function EnquiriesWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner } = usePermissions();

  const [enquiries, setEnquiries] = useState<SanitizedEnquiry[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Response / Status Update Modal (Owner Workflow)
  const [selectedEnquiry, setSelectedEnquiry] = useState<SanitizedEnquiry | null>(null);
  const [newStatus, setNewStatus] = useState<EnquiryStatus>('contacted');
  const [responseText, setResponseText] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const loadEnquiries = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await enquiryApi.listEnquiries(
        token,
        {
          status: statusFilter !== 'all' ? (statusFilter as EnquiryStatus) : undefined,
          limit: 50,
        },
        activeRoleKey || undefined
      );

      const items = Array.isArray(res)
        ? res
        : Array.isArray(res?.enquiries)
        ? res.enquiries
        : [];
      setEnquiries(items);
      setTotal(res?.pagination?.total ?? items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve enquiries.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, statusFilter, activeRoleKey]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadEnquiries();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadEnquiries]);

  const handleUpdateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry) return;

    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await enquiryApi.updateEnquiry(
        token,
        selectedEnquiry.id,
        {
          status: newStatus,
          response: responseText.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setSuccessMessage('Enquiry record updated successfully.');
      setSelectedEnquiry(null);
      await loadEnquiries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update enquiry.');
    } finally {
      setIsUpdating(false);
    }
  };

  const getStatusBadge = (status: EnquiryStatus) => {
    switch (status) {
      case 'new':
        return <Badge variant="lime">New</Badge>;
      case 'contacted':
        return <Badge variant="forest">Contacted</Badge>;
      case 'visit_scheduled':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            Visit Scheduled
          </span>
        );
      case 'visited':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            Visited
          </span>
        );
      case 'converted':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
            Converted to Resident
          </span>
        );
      case 'closed':
        return <Badge variant="neutral">Closed</Badge>;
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
                {isOwner ? 'Owner Lead Hub' : 'Resident Hub'}
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Role: {activeRoleKey || 'student_tenant'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              {isOwner ? 'Prospective Resident Enquiries' : 'My Property Enquiries'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              {isOwner
                ? 'Review tenant questions, update inquiry stages, and follow up with leads.'
                : 'Track questions and move-in correspondence sent to hostel managers.'}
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
            <span className="text-xs font-bold text-[#102A43]">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
            >
              <option value="all">All Enquiries ({total})</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="visit_scheduled">Visit Scheduled</option>
              <option value="visited">Visited</option>
              <option value="converted">Converted</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <button
            onClick={() => void loadEnquiries()}
            className="text-xs text-[#2563EB] font-semibold hover:underline"
          >
            ↻ Refresh List
          </button>
        </Card>

        {/* Enquiries List */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading enquiry records...
          </div>
        ) : (enquiries || []).length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">💬</span>
            <h3 className="text-base font-bold text-[#102A43]">No Enquiries Found</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              {isOwner
                ? 'No prospective residents have submitted questions for your properties yet.'
                : 'You have not submitted enquiries yet. Browse verified listings and reach out to hostel managers.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {(enquiries || []).map((enq) => (
              <Card
                key={enq.id}
                variant="base"
                padding="lg"
                rounded="card"
                className="space-y-4 border border-[#E2E8F0]"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[#102A43]">
                        {enq.property?.name || 'Property'}
                      </h3>
                      {getStatusBadge(enq.status)}
                    </div>
                    {enq.property && (
                      <p className="text-xs text-[#64748B]">
                        📍 {enq.property.locality}, {enq.property.city}
                      </p>
                    )}
                  </div>

                  <span className="text-[11px] text-[#64748B] font-mono shrink-0">
                    Received: {formatDate(enq.createdAt)}
                  </span>
                </div>

                {/* Message Content */}
                <div className="p-3.5 bg-[#F8FAFC] rounded-xl text-xs space-y-1 text-[#102A43]">
                  <span className="text-[10px] uppercase font-bold text-[#64748B] tracking-wider block">
                    Message
                  </span>
                  <p className="leading-relaxed whitespace-pre-line">{enq.message}</p>
                </div>

                {/* Details Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {enq.preferredMoveInDate && (
                    <div className="p-3 bg-white rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Preferred Move-in Date
                      </span>
                      <span className="font-bold text-[#2563EB] mt-0.5 block">
                        {formatDate(enq.preferredMoveInDate)}
                      </span>
                    </div>
                  )}

                  {enq.student && isOwner && (
                    <div className="p-3 bg-white rounded-xl border border-[#E2E8F0]">
                      <span className="text-[10px] text-[#64748B] block font-semibold">
                        Sender Information
                      </span>
                      <span className="font-bold text-[#102A43] block">
                        {enq.student.displayName}
                      </span>
                      <span className="text-[#64748B] text-[11px] block">
                        {enq.student.email} {enq.student.phone && `• ${enq.student.phone}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Manager Response (if any) */}
                {enq.response && (
                  <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs space-y-1">
                    <span className="text-[10px] font-bold text-[#2563EB] uppercase tracking-wider block">
                      Hostel Manager Response
                    </span>
                    <p className="text-[#1D4ED8] leading-relaxed">{enq.response}</p>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                  {enq.property && (
                    <Link
                      href={`/marketplace/${enq.property.slug}`}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View Property Details →
                    </Link>
                  )}

                  {isOwner && (
                    <button
                      onClick={() => {
                        setSelectedEnquiry(enq);
                        setNewStatus(enq.status);
                        setResponseText(enq.response || '');
                      }}
                      className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#2563EB] text-[#2563EB] hover:bg-[#1D4ED8]"
                    >
                      Update Status / Reply
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Owner Update Modal */}
      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Update Enquiry Status</h3>
              <button onClick={() => setSelectedEnquiry(null)} className="text-gray-400 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateEnquiry} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Enquiry Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as EnquiryStatus)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="visit_scheduled">Visit Scheduled</option>
                  <option value="visited">Visited</option>
                  <option value="converted">Converted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Response / Internal Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="e.g. Telephoned resident; confirmed double sharing room pricing..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setSelectedEnquiry(null)}
                  className="px-3 py-1.5 text-xs text-[#64748B]"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={isUpdating}>
                  {isUpdating ? 'Saving...' : 'Save Update'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
