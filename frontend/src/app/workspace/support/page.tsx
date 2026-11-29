'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { supportApi } from '../../../lib/support-api';
import {
  SanitizedSupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  CreateSupportTicketPayload,
  UpdateSupportTicketPayload,
  SupportTicketPaginationInfo,
} from '../../../types/support';
import { ROLE_KEYS } from '../../../types/auth';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
} from '../../../components/property-manager';

const CATEGORIES: { label: string; value: SupportTicketCategory | 'all' }[] = [
  { label: 'All Categories', value: 'all' },
  { label: 'General Enquiry', value: 'general' },
  { label: 'Booking & Reservations', value: 'booking' },
  { label: 'Payments & Invoicing', value: 'payment' },
  { label: 'Owner Onboarding', value: 'onboarding' },
  { label: 'Hostel Verification', value: 'verification' },
  { label: 'Technical Platform Bug', value: 'technical' },
];

const STATUSES: { label: string; value: SupportTicketStatus | 'all' }[] = [
  { label: 'All Statuses', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Closed', value: 'closed' },
  { label: 'Cancelled', value: 'cancelled' },
];

const PRIORITIES: { label: string; value: SupportTicketPriority | 'all' }[] = [
  { label: 'All Priorities', value: 'all' },
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
  { label: 'Urgent', value: 'urgent' },
];

function SupportContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const isStaff =
    activeRoleKey === ROLE_KEYS.SUPER_ADMIN || activeRoleKey === ROLE_KEYS.PLATFORM_MANAGER;

  const [tickets, setTickets] = useState<SanitizedSupportTicket[]>([]);
  const [pagination, setPagination] = useState<SupportTicketPaginationInfo>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [filterStatus, setFilterStatus] = useState<SupportTicketStatus | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<SupportTicketCategory | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<SupportTicketPriority | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [activeTicket, setActiveTicket] = useState<SanitizedSupportTicket | null>(null);

  // Create form state
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState<SupportTicketCategory>('general');
  const [newPriority, setNewPriority] = useState<SupportTicketPriority>('medium');
  const [newScope, setNewScope] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update staff form state
  const [updateStatus, setUpdateStatus] = useState<SupportTicketStatus>('open');
  const [updatePriority, setUpdatePriority] = useState<SupportTicketPriority>('medium');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const fetchTickets = useCallback(
    async (page = 1) => {
      try {
        setIsLoading(true);
        setError(null);
        const token = await getToken();
        if (!token) return;

        const res = await supportApi.listTickets(
          token,
          {
            status: filterStatus === 'all' ? undefined : filterStatus,
            category: filterCategory === 'all' ? undefined : filterCategory,
            priority: filterPriority === 'all' ? undefined : filterPriority,
            page,
            limit: 20,
          },
          activeRoleKey || undefined
        );

        setTickets(res.tickets);
        setPagination(res.pagination);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load support tickets.');
      } finally {
        setIsLoading(false);
      }
    },
    [getToken, activeRoleKey, filterStatus, filterCategory, filterPriority]
  );

  useEffect(() => {
    queueMicrotask(() => {
      fetchTickets(1);
    });
  }, [fetchTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDescription.trim()) return;

    try {
      setIsSubmitting(true);
      setError(null);
      const token = await getToken();
      if (!token) return;

      const payload: CreateSupportTicketPayload = {
        subject: newSubject.trim(),
        description: newDescription.trim(),
        category: newCategory,
        priority: newPriority,
        scope: newScope.trim() || undefined,
      };

      const res = await supportApi.createTicket(token, payload, activeRoleKey || undefined);
      setTickets((prev) => [res.ticket, ...prev]);
      setShowCreateModal(false);
      setNewSubject('');
      setNewDescription('');
      setNewCategory('general');
      setNewPriority('medium');
      setNewScope('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create support ticket.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDetailModal = (ticket: SanitizedSupportTicket) => {
    setActiveTicket(ticket);
    setUpdateStatus(ticket.status);
    setUpdatePriority(ticket.priority);
    setResolutionNotes(ticket.resolutionNotes || '');
    setInternalNotes(ticket.internalNotes || '');
  };

  const handleCancelOwnTicket = async (ticketId: string) => {
    try {
      setIsUpdating(true);
      const token = await getToken();
      if (!token) return;

      const res = await supportApi.updateTicket(
        token,
        ticketId,
        { status: 'cancelled' },
        activeRoleKey || undefined
      );

      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      setActiveTicket(res.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel ticket.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateTicketByStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;

    try {
      setIsUpdating(true);
      const token = await getToken();
      if (!token) return;

      const payload: UpdateSupportTicketPayload = {
        status: updateStatus,
        priority: updatePriority,
        resolutionNotes: resolutionNotes.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
      };

      const res = await supportApi.updateTicket(
        token,
        activeTicket.id,
        payload,
        activeRoleKey || undefined
      );

      setTickets((prev) => prev.map((t) => (t.id === activeTicket.id ? res.ticket : t)));
      setActiveTicket(res.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Support & Help Desk"
        subtitle="Submit service requests, report platform issues, and track official support resolutions."
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Support' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Submit Ticket</span>
          </button>
        }
      />

      {/* Error state */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold text-red-800 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status selector */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold text-[#64748B]">Status:</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as SupportTicketStatus | 'all')}
              className="text-xs p-1.5 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB] font-medium"
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Category selector */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold text-[#64748B]">Category:</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as SupportTicketCategory | 'all')}
              className="text-xs p-1.5 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB] font-medium"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Priority selector */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold text-[#64748B]">Priority:</label>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as SupportTicketPriority | 'all')}
              className="text-xs p-1.5 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB] font-medium"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <span className="text-xs text-[#64748B]">
          Showing {tickets.length} of {pagination.total} tickets
        </span>
      </div>

      {/* Tickets listing */}
      {isLoading ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center text-[#64748B]">
          <div className="animate-spin h-8 w-8 border-4 border-[#2563EB] border-t-transparent rounded-full mx-auto mb-4" />
          Loading support tickets...
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-[#F4F7F5] flex items-center justify-center mx-auto text-[#2563EB] font-bold text-xl">
            💬
          </div>
          <h3 className="font-bold text-base text-[#102A43]">No support tickets found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Need assistance or have questions regarding your hostel or platform features? Click Submit Support Ticket above.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-[#2563EB]/40 transition-colors shadow-xs"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#2563EB]">
                      {t.ticketNumber}
                    </span>
                    <h3 className="font-bold text-sm text-[#102A43]">{t.subject}</h3>
                    <Badge variant="neutral">
                      {t.category}
                    </Badge>
                    <Badge variant={t.status === 'resolved' || t.status === 'closed' ? 'forest' : t.status === 'in_progress' ? 'lime' : 'neutral'}>
                      {t.status.replace('_', ' ')}
                    </Badge>
                  </div>

                  <p className="text-xs text-[#64748B] line-clamp-2">
                    {t.description}
                  </p>

                  <div className="flex items-center gap-3 pt-1 text-[11px] text-[#64748B] flex-wrap">
                    <span>Opened: {formatDate(t.createdAt)}</span>
                    {t.creator?.displayName && (
                      <span>By: <span className="font-semibold text-[#102A43]">{t.creator.displayName}</span></span>
                    )}
                    {t.scope && (
                      <span>Scope: <span className="font-mono">{t.scope}</span></span>
                    )}
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenDetailModal(t)}
                >
                  View Details →
                </Button>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-between items-center pt-4 px-2 text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchTickets(pagination.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchTickets(pagination.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Support Ticket Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-[#E2E8F0] max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-[#E2E8F0] pb-3">
              <h2 className="text-lg font-bold text-[#102A43]">Submit Support Ticket</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">Subject *</label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Summary of issue or question (e.g., Booking refund verification query)"
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  minLength={3}
                  maxLength={200}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Category *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SupportTicketCategory)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                    required
                  >
                    <option value="general">General Enquiry</option>
                    <option value="booking">Booking & Reservations</option>
                    <option value="payment">Payments & Invoicing</option>
                    <option value="onboarding">Owner Onboarding</option>
                    <option value="verification">Hostel Verification</option>
                    <option value="technical">Technical Platform Bug</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as SupportTicketPriority)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Scope / City (Optional)</label>
                <input
                  type="text"
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value)}
                  placeholder="e.g. Pune, Bangalore, or Property Name"
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  maxLength={100}
                />
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Detailed Description *</label>
                <textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Please provide full details, timestamps, or identifiers to help resolve your request."
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB] min-h-[120px]"
                  minLength={5}
                  maxLength={3000}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Ticket'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Details & Resolution Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl border border-[#E2E8F0] max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b border-[#E2E8F0] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#2563EB]">
                    {activeTicket.ticketNumber}
                  </span>
                  <Badge variant={activeTicket.status === 'resolved' || activeTicket.status === 'closed' ? 'forest' : activeTicket.status === 'in_progress' ? 'lime' : 'neutral'}>
                    {activeTicket.status.replace('_', ' ')}
                  </Badge>
                </div>
                <h2 className="text-base font-bold text-[#102A43] mt-1">{activeTicket.subject}</h2>
              </div>
              <button
                onClick={() => setActiveTicket(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#FAFDFB] p-3 rounded-xl border border-[#E2E8F0] space-y-1 text-[#64748B]">
                <div>Category: <span className="font-semibold text-[#102A43] capitalize">{activeTicket.category}</span></div>
                <div>Priority: <span className="font-semibold text-[#102A43] capitalize">{activeTicket.priority}</span></div>
                <div>Created: <span className="font-semibold text-[#102A43]">{formatDate(activeTicket.createdAt)}</span></div>
                {activeTicket.creator?.displayName && (
                  <div>Requester: <span className="font-semibold text-[#102A43]">{activeTicket.creator.displayName} ({activeTicket.creator.email})</span></div>
                )}
                {activeTicket.scope && (
                  <div>Scope: <span className="font-mono text-[#102A43]">{activeTicket.scope}</span></div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-[#102A43] mb-1">Description:</h4>
                <div className="p-3 bg-white border border-[#E2E8F0] rounded-xl whitespace-pre-wrap text-[#4A5568]">
                  {activeTicket.description}
                </div>
              </div>

              {activeTicket.resolutionNotes && (
                <div className="p-3 bg-[#EFF6FF] rounded-xl border border-[#2563EB]/20 space-y-1">
                  <h4 className="font-bold text-[#2563EB]">Resolution Summary:</h4>
                  <p className="text-[#2563EB] whitespace-pre-wrap">{activeTicket.resolutionNotes}</p>
                  {activeTicket.resolvedAt && (
                    <div className="text-[10px] text-[#64748B] pt-1">
                      Resolved on {formatDate(activeTicket.resolvedAt)}
                    </div>
                  )}
                </div>
              )}

              {/* Staff update actions (Super Admin / Platform Manager) */}
              {isStaff ? (
                <form onSubmit={handleUpdateTicketByStaff} className="p-4 bg-[#F4F7F5] rounded-xl border border-[#E2E8F0] space-y-3 mt-4">
                  <h4 className="font-bold text-[#102A43] text-xs">Staff Management & Resolution</h4>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#102A43] mb-1">Update Status</label>
                      <select
                        value={updateStatus}
                        onChange={(e) => setUpdateStatus(e.target.value as SupportTicketStatus)}
                        className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-[#102A43] mb-1">Update Priority</label>
                      <select
                        value={updatePriority}
                        onChange={(e) => setUpdatePriority(e.target.value as SupportTicketPriority)}
                        className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#102A43] mb-1">Resolution Notes (Visible to Requester)</label>
                    <textarea
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Explain resolution steps taken or outcome for the user..."
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white min-h-[60px]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#102A43] mb-1">Internal Notes (Staff Only)</label>
                    <textarea
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Internal audit remarks or operational logs..."
                      className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-white min-h-[50px]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={isUpdating}
                    >
                      {isUpdating ? 'Saving...' : 'Save Resolution'}
                    </Button>
                  </div>
                </form>
              ) : (
                /* Regular user cancel button if ticket is open */
                activeTicket.status === 'open' && (
                  <div className="pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCancelOwnTicket(activeTicket.id)}
                      disabled={isUpdating}
                    >
                      {isUpdating ? 'Cancelling...' : 'Cancel This Ticket'}
                    </Button>
                  </div>
                )
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-[#E2E8F0]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTicket(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SupportPage() {
  return (
    <>
      <SupportContent />
    </>
  );
}
