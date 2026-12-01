'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../../context/WorkspaceContext';
import { usePermissions } from '../../../../../hooks/usePermissions';
import { operationsApi } from '../../../../../lib/operations-api';
import {
  SanitizedComplaint,
  SanitizedMaintenanceTask,
  ComplaintStatus,
  ComplaintPriority,
  MaintenanceStatus,
  UpdateComplaintPayload,
  AddComplaintEventPayload,
  CreateMaintenanceTaskPayload,
} from '../../../../../types/operations';
import { Card } from '../../../../../design-system/Card';
import { Badge } from '../../../../../design-system/Badge';
import { Button } from '../../../../../design-system/Button';
import { formatDate } from '../../../../../lib/format';

export default function ComplaintDetailPage() {
  const routeParams = useParams();
  const complaintId = Array.isArray(routeParams.complaintId)
    ? routeParams.complaintId[0]
    : (routeParams.complaintId as string);

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can, isOwner, isWarden, isSuperAdmin, isPlatformManager, isStudent } = usePermissions();

  const [complaint, setComplaint] = useState<SanitizedComplaint | null>(null);
  const [linkedTasks, setLinkedTasks] = useState<SanitizedMaintenanceTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modals
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [targetStatus, setTargetStatus] = useState<ComplaintStatus>('in_progress');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [isReopening, setIsReopening] = useState(false);

  const [showNoteModal, setShowNoteModal] = useState(false);
  const [eventNote, setEventNote] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  const canManage =
    !isStudent && (isOwner || isWarden || isSuperAdmin || isPlatformManager || can('operations.complaint.manage'));

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const [res, tasksRes] = await Promise.all([
        operationsApi.complaints.getComplaint(token, complaintId, activeRoleKey || undefined),
        operationsApi.maintenance
          .listTasks(token, { complaintId, limit: 20 }, activeRoleKey || undefined)
          .catch(() => ({ tasks: [] as SanitizedMaintenanceTask[] })),
      ]);
      setComplaint(res.complaint);
      setLinkedTasks(tasksRes.tasks || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load complaint ticket details.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, complaintId, activeRoleKey]);

  useEffect(() => {
    queueMicrotask(() => {
      loadData();
    });
  }, [loadData]);

  // Update Status
  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingStatus(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: UpdateComplaintPayload = {
        status: targetStatus,
        resolutionNotes: targetStatus === 'resolved' ? resolutionNotes.trim() : undefined,
      };

      await operationsApi.complaints.updateComplaint(token, complaintId, payload, activeRoleKey || undefined);
      setSuccessMessage(`Ticket status updated to '${targetStatus}'.`);
      setShowStatusModal(false);
      setResolutionNotes('');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Reopen Complaint
  const handleReopenComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenReason.trim() || reopenReason.trim().length < 3) {
      setError('Please provide a reopen reason of at least 3 characters.');
      return;
    }

    setIsReopening(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: UpdateComplaintPayload = {
        status: 'open',
        reopenReason: reopenReason.trim(),
      };

      await operationsApi.complaints.updateComplaint(token, complaintId, payload, activeRoleKey || undefined);
      setSuccessMessage('Complaint ticket has been reopened.');
      setShowReopenModal(false);
      setReopenReason('');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reopen complaint.');
    } finally {
      setIsReopening(false);
    }
  };

  // Add Timeline Event Note
  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventNote.trim()) return;

    setIsAddingNote(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: AddComplaintEventPayload = {
        note: eventNote.trim(),
      };

      await operationsApi.complaints.addEventNote(token, complaintId, payload, activeRoleKey || undefined);
      setSuccessMessage('Comment added to timeline.');
      setShowNoteModal(false);
      setEventNote('');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add note to timeline.');
    } finally {
      setIsAddingNote(false);
    }
  };

  // Create Linked Maintenance Task
  const handleCreateMaintenanceTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;

    setIsCreatingTask(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: CreateMaintenanceTaskPayload = {
        propertyId: complaint.propertyId,
        complaintId: complaint.id,
        roomId: complaint.roomId,
        bedId: complaint.bedId,
        title: taskTitle.trim() || `Maintenance for ${complaint.complaintNumber}: ${complaint.title}`,
        description: taskDesc.trim() || complaint.description,
        priority: taskPriority,
        assigneeName: taskAssignee.trim() || undefined,
        status: 'open',
      };

      await operationsApi.maintenance.createTask(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Maintenance task created and linked to this complaint.');
      setShowTaskModal(false);
      setTaskTitle('');
      setTaskDesc('');
      setTaskAssignee('');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create maintenance task.');
    } finally {
      setIsCreatingTask(false);
    }
  };

  const statusBadge = (status: ComplaintStatus) => {
    switch (status) {
      case 'open':
        return <Badge variant="outline" dot>Open Ticket</Badge>;
      case 'assigned':
        return <Badge variant="neutral" dot>Assigned</Badge>;
      case 'in_progress':
        return <Badge variant="lime" dot>In Progress</Badge>;
      case 'resolved':
        return <Badge variant="lime">Resolved</Badge>;
      case 'closed':
      default:
        return <Badge variant="neutral">Closed</Badge>;
    }
  };

  const priorityBadge = (priority: ComplaintPriority) => {
    switch (priority) {
      case 'urgent':
        return <Badge variant="outline">Urgent</Badge>;
      case 'high':
        return <Badge variant="outline">High Priority</Badge>;
      case 'medium':
        return <Badge variant="neutral">Medium</Badge>;
      case 'low':
      default:
        return <Badge variant="neutral">Low</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-sm text-[#172B4D]">
        Loading complaint ticket details...
      </div>
    );
  }

  if (error || !complaint) {
    return (
      <div className="space-y-4">
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
          {error || 'Complaint record not found.'}
        </div>
        <Link href="/workspace/operations?tab=complaints" className="text-sm font-semibold text-[#2563EB] hover:underline">
          &larr; Back to Complaints Queue
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/workspace/operations?tab=complaints"
            className="inline-flex items-center text-xs font-semibold text-[#172B4D] hover:text-[#2563EB] mb-2"
          >
            &larr; Back to Complaints Queue
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#2563EB] tracking-tight">
              {complaint.title}
            </h1>
            <span className="font-mono text-xs text-[#64748B] font-semibold">
              #{complaint.complaintNumber}
            </span>
            {statusBadge(complaint.status)}
            {priorityBadge(complaint.priority)}
            <Badge variant="neutral" size="sm">
              {complaint.category.replace('_', ' ')}
            </Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Property: <span className="font-medium text-[#102A43]">{complaint.property?.name || 'Property'}</span>
            {complaint.tenant && (
              <> &bull; Resident: <span className="font-medium text-[#102A43]">{complaint.tenant.fullName}</span></>
            )}
            {complaint.tenant?.phone && (
              <> &bull; Contact: <span className="font-medium text-[#102A43]">{complaint.tenant.phone}</span></>
            )}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowNoteModal(true)}>
            + Add Note
          </Button>

          {canManage && complaint.status !== 'closed' && (
            <Button
              size="sm"
              onClick={() => {
                setTargetStatus(complaint.status === 'open' ? 'in_progress' : 'resolved');
                setShowStatusModal(true);
              }}
            >
              Update Status
            </Button>
          )}

          {canManage && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setTaskTitle(`Resolve ${complaint.complaintNumber}: ${complaint.title}`);
                setTaskDesc(complaint.description);
                setTaskPriority(complaint.priority);
                setShowTaskModal(true);
              }}
            >
              Convert to Maintenance Task
            </Button>
          )}

          {(complaint.status === 'resolved' || complaint.status === 'closed') && (
            <Button
              size="sm"
              variant="secondary"
              className="!bg-amber-50 !text-amber-800 !border-amber-200 hover:!bg-amber-100"
              onClick={() => setShowReopenModal(true)}
            >
              Reopen Ticket
            </Button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-900 font-bold">&times;</button>
        </div>
      )}

      {/* Main Grid: Details + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Description, Location, Attachments */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-5 bg-white border border-[#E2E8F0] space-y-4">
            <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
              Issue Description
            </h2>
            <p className="text-xs text-[#102A43] leading-relaxed whitespace-pre-line">
              {complaint.description}
            </p>

            {/* Resolution Notes */}
            {complaint.resolutionNotes && (
              <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-1">
                <span className="text-xs font-bold text-emerald-900 block">
                  Resolution Notes:
                </span>
                <p className="text-xs text-emerald-800">
                  {complaint.resolutionNotes}
                </p>
                {complaint.resolvedAt && (
                  <span className="text-[11px] text-emerald-700 block mt-1">
                    Resolved on {formatDate(complaint.resolvedAt)}
                  </span>
                )}
              </div>
            )}

            {/* Reopen Reason */}
            {complaint.reopenReason && (
              <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl space-y-1">
                <span className="text-xs font-bold text-amber-900 block">
                  Reopen Reason:
                </span>
                <p className="text-xs text-amber-800">
                  {complaint.reopenReason}
                </p>
                {complaint.reopenedAt && (
                  <span className="text-[11px] text-amber-700 block mt-1">
                    Reopened on {formatDate(complaint.reopenedAt)}
                  </span>
                )}
              </div>
            )}
          </Card>

          {/* Attachments */}
          <Card className="p-5 bg-white border border-[#E2E8F0] space-y-3">
            <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
              Photo / Document Evidence ({complaint.attachments.length})
            </h2>

            {complaint.attachments.length === 0 ? (
              <p className="text-xs text-[#64748B] py-2">
                No attachments uploaded with this complaint.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {complaint.attachments.map((att, idx) => (
                  <a
                    key={idx}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-xl border border-[#CCD8D0] bg-[#F8FAFC] hover:bg-[#EFF6FF] flex flex-col justify-between transition-colors"
                  >
                    <span className="text-xs font-bold text-[#2563EB] truncate block">
                      {att.fileName || `Attachment #${idx + 1}`}
                    </span>
                    <span className="text-[11px] font-semibold text-[#2563EB] underline mt-2 block">
                      Open Document &rarr;
                    </span>
                  </a>
                ))}
              </div>
            )}
          </Card>

          {/* Linked Maintenance Work Orders */}
          <Card className="p-5 bg-white border border-[#E2E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
                Maintenance Work Orders ({linkedTasks.length})
              </h2>
              <Link
                href="/workspace/operations?tab=maintenance"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                View All Tasks &rarr;
              </Link>
            </div>

            {linkedTasks.length === 0 ? (
              <p className="text-xs text-[#64748B] py-2">
                No maintenance work orders have been dispatched for this complaint yet.
              </p>
            ) : (
              <div className="space-y-3">
                {linkedTasks.map((task) => {
                  const taskStatusVariant =
                    task.status === 'completed'
                      ? 'forest'
                      : task.status === 'in_progress'
                      ? 'outline'
                      : task.status === 'open'
                      ? 'lime'
                      : 'neutral';
                  const taskStatusLabel: Record<MaintenanceStatus, string> = {
                    open: 'Open',
                    assigned: 'Assigned',
                    in_progress: 'In Progress',
                    completed: 'Completed',
                    cancelled: 'Cancelled',
                  };

                  return (
                    <div
                      key={task.id}
                      className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#FAFDFB] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-xs text-[#102A43]">{task.title}</span>
                          <Badge variant={taskStatusVariant}>{taskStatusLabel[task.status] || task.status}</Badge>
                        </div>
                        <p className="text-[11px] text-[#64748B] leading-relaxed">{task.description}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                          <span>
                            Assigned Staff:{' '}
                            <strong className="text-[#102A43]">
                              {task.assigneeName || task.assigneeId?.fullName || 'Pending Assignment'}
                            </strong>
                          </span>
                          <span>&bull; Logged {formatDate(task.createdAt)}</span>
                          {task.completedAt && (
                            <span className="text-emerald-700 font-medium">
                              &bull; Completed {formatDate(task.completedAt)}
                            </span>
                          )}
                        </div>
                        {task.cancellationReason && (
                          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg mt-1">
                            Cancellation reason: {task.cancellationReason}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right 1 Col: Ticket Meta & Timeline Events */}
        <div className="space-y-6">
          <Card className="p-5 bg-white border border-[#E2E8F0] space-y-3">
            <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
              Ticket Details
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Logged On:</span>
                <span className="font-semibold text-[#102A43]">{formatDate(complaint.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Category:</span>
                <span className="font-semibold text-[#102A43] capitalize">{complaint.category.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Priority:</span>
                <span className="font-semibold text-[#102A43] capitalize">{complaint.priority}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Assigned Staff:</span>
                <span className="font-semibold text-[#102A43]">
                  {complaint.assignedTo?.email || 'Unassigned'}
                </span>
              </div>
            </div>
          </Card>

          {/* Timeline Events */}
          <Card className="p-5 bg-white border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
                Activity Timeline ({complaint.events?.length || 0})
              </h2>
              <button
                onClick={() => setShowNoteModal(true)}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                + Note
              </button>
            </div>

            {(!complaint.events || complaint.events.length === 0) ? (
              <p className="text-xs text-[#64748B] py-2">No activity logged yet.</p>
            ) : (
              <div className="space-y-3 relative pl-4 before:absolute before:left-1 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E2E8F0]">
                {complaint.events.map((ev) => (
                  <div key={ev.id} className="relative text-xs space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#2563EB] capitalize">
                        {ev.eventType.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        {formatDate(ev.occurredAt)}
                      </span>
                    </div>
                    {ev.note && (
                      <p className="text-xs text-[#172B4D] bg-[#F8FAFC] p-2 rounded-lg border border-[#EFF6FF]">
                        {ev.note}
                      </p>
                    )}
                    {ev.fromStatus && ev.toStatus && (
                      <span className="text-[11px] text-[#64748B] block">
                        Status changed: <span className="font-semibold">{ev.fromStatus}</span> &rarr; <span className="font-semibold">{ev.toStatus}</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* MODAL 1: Update Status */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Update Complaint Status
            </h3>

            <form onSubmit={handleUpdateStatus} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Status Transition *
                </label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value as ComplaintStatus)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              {targetStatus === 'resolved' && (
                <div>
                  <label className="text-xs font-semibold text-[#102A43] block mb-1">
                    Resolution Notes
                  </label>
                  <textarea
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    rows={3}
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                    placeholder="Details of fix or repairs performed..."
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowStatusModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isUpdatingStatus}
                >
                  {isUpdatingStatus ? 'Updating...' : 'Update Status'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Reopen Complaint */}
      {showReopenModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-amber-800">
              Reopen Complaint Ticket
            </h3>
            <p className="text-xs text-[#64748B]">
              Provide a clear reason why the previous resolution was unsatisfactory or recurred.
            </p>

            <form onSubmit={handleReopenComplaint} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Reopen Reason * (Min 3 characters)
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  rows={3}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-amber-600"
                  placeholder="e.g. The water leak in the washroom started dripping again."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowReopenModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isReopening || reopenReason.trim().length < 3}
                >
                  {isReopening ? 'Reopening...' : 'Confirm Reopen'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Add Timeline Note */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Add Timeline Note / Comment
            </h3>

            <form onSubmit={handleAddNote} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Note *
                </label>
                <textarea
                  required
                  rows={3}
                  value={eventNote}
                  onChange={(e) => setEventNote(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="Add communication or status update..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowNoteModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isAddingNote || !eventNote.trim()}
                >
                  {isAddingNote ? 'Adding...' : 'Post Note'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Create Maintenance Task */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Convert to Maintenance Work Order
            </h3>
            <p className="text-xs text-[#64748B]">
              Generates a task work order linked to complaint #{complaint.complaintNumber}.
            </p>

            <form onSubmit={handleCreateMaintenanceTask} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Priority
                </label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Assignee / Technician Name
                </label>
                <input
                  type="text"
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. Ramesh Plumber"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Task Scope / Work Description
                </label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTaskModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreatingTask}
                >
                  {isCreatingTask ? 'Creating...' : 'Create Task'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
