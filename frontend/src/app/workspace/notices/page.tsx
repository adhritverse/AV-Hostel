'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { noticeApi } from '../../../lib/notice-api';
import { propertyApi } from '../../../lib/property-api';
import {
  SanitizedNotice,
  NoticeAudience,
  NoticePriority,
  NoticeStatus,
  CreateNoticePayload,
  UpdateNoticePayload,
} from '../../../types/notice';
import { Property } from '../../../types/property';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';
import { formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

function NoticesContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const isTenant = activeRoleKey === ROLE_KEYS.STUDENT_TENANT;
  const canManageNotices = can('tenant.allocation.manage') || !isTenant;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [notices, setNotices] = useState<SanitizedNotice[]>([]);
  const [noticeTotal, setNoticeTotal] = useState(0);
  const [properties, setProperties] = useState<Property[]>([]);

  // Filters
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [audienceFilter, setAudienceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createPropertyId, setCreatePropertyId] = useState('');
  const [createTitle, setCreateTitle] = useState('');
  const [createBody, setCreateBody] = useState('');
  const [createAudience, setCreateAudience] = useState<NoticeAudience>('all');
  const [createPriority, setCreatePriority] = useState<NoticePriority>('standard');
  const [createStatus, setCreateStatus] = useState<NoticeStatus>('published');
  const [createExpiresAt, setCreateExpiresAt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Detail Modal
  const [selectedNoticeForView, setSelectedNoticeForView] = useState<SanitizedNotice | null>(null);

  // Edit Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editNoticeId, setEditNoticeId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editAudience, setEditAudience] = useState<NoticeAudience>('all');
  const [editPriority, setEditPriority] = useState<NoticePriority>('standard');
  const [editStatus, setEditStatus] = useState<NoticeStatus>('published');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Fetch properties
  const fetchProperties = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props);
      if (props.length > 0 && !createPropertyId) {
        setCreatePropertyId(props[0].id);
      }
    } catch {
      // Non-fatal if properties fail to load or tenant doesn't own properties
    }
  }, [getToken, activeRoleKey, createPropertyId]);

  // Fetch notices
  const loadNotices = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await noticeApi.listNotices(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          audience: audienceFilter !== 'all' ? (audienceFilter as NoticeAudience) : undefined,
          status: statusFilter !== 'all' ? (statusFilter as NoticeStatus) : undefined,
          page,
          limit: 10,
        },
        activeRoleKey || undefined
      );

      setNotices(res.notices);
      setNoticeTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load notices.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, audienceFilter, statusFilter, page]);

  useEffect(() => {
    queueMicrotask(() => {
      fetchProperties();
      loadNotices();
    });
  }, [fetchProperties, loadNotices]);

  // Create Notice Handler
  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim() || !createBody.trim() || !createPropertyId) {
      setError('Title, notice message, and property are required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: CreateNoticePayload = {
        propertyId: createPropertyId,
        title: createTitle.trim(),
        body: createBody.trim(),
        audience: createAudience,
        priority: createPriority,
        status: createStatus,
      };

      if (createExpiresAt) {
        payload.expiresAt = new Date(createExpiresAt).toISOString();
      }

      await noticeApi.createNotice(token, payload, activeRoleKey || undefined);

      setSuccessMessage('Notice published successfully.');
      setShowCreateModal(false);
      setCreateTitle('');
      setCreateBody('');
      setCreateExpiresAt('');
      await loadNotices();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to publish notice.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (notice: SanitizedNotice) => {
    setEditNoticeId(notice.id);
    setEditTitle(notice.title);
    setEditBody(notice.body);
    setEditAudience(notice.audience);
    setEditPriority(notice.priority);
    setEditStatus(notice.status);
    setEditExpiresAt(
      notice.expiresAt ? new Date(notice.expiresAt).toISOString().split('T')[0] : ''
    );
    setShowEditModal(true);
  };

  // Update Notice Handler
  const handleUpdateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || !editBody.trim()) {
      setError('Title and notice message are required.');
      return;
    }

    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateNoticePayload = {
        title: editTitle.trim(),
        body: editBody.trim(),
        audience: editAudience,
        priority: editPriority,
        status: editStatus,
      };

      if (editExpiresAt) {
        payload.expiresAt = new Date(editExpiresAt).toISOString();
      }

      await noticeApi.updateNotice(token, editNoticeId, payload, activeRoleKey || undefined);

      setSuccessMessage('Notice updated successfully.');
      setShowEditModal(false);
      await loadNotices();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update notice.';
      setError(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Notice Handler
  const handleDeleteNotice = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this notice?')) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      await noticeApi.deleteNotice(token, id, activeRoleKey || undefined);
      setSuccessMessage('Notice removed.');
      await loadNotices();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete notice.';
      setError(msg);
    }
  };

  // Badge helpers
  const getPriorityBadge = (priority: NoticePriority) => {
    switch (priority) {
      case 'urgent':
        return <Badge variant="forest">Urgent</Badge>;
      case 'important':
        return <Badge variant="lime">Important</Badge>;
      case 'standard':
      case 'normal':
        return <Badge variant="neutral">Standard</Badge>;
      case 'low':
        return <Badge variant="outline">Low</Badge>;
      default:
        return <Badge variant="neutral">{priority}</Badge>;
    }
  };

  const getStatusBadge = (status: NoticeStatus) => {
    switch (status) {
      case 'published':
        return <Badge variant="forest">Published</Badge>;
      case 'draft':
        return <Badge variant="outline">Draft</Badge>;
      case 'archived':
        return <Badge variant="neutral">Archived</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Hostel Notice Board"
        subtitle={
          isTenant
            ? 'Stay updated on community announcements, maintenance schedules, and hostel rules.'
            : 'Publish building announcements, emergency circulars, and scheduled service notices across assigned hostels.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Notices' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {noticeTotal} Notices
          </span>
        }
        actions={
          canManageNotices && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Publish Notice</span>
            </button>
          )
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

      {/* Filters Bar */}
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
            value={audienceFilter}
            onChange={(e) => {
              setAudienceFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
          >
            <option value="all">All Audiences</option>
            <option value="residents">Residents Only</option>
            <option value="students">Students</option>
            <option value="staff">Staff Only</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64748B]">
          Showing {notices.length} of {noticeTotal} notices
        </div>
      </div>

      {/* Notices Feed / Table */}
      {isLoading && notices.length === 0 ? (
        <div className="text-center py-12 text-[#64748B] text-sm">
          Loading notices from board...
        </div>
      ) : notices.length === 0 ? (
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12">
          <p className="text-sm font-semibold text-[#102A43]">No notices found.</p>
          <p className="text-xs text-[#64748B] mt-1">
            There are no announcements currently published matching your selected filter.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {notices.map((n) => (
            <Card
              key={n.id}
              variant="base"
              padding="md"
              rounded="card"
              className="flex flex-col justify-between hover:border-[#2563EB] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {getPriorityBadge(n.priority)}
                    {getStatusBadge(n.status)}
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    {formatDate(n.publishedAt)}
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-sm text-[#102A43] line-clamp-2">
                    {n.title}
                  </h3>
                  <span className="text-[11px] text-[#2563EB] font-medium block mt-0.5">
                    Audience: {n.audience} {n.property?.name ? `• ${n.property.name}` : ''}
                  </span>
                </div>

                <p className="text-xs text-[#172B4D] line-clamp-3">
                  {n.body}
                </p>
              </div>

              <div className="pt-4 border-t border-[#EFF6FF] mt-3 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedNoticeForView(n)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Read Full Notice →
                </button>

                {canManageNotices && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditModal(n)}
                      className="text-xs font-semibold px-2 py-1 rounded bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteNotice(n.id)}
                      className="text-xs font-semibold px-2 py-1 rounded bg-red-50 text-red-700 hover:bg-red-700 hover:text-white transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {noticeTotal > 10 && (
        <div className="bg-white p-3 rounded-xl border border-[#E2E8F0] flex items-center justify-between">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-xs text-[#64748B]">
            Page {page} of {Math.ceil(noticeTotal / 10)}
          </span>
          <button
            disabled={page * 10 >= noticeTotal}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}

      {/* MODAL 1: VIEW NOTICE DETAIL */}
      {selectedNoticeForView && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                {getPriorityBadge(selectedNoticeForView.priority)}
                {getStatusBadge(selectedNoticeForView.status)}
              </div>
              <button
                onClick={() => setSelectedNoticeForView(null)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-extrabold text-[#102A43]">
                {selectedNoticeForView.title}
              </h2>
              <div className="text-[11px] text-[#64748B] space-x-2">
                <span>Published: {formatDate(selectedNoticeForView.publishedAt)}</span>
                {selectedNoticeForView.expiresAt && (
                  <span>• Expires: {formatDate(selectedNoticeForView.expiresAt)}</span>
                )}
                <span>• Audience: {selectedNoticeForView.audience}</span>
              </div>
            </div>

            <div className="p-4 bg-[#FAFDFB] rounded-xl border border-[#EFF6FF] text-xs text-[#102A43] whitespace-pre-wrap leading-relaxed">
              {selectedNoticeForView.body}
            </div>

            <div className="pt-2 flex justify-end border-t border-[#E2E8F0]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedNoticeForView(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CREATE NOTICE */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Publish Bulletin Notice</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNotice} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Property <span className="text-red-500">*</span>
                </label>
                <select
                  value={createPropertyId}
                  onChange={(e) => setCreatePropertyId(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Scheduled Water Tank Cleaning this Saturday"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Audience</label>
                  <select
                    value={createAudience}
                    onChange={(e) => setCreateAudience(e.target.value as NoticeAudience)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="all">All</option>
                    <option value="residents">Residents</option>
                    <option value="students">Students</option>
                    <option value="staff">Staff</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Priority</label>
                  <select
                    value={createPriority}
                    onChange={(e) => setCreatePriority(e.target.value as NoticePriority)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="standard">Standard</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Status</label>
                  <select
                    value={createStatus}
                    onChange={(e) => setCreateStatus(e.target.value as NoticeStatus)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Expiration Date (Optional)</label>
                <input
                  type="date"
                  value={createExpiresAt}
                  onChange={(e) => setCreateExpiresAt(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Message Body <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Enter notice details, instructions, or rules for residents..."
                  value={createBody}
                  onChange={(e) => setCreateBody(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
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
                  {isSubmitting ? 'Publishing...' : 'Publish Notice'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: EDIT NOTICE */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Edit Bulletin Notice</h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateNotice} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Audience</label>
                  <select
                    value={editAudience}
                    onChange={(e) => setEditAudience(e.target.value as NoticeAudience)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="all">All</option>
                    <option value="residents">Residents</option>
                    <option value="students">Students</option>
                    <option value="staff">Staff</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Priority</label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as NoticePriority)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="standard">Standard</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as NoticeStatus)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Expiration Date</label>
                <input
                  type="date"
                  value={editExpiresAt}
                  onChange={(e) => setEditExpiresAt(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Message Body <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUpdating}
                >
                  {isUpdating ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NoticesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-[#64748B]">
          Loading notice board...
        </div>
      }
    >
      <NoticesContent />
    </Suspense>
  );
}
