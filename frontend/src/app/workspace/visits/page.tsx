'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { visitApi } from '../../../lib/visit-api';
import { formatDate } from '../../../lib/format';
import { SanitizedVisit, VisitStatus } from '../../../types/visit';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function VisitsWorkspacePage() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isStudent } = usePermissions();

  const [visits, setVisits] = useState<SanitizedVisit[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Owner Update State
  const [selectedVisit, setSelectedVisit] = useState<SanitizedVisit | null>(null);
  const [updateStatus, setUpdateStatus] = useState<VisitStatus>('scheduled');
  const [scheduledAtTime, setScheduledAtTime] = useState('');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const loadVisits = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await visitApi.listVisits(
        token,
        {
          status: statusFilter !== 'all' ? (statusFilter as VisitStatus) : undefined,
          limit: 50,
        },
        activeRoleKey || undefined
      );

      const items = Array.isArray(res)
        ? res
        : Array.isArray(res?.visits)
        ? res.visits
        : [];
      setVisits(items);
      setTotal(res?.pagination?.total ?? items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve visits.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, statusFilter, activeRoleKey]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadVisits();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadVisits]);

  // Student Action: Cancel Visit
  const handleCancelVisit = async (visitId: string) => {
    if (!confirm('Are you sure you want to cancel this visit request?')) return;
    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await visitApi.updateVisit(
        token,
        visitId,
        { status: 'cancelled' },
        activeRoleKey || undefined
      );

      setSuccessMessage('Visit request cancelled.');
      await loadVisits();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel visit.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Owner Action: Schedule / Complete Visit
  const handleOwnerUpdateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisit) return;

    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await visitApi.updateVisit(
        token,
        selectedVisit.id,
        {
          status: updateStatus,
          scheduledAt: scheduledAtTime ? new Date(scheduledAtTime).toISOString() : undefined,
          outcome: outcomeNotes.trim() || undefined,
        },
        activeRoleKey || undefined
      );

      setSuccessMessage('Visit appointment updated successfully.');
      setSelectedVisit(null);
      await loadVisits();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update visit.');
    } finally {
      setIsUpdating(false);
    }
  };

  const getStatusBadge = (status: VisitStatus) => {
    switch (status) {
      case 'requested':
        return <Badge variant="lime">Requested</Badge>;
      case 'scheduled':
        return <Badge variant="forest">Confirmed Schedule</Badge>;
      case 'completed':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
            Completed
          </span>
        );
      case 'cancelled':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-700">
            Cancelled
          </span>
        );
      case 'no_show':
        return (
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-rose-100 text-rose-800 border border-rose-300">
            No-Show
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
                {isOwner ? 'Manager Visit Agenda' : 'Resident Tours'}
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Role: {activeRoleKey || 'student_tenant'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              {isOwner ? 'Scheduled Property Visits' : 'My Scheduled Visits'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              {isOwner
                ? 'Confirm appointment dates, conduct prospective student tours, and log tour outcomes.'
                : 'Manage and review scheduled on-site property visits.'}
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
              <option value="all">All Visits ({total})</option>
              <option value="requested">Requested</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No-Show</option>
            </select>
          </div>

          <button
            onClick={() => void loadVisits()}
            className="text-xs text-[#2563EB] font-semibold hover:underline"
          >
            ↻ Refresh List
          </button>
        </Card>

        {/* Visits List */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading visit records...
          </div>
        ) : (visits || []).length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">🗓️</span>
            <h3 className="text-base font-bold text-[#102A43]">No Visits Found</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              {isOwner
                ? 'No prospective residents have requested property visits.'
                : 'You have not scheduled any hostel tours yet. Browse listings to request a tour.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {(visits || []).map((v) => (
              <Card
                key={v.id}
                variant="base"
                padding="lg"
                rounded="card"
                className="space-y-4 border border-[#E2E8F0]"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[#102A43]">
                        {v.property?.name || 'Property Visit'}
                      </h3>
                      {getStatusBadge(v.status)}
                    </div>
                    {v.property && (
                      <p className="text-xs text-[#64748B]">
                        📍 {v.property.locality}, {v.property.city}
                      </p>
                    )}
                  </div>

                  <span className="text-[11px] text-[#64748B] font-mono shrink-0">
                    ID: {v.id.substring(0, 8)}...
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                    <span className="text-[10px] text-[#64748B] block font-semibold">
                      Requested Appointment Date
                    </span>
                    <span className="font-bold text-[#102A43] mt-0.5 block">
                      {formatDate(v.requestedAt)}
                    </span>
                  </div>

                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                    <span className="text-[10px] text-[#64748B] block font-semibold">
                      Confirmed Scheduled Time
                    </span>
                    <span className="font-bold text-[#2563EB] mt-0.5 block">
                      {v.scheduledAt ? formatDate(v.scheduledAt) : 'Pending Confirmation'}
                    </span>
                  </div>
                </div>

                {v.notes && (
                  <div className="p-3 bg-[#F8FAFC] rounded-xl text-xs space-y-1 text-[#172B4D]">
                    <span className="text-[10px] font-bold text-[#64748B] block uppercase tracking-wider">
                      Visit Notes
                    </span>
                    <p>{v.notes}</p>
                  </div>
                )}

                {v.outcome && (
                  <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs space-y-1">
                    <span className="text-[10px] font-bold text-[#2563EB] block uppercase tracking-wider">
                      Tour Outcome
                    </span>
                    <p className="text-[#1D4ED8]">{v.outcome}</p>
                  </div>
                )}

                {v.student && isOwner && (
                  <div className="p-3 bg-white rounded-xl border border-[#E2E8F0] text-xs">
                    <span className="text-[10px] text-[#64748B] block font-semibold">
                      Visitor Contact
                    </span>
                    <span className="font-bold text-[#102A43] block">
                      {v.student.displayName}
                    </span>
                    <span className="text-[#64748B] text-[11px] block">
                      {v.student.email} {v.student.phone && `• ${v.student.phone}`}
                    </span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                  {v.property && (
                    <Link
                      href={`/marketplace/${v.property.slug}`}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View Property Details →
                    </Link>
                  )}

                  <div className="flex items-center gap-2">
                    {/* Student can cancel requested or scheduled visit */}
                    {isStudent && (v.status === 'requested' || v.status === 'scheduled') && (
                      <button
                        onClick={() => handleCancelVisit(v.id)}
                        disabled={isUpdating}
                        className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100"
                      >
                        Cancel Visit
                      </button>
                    )}

                    {/* Owner can manage schedule / outcome */}
                    {isOwner && (
                      <button
                        onClick={() => {
                          setSelectedVisit(v);
                          setUpdateStatus(v.status);
                          setOutcomeNotes(v.outcome || '');
                        }}
                        className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#2563EB] text-[#2563EB] hover:bg-[#1D4ED8]"
                      >
                        Manage Schedule / Outcome
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Owner Update Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Manage Visit Appointment</h3>
              <button onClick={() => setSelectedVisit(null)} className="text-gray-400 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleOwnerUpdateVisit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Visit Status
                </label>
                <select
                  value={updateStatus}
                  onChange={(e) => setUpdateStatus(e.target.value as VisitStatus)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                >
                  <option value="requested">Requested</option>
                  <option value="scheduled">Scheduled / Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="no_show">No-Show</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Confirmed Schedule Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAtTime}
                  onChange={(e) => setScheduledAtTime(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Tour Outcome / Follow-up Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  placeholder="e.g. Completed hostel tour; prospective resident interested in room 204..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setSelectedVisit(null)}
                  className="px-3 py-1.5 text-xs text-[#64748B]"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={isUpdating}>
                  {isUpdating ? 'Saving...' : 'Save Appointment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
