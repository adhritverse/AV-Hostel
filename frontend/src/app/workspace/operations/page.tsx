'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { operationsApi } from '../../../lib/operations-api';
import { propertyApi } from '../../../lib/property-api';
import { tenantApi } from '../../../lib/tenant-api';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  ComplaintFormErrors,
  validateComplaintFormInput,
  parseComplaintApiError,
} from '../../../lib/complaint-validation';
import {
  SanitizedComplaint,
  SanitizedMaintenanceTask,
  OperationsDashboardData,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  MaintenancePriority,
  MaintenanceStatus,
  CreateMaintenanceTaskPayload,
  UpdateMaintenanceTaskPayload,
} from '../../../types/operations';
import { Property } from '../../../types/property';
import { SanitizedTenant } from '../../../types/tenant';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';
import { formatMinorUnitsToInr, inrToMinorUnits, formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

type OperationsTab = 'dashboard' | 'complaints' | 'maintenance';

interface StudentStayContextOption {
  propertyId: string;
  propertyName: string;
  status: string;
}

function OperationsContent() {
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab') as OperationsTab;

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const isTenant = activeRoleKey === ROLE_KEYS.STUDENT_TENANT;
  const initialTab: OperationsTab = requestedTab || (isTenant ? 'complaints' : 'dashboard');
  const [activeTab, setActiveTab] = useState<OperationsTab>(initialTab);
  const currentTab: OperationsTab = isTenant && activeTab === 'dashboard' ? 'complaints' : activeTab;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [complaintsError, setComplaintsError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [dashboardData, setDashboardData] = useState<OperationsDashboardData | null>(null);
  const [complaints, setComplaints] = useState<SanitizedComplaint[]>([]);
  const [complaintTotal, setComplaintTotal] = useState(0);
  const [maintenanceTasks, setMaintenanceTasks] = useState<SanitizedMaintenanceTask[]>([]);
  const [maintenanceTotal, setMaintenanceTotal] = useState(0);
  const [properties, setProperties] = useState<Property[]>([]);
  const [studentStays, setStudentStays] = useState<StudentStayContextOption[]>([]);
  const [staffTenants, setStaffTenants] = useState<SanitizedTenant[]>([]);

  // Filter States
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<string>('all');
  const [complaintPriorityFilter, setComplaintPriorityFilter] = useState<string>('all');
  const [complaintCategoryFilter, setComplaintCategoryFilter] = useState<string>('all');
  const [complaintPage, setComplaintPage] = useState(1);

  const [maintenanceStatusFilter, setMaintenanceStatusFilter] = useState<string>('all');
  const [maintenancePriorityFilter, setMaintenancePriorityFilter] = useState<string>('all');
  const [maintenancePage, setMaintenancePage] = useState(1);

  // Modal: Log Complaint
  const [showLogComplaintModal, setShowLogComplaintModal] = useState(false);
  const [newComplaintPropertyId, setNewComplaintPropertyId] = useState('');
  const [newComplaintTenantId, setNewComplaintTenantId] = useState('');
  const [newComplaintCategory, setNewComplaintCategory] = useState<ComplaintCategory>('plumbing');
  const [newComplaintPriority, setNewComplaintPriority] = useState<ComplaintPriority>('medium');
  const [newComplaintTitle, setNewComplaintTitle] = useState('');
  const [newComplaintDescription, setNewComplaintDescription] = useState('');
  const [complaintFormErrors, setComplaintFormErrors] = useState<ComplaintFormErrors>({});
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);
  const submittingComplaintRef = useRef(false);

  // Modal: New Maintenance Task
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [newTaskPropertyId, setNewTaskPropertyId] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<MaintenancePriority>('medium');
  const [newTaskCostRupees, setNewTaskCostRupees] = useState('');
  const [newTaskAssigneeName, setNewTaskAssigneeName] = useState('');
  const [newTaskScheduledDate, setNewTaskScheduledDate] = useState('');
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  // Modal: Update Maintenance Task Status
  const [showUpdateTaskModal, setShowUpdateTaskModal] = useState(false);
  const [selectedTaskForUpdate, setSelectedTaskForUpdate] = useState<SanitizedMaintenanceTask | null>(null);
  const [updateTaskStatus, setUpdateTaskStatus] = useState<MaintenanceStatus>('in_progress');
  const [updateTaskCostRupees, setUpdateTaskCostRupees] = useState('');
  const [updateTaskCancellationReason, setUpdateTaskCancellationReason] = useState('');
  const [isUpdatingTask, setIsUpdatingTask] = useState(false);

  // Permission Checks
  const canManageMaintenance = can('operations.maintenance.manage') || !isTenant;

  // Load property / stay context for filtering & modal selection
  const fetchProperties = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;

      if (isTenant) {
        const res = await tenantApi.listTenants(token, { limit: 20 }, activeRoleKey || undefined);
        const stayMap = new Map<string, StudentStayContextOption>();
        for (const t of res.tenants) {
          if (t.status !== 'active' && t.status !== 'pending') continue;
          if (t.propertyId && !stayMap.has(t.propertyId)) {
            stayMap.set(t.propertyId, {
              propertyId: t.propertyId,
              propertyName: t.property?.name || 'Hostel Property',
              status: t.status,
            });
          }
        }
        const resolvedStays = Array.from(stayMap.values());
        setStudentStays(resolvedStays);
        if (resolvedStays.length === 1) {
          setNewComplaintPropertyId(resolvedStays[0].propertyId);
        } else if (resolvedStays.length > 1 && !newComplaintPropertyId) {
          setNewComplaintPropertyId(resolvedStays[0].propertyId);
        }
        return;
      }

      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props);
      if (props.length > 0 && !newComplaintPropertyId) {
        setNewComplaintPropertyId(props[0].id);
        setNewTaskPropertyId(props[0].id);
      }
    } catch {
      // Non-fatal if property/stay list fails; backend resolves single-stay student context on submit
    }
  }, [getToken, activeRoleKey, isTenant, newComplaintPropertyId]);

  // Load residents when staff opens complaint modal for a property
  useEffect(() => {
    if (isTenant || !showLogComplaintModal || !newComplaintPropertyId) return;
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await tenantApi.listTenants(
          token,
          { propertyId: newComplaintPropertyId, limit: 50 },
          activeRoleKey || undefined
        );
        if (!active) return;
        setStaffTenants(res.tenants);
        if (res.tenants.length > 0) {
          setNewComplaintTenantId((prev) =>
            res.tenants.some((t) => t.id === prev) ? prev : res.tenants[0].id
          );
        } else {
          setNewComplaintTenantId('');
        }
      } catch {
        if (active) setStaffTenants([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [isTenant, showLogComplaintModal, newComplaintPropertyId, getToken, activeRoleKey]);

  // Load Operations Dashboard
  const loadDashboard = useCallback(async () => {
    if (isTenant) return;
    try {
      const token = await getToken();
      if (!token) return;
      const data = await operationsApi.getDashboard(
        token,
        selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
        activeRoleKey || undefined
      );
      setDashboardData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load operations dashboard';
      setError(msg);
    }
  }, [getToken, activeRoleKey, isTenant, selectedPropertyId]);

  // Load Complaints List
  const loadComplaints = useCallback(async () => {
    setComplaintsError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await operationsApi.listComplaints(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          status: complaintStatusFilter !== 'all' ? (complaintStatusFilter as ComplaintStatus) : undefined,
          priority: complaintPriorityFilter !== 'all' ? (complaintPriorityFilter as ComplaintPriority) : undefined,
          category: complaintCategoryFilter !== 'all' ? (complaintCategoryFilter as ComplaintCategory) : undefined,
          page: complaintPage,
          limit: 10,
        },
        activeRoleKey || undefined
      );
      setComplaints(res.complaints);
      setComplaintTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load complaints';
      setComplaintsError(msg);
    }
  }, [
    getToken,
    activeRoleKey,
    selectedPropertyId,
    complaintStatusFilter,
    complaintPriorityFilter,
    complaintCategoryFilter,
    complaintPage,
  ]);

  // Load Maintenance Tasks
  const loadMaintenanceTasks = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await operationsApi.listMaintenanceTasks(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          status: maintenanceStatusFilter !== 'all' ? (maintenanceStatusFilter as MaintenanceStatus) : undefined,
          priority: maintenancePriorityFilter !== 'all' ? (maintenancePriorityFilter as MaintenancePriority) : undefined,
          page: maintenancePage,
          limit: 10,
        },
        activeRoleKey || undefined
      );
      setMaintenanceTasks(res.tasks);
      setMaintenanceTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load maintenance tasks';
      setError(msg);
    }
  }, [
    getToken,
    activeRoleKey,
    selectedPropertyId,
    maintenanceStatusFilter,
    maintenancePriorityFilter,
    maintenancePage,
  ]);

  // Master Refresh
  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await Promise.all([
        fetchProperties(),
        loadComplaints(),
        loadMaintenanceTasks(),
        loadDashboard(),
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [fetchProperties, loadComplaints, loadMaintenanceTasks, loadDashboard]);

  useEffect(() => {
    queueMicrotask(() => {
      refreshAll();
    });
  }, [refreshAll]);

  // Handlers
  const openLogComplaintModal = () => {
    setComplaintFormErrors({});
    setShowLogComplaintModal(true);
  };

  const closeLogComplaintModal = () => {
    if (isSubmittingComplaint) return;
    setShowLogComplaintModal(false);
    setComplaintFormErrors({});
  };

  const handleLogComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingComplaint || submittingComplaintRef.current) {
      return;
    }

    const validation = validateComplaintFormInput({
      propertyId: newComplaintPropertyId,
      tenantId: !isTenant ? newComplaintTenantId : undefined,
      title: newComplaintTitle,
      category: newComplaintCategory,
      priority: newComplaintPriority,
      description: newComplaintDescription,
      requirePropertySelection: !isTenant || studentStays.length > 1,
      requireTenantSelection: !isTenant,
    });

    if (!validation.valid || !validation.payload) {
      setComplaintFormErrors(validation.fieldErrors);
      return;
    }

    submittingComplaintRef.current = true;
    setIsSubmittingComplaint(true);
    setComplaintFormErrors({});
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setComplaintFormErrors({ general: 'Authentication session expired. Please sign in again.' });
        return;
      }

      const result = await operationsApi.createComplaint(
        token,
        validation.payload,
        activeRoleKey || undefined
      );

      const ticketLabel = result.complaint?.complaintNumber
        ? ` (Ticket ${result.complaint.complaintNumber})`
        : '';
      setSuccessMessage(`Complaint submitted successfully${ticketLabel}.`);
      setShowLogComplaintModal(false);
      setNewComplaintTitle('');
      setNewComplaintDescription('');
      setNewComplaintCategory('plumbing');
      setNewComplaintPriority('medium');
      setComplaintFormErrors({});
      await Promise.all([loadComplaints(), loadDashboard()]);
    } catch (err: unknown) {
      const parsed = parseComplaintApiError(err);
      setComplaintFormErrors({
        ...parsed.fieldErrors,
        general: parsed.summaryMessage,
      });
    } finally {
      submittingComplaintRef.current = false;
      setIsSubmittingComplaint(false);
    }
  };

  const handleCreateMaintenanceTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !newTaskDescription.trim() || !newTaskPropertyId) {
      setError('Title, description, and property are required for a maintenance task.');
      return;
    }

    setIsCreatingTask(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: CreateMaintenanceTaskPayload = {
        propertyId: newTaskPropertyId,
        title: newTaskTitle.trim(),
        description: newTaskDescription.trim(),
        priority: newTaskPriority,
      };

      if (newTaskCostRupees) {
        payload.costMinor = inrToMinorUnits(parseFloat(newTaskCostRupees) || 0);
      }
      if (newTaskAssigneeName.trim()) {
        payload.assigneeName = newTaskAssigneeName.trim();
      }
      if (newTaskScheduledDate) {
        payload.scheduledDate = new Date(newTaskScheduledDate).toISOString();
      }

      await operationsApi.createMaintenanceTask(token, payload, activeRoleKey || undefined);

      setSuccessMessage('Maintenance task created successfully.');
      setShowNewTaskModal(false);
      setNewTaskTitle('');
      setNewTaskDescription('');
      setNewTaskCostRupees('');
      setNewTaskAssigneeName('');
      setNewTaskScheduledDate('');
      await loadMaintenanceTasks();
      await loadDashboard();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create maintenance task';
      setError(msg);
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleUpdateMaintenanceTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskForUpdate) return;
    if (updateTaskStatus === 'cancelled' && !updateTaskCancellationReason.trim()) {
      setError('A cancellation reason is required to cancel a maintenance task.');
      return;
    }

    setIsUpdatingTask(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateMaintenanceTaskPayload = {
        status: updateTaskStatus,
      };

      if (updateTaskCostRupees) {
        payload.costMinor = inrToMinorUnits(parseFloat(updateTaskCostRupees) || 0);
      }
      if (updateTaskStatus === 'cancelled') {
        payload.cancellationReason = updateTaskCancellationReason.trim();
      }

      await operationsApi.updateMaintenanceTask(
        token,
        selectedTaskForUpdate.id,
        payload,
        activeRoleKey || undefined
      );

      setSuccessMessage(`Maintenance task marked as ${updateTaskStatus}.`);
      setShowUpdateTaskModal(false);
      setSelectedTaskForUpdate(null);
      setUpdateTaskCancellationReason('');
      setUpdateTaskCostRupees('');
      await loadMaintenanceTasks();
      await loadDashboard();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update maintenance task';
      setError(msg);
    } finally {
      setIsUpdatingTask(false);
    }
  };

  // Helper Badge Colors
  const getComplaintStatusBadge = (status: ComplaintStatus) => {
    switch (status) {
      case 'open':
        return <Badge variant="lime">Open</Badge>;
      case 'assigned':
        return <Badge variant="neutral">Assigned</Badge>;
      case 'in_progress':
        return <Badge variant="outline">In Progress</Badge>;
      case 'resolved':
        return <Badge variant="forest">Resolved</Badge>;
      case 'closed':
        return <Badge variant="neutral">Closed</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const getPriorityBadge = (priority: ComplaintPriority | MaintenancePriority) => {
    switch (priority) {
      case 'urgent':
        return <Badge variant="forest">Urgent</Badge>;
      case 'high':
        return <Badge variant="lime">High</Badge>;
      case 'medium':
        return <Badge variant="neutral">Medium</Badge>;
      case 'low':
        return <Badge variant="outline">Low</Badge>;
      default:
        return <Badge variant="neutral">{priority}</Badge>;
    }
  };

  const getMaintenanceStatusBadge = (status: MaintenanceStatus) => {
    switch (status) {
      case 'open':
        return <Badge variant="lime">Open</Badge>;
      case 'assigned':
        return <Badge variant="neutral">Assigned</Badge>;
      case 'in_progress':
        return <Badge variant="outline">In Progress</Badge>;
      case 'completed':
        return <Badge variant="forest">Completed</Badge>;
      case 'cancelled':
        return <Badge variant="neutral">Cancelled</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title={isTenant ? 'Complaints & Maintenance Requests' : 'Operations & Maintenance Hub'}
        subtitle={
          isTenant
            ? 'Raise complaints, report broken fixtures, and track issue resolution status.'
            : 'Triage resident complaints, assign technicians, dispatch repairs, and track maintenance work orders.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Operations' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openLogComplaintModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Log Complaint</span>
            </button>
            {!isTenant && canManageMaintenance && (
              <button
                type="button"
                onClick={() => setShowNewTaskModal(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >
                + Maintenance Task
              </button>
            )}
          </div>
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

      {/* Property Selector for Multi-Property Managers */}
      {!isTenant && properties.length > 1 && (
        <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-[#E2E8F0]">
          <span className="text-xs font-semibold text-[#172B4D]">Filter Property Scope:</span>
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB] focus:outline-hidden focus:ring-1 focus:ring-[#2563EB]"
          >
            <option value="all">All Assigned Properties ({properties.length})</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.city || 'Unspecified'}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center border-b border-[#E2E8F0] gap-2 overflow-x-auto scrollbar-none">
        {!isTenant && (
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-lg transition-colors border-b-2 ${
              currentTab === 'dashboard'
                ? 'border-[#2563EB] text-[#2563EB] bg-white'
                : 'border-transparent text-[#64748B] hover:text-[#102A43]'
            }`}
          >
            📊 Operations Dashboard
          </button>
        )}
        <button
          onClick={() => setActiveTab('complaints')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-lg transition-colors border-b-2 ${
            currentTab === 'complaints'
              ? 'border-[#2563EB] text-[#2563EB] bg-white'
              : 'border-transparent text-[#64748B] hover:text-[#102A43]'
          }`}
        >
          🚨 Complaints ({complaintTotal})
        </button>
        <button
          onClick={() => setActiveTab('maintenance')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-lg transition-colors border-b-2 ${
            currentTab === 'maintenance'
              ? 'border-[#2563EB] text-[#2563EB] bg-white'
              : 'border-transparent text-[#64748B] hover:text-[#102A43]'
          }`}
        >
          Maintenance Tasks ({maintenanceTotal})
        </button>
        <Link
          href="/workspace/operations/services"
          className="px-4 py-2.5 text-xs font-bold text-[#64748B] hover:text-[#2563EB] transition-colors flex items-center gap-1.5"
        >
          <span>Housekeeping, Food & Laundry &rarr;</span>
        </Link>
      </div>

      {/* TAB 1: OPERATIONS DASHBOARD */}
      {currentTab === 'dashboard' && !isTenant && (
        <div className="space-y-6">
          {isLoading && !dashboardData ? (
            <div className="text-center py-12 text-[#64748B] text-sm">
              Loading operations dashboard KPIs...
            </div>
          ) : dashboardData ? (
            <>
              {/* Primary Aggregate Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Total Beds
                  </span>
                  <span className="text-xl font-extrabold text-[#102A43] block mt-1">
                    {dashboardData.metrics.totalBeds}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Occupied
                  </span>
                  <span className="text-xl font-extrabold text-[#2563EB] block mt-1">
                    {dashboardData.metrics.occupiedBeds}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Vacant
                  </span>
                  <span className="text-xl font-extrabold text-amber-700 block mt-1">
                    {dashboardData.metrics.vacantBeds}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Occupancy %
                  </span>
                  <span className="text-xl font-extrabold text-[#102A43] block mt-1">
                    {dashboardData.metrics.occupancyRatePercentage}%
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Tenants
                  </span>
                  <span className="text-xl font-extrabold text-[#102A43] block mt-1">
                    {dashboardData.metrics.activeTenants}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-red-700 tracking-wider">
                    Open Tickets
                  </span>
                  <span className="text-xl font-extrabold text-red-700 block mt-1">
                    {dashboardData.metrics.openComplaints}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Maintenance
                  </span>
                  <span className="text-xl font-extrabold text-blue-700 block mt-1">
                    {dashboardData.metrics.pendingMaintenanceTasks}
                  </span>
                </Card>

                <Card variant="base" padding="sm" rounded="cardSm" className="text-center">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B] tracking-wider">
                    Arrivals / Deps
                  </span>
                  <span className="text-sm font-extrabold text-[#102A43] block mt-2">
                    {dashboardData.metrics.todayArrivals} / {dashboardData.metrics.todayDepartures}
                  </span>
                </Card>
              </div>

              {/* Feed: Recent Complaints & Urgent Work Orders */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Complaints */}
                <Card variant="soft" padding="md" rounded="card">
                  <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                    <h3 className="font-bold text-sm text-[#102A43]">Recent Complaints</h3>
                    <button
                      onClick={() => setActiveTab('complaints')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View All →
                    </button>
                  </div>
                  {dashboardData.recentComplaints.length === 0 ? (
                    <div className="text-xs text-[#64748B] py-8 text-center">
                      No open complaints at this time.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EFF6FF] mt-2">
                      {dashboardData.recentComplaints.map((c) => (
                        <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] text-[#64748B]">{c.complaintNumber}</span>
                              <Link
                                href={`/workspace/operations/complaints/${c.id}`}
                                className="font-bold text-xs text-[#102A43] hover:text-[#2563EB] truncate"
                              >
                                {c.title}
                              </Link>
                            </div>
                            <span className="text-[11px] text-[#64748B] block mt-0.5 truncate">
                              {c.propertyName || 'Property'} • {c.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {getPriorityBadge(c.priority)}
                            {getComplaintStatusBadge(c.status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Recent Maintenance Tasks */}
                <Card variant="soft" padding="md" rounded="card">
                  <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                    <h3 className="font-bold text-sm text-[#102A43]">Active Maintenance Work Orders</h3>
                    <button
                      onClick={() => setActiveTab('maintenance')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View All →
                    </button>
                  </div>
                  {dashboardData.recentMaintenanceTasks.length === 0 ? (
                    <div className="text-xs text-[#64748B] py-8 text-center">
                      No active maintenance work orders.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EFF6FF] mt-2">
                      {dashboardData.recentMaintenanceTasks.map((t) => (
                        <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-bold text-xs text-[#102A43] block truncate">
                              {t.title}
                            </span>
                            <span className="text-[11px] text-[#64748B] block mt-0.5">
                              {t.propertyName || 'Property'} • Cost: {t.costMinor ? formatMinorUnitsToInr(t.costMinor) : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {getPriorityBadge(t.priority)}
                            {getMaintenanceStatusBadge(t.status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: COMPLAINTS LIST */}
      {currentTab === 'complaints' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Status Filter */}
              <select
                value={complaintStatusFilter}
                onChange={(e) => {
                  setComplaintStatusFilter(e.target.value);
                  setComplaintPage(1);
                }}
                className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>

              {/* Priority Filter */}
              <select
                value={complaintPriorityFilter}
                onChange={(e) => {
                  setComplaintPriorityFilter(e.target.value);
                  setComplaintPage(1);
                }}
                className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              {/* Category Filter */}
              <select
                value={complaintCategoryFilter}
                onChange={(e) => {
                  setComplaintCategoryFilter(e.target.value);
                  setComplaintPage(1);
                }}
                className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
              >
                <option value="all">All Categories</option>
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs font-semibold text-[#64748B]">
              Showing {complaints.length} of {complaintTotal} complaints
            </div>
          </div>

          {/* Complaints Table */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
            {complaintsError ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-medium text-red-700">{complaintsError}</p>
                <button
                  type="button"
                  onClick={() => void loadComplaints()}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors"
                >
                  Retry Loading Complaints
                </button>
              </div>
            ) : isLoading && complaints.length === 0 ? (
              <div className="text-center py-12 text-[#64748B] text-sm">
                Loading complaints records...
              </div>
            ) : complaints.length === 0 ? (
              <div className="text-center py-12 text-[#64748B] text-sm">
                No complaints found matching the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#172B4D] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Ticket / Date</th>
                      <th className="px-4 py-3">Complaint Details</th>
                      {!isTenant && <th className="px-4 py-3">Resident</th>}
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FF]">
                    {complaints.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#2563EB] block">
                            {c.complaintNumber}
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            {formatDate(c.createdAt)}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <Link
                            href={`/workspace/operations/complaints/${c.id}`}
                            className="font-bold text-sm text-[#102A43] hover:text-[#2563EB] hover:underline block truncate"
                          >
                            {c.title}
                          </Link>
                          <span className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                            {c.description}
                          </span>
                          {c.tenant?.roomNumber && (
                            <span className="inline-block mt-1 text-[10px] bg-[#EFF6FF] text-[#2563EB] px-1.5 py-0.5 rounded font-mono">
                              Room: {c.tenant.roomNumber} {c.tenant.bedCode ? `• Bed: ${c.tenant.bedCode}` : ''}
                            </span>
                          )}
                        </td>
                        {!isTenant && (
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-medium text-[#102A43] block">
                              {c.tenant?.fullName || 'Resident'}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {c.tenant?.phone || 'No phone'}
                            </span>
                          </td>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-[#172B4D] capitalize">
                          {c.category.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {getPriorityBadge(c.priority)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {getComplaintStatusBadge(c.status)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <Link
                            href={`/workspace/operations/complaints/${c.id}`}
                            className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                          >
                            View Audit →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {complaintTotal > 10 && (
              <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between">
                <button
                  disabled={complaintPage <= 1}
                  onClick={() => setComplaintPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
                >
                  ← Previous
                </button>
                <span className="text-xs text-[#64748B]">
                  Page {complaintPage} of {Math.ceil(complaintTotal / 10)}
                </span>
                <button
                  disabled={complaintPage * 10 >= complaintTotal}
                  onClick={() => setComplaintPage((p) => p + 1)}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MAINTENANCE TASKS */}
      {currentTab === 'maintenance' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={maintenanceStatusFilter}
                onChange={(e) => {
                  setMaintenanceStatusFilter(e.target.value);
                  setMaintenancePage(1);
                }}
                className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
              >
                <option value="all">All Task Statuses</option>
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={maintenancePriorityFilter}
                onChange={(e) => {
                  setMaintenancePriorityFilter(e.target.value);
                  setMaintenancePage(1);
                }}
                className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="text-xs font-semibold text-[#64748B]">
              Showing {maintenanceTasks.length} of {maintenanceTotal} work orders
            </div>
          </div>

          {/* Maintenance Table */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
            {isLoading && maintenanceTasks.length === 0 ? (
              <div className="text-center py-12 text-[#64748B] text-sm">
                Loading maintenance work orders...
              </div>
            ) : maintenanceTasks.length === 0 ? (
              <div className="text-center py-12 text-[#64748B] text-sm">
                No maintenance tasks found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#172B4D] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Task / Date</th>
                      <th className="px-4 py-3">Assigned Staff</th>
                      <th className="px-4 py-3">Cost</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      {!isTenant && canManageMaintenance && (
                        <th className="px-4 py-3 text-right">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FF]">
                    {maintenanceTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3 max-w-xs">
                          <span className="font-bold text-sm text-[#102A43] block">
                            {t.title}
                          </span>
                          <span className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                            {t.description}
                          </span>
                          <span className="text-[10px] text-[#64748B] block mt-1">
                            Logged: {formatDate(t.createdAt)} {t.scheduledDate ? `• Scheduled: ${formatDate(t.scheduledDate)}` : ''}
                          </span>
                          {t.complaintId && (
                            <Link
                              href={`/workspace/operations/complaints/${t.complaintId}`}
                              className="inline-block mt-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                            >
                              View Linked Complaint →
                            </Link>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-medium text-[#102A43] block">
                            {t.assigneeName || 'Unassigned'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {t.costMinor ? (
                            <span className="font-bold text-[#2563EB] block">
                              {formatMinorUnitsToInr(t.costMinor)}
                            </span>
                          ) : (
                            <span className="text-[#64748B] block">N/A</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {getPriorityBadge(t.priority)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {getMaintenanceStatusBadge(t.status)}
                        </td>
                        {!isTenant && canManageMaintenance && (
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            {t.status !== 'completed' && t.status !== 'cancelled' && (
                              <button
                                onClick={() => {
                                  setSelectedTaskForUpdate(t);
                                  setUpdateTaskStatus(t.status === 'open' ? 'assigned' : 'completed');
                                  setShowUpdateTaskModal(true);
                                }}
                                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                              >
                                Update Status
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {maintenanceTotal > 10 && (
              <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between">
                <button
                  disabled={maintenancePage <= 1}
                  onClick={() => setMaintenancePage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
                >
                  ← Previous
                </button>
                <span className="text-xs text-[#64748B]">
                  Page {maintenancePage} of {Math.ceil(maintenanceTotal / 10)}
                </span>
                <button
                  disabled={maintenancePage * 10 >= maintenanceTotal}
                  onClick={() => setMaintenancePage((p) => p + 1)}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: LOG COMPLAINT */}
      {showLogComplaintModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">
                {isTenant ? 'Report Room or Hostel Issue' : 'Log Resident Complaint'}
              </h3>
              <button
                type="button"
                onClick={closeLogComplaintModal}
                disabled={isSubmittingComplaint}
                aria-label="Close modal"
                className="text-[#64748B] hover:text-[#102A43] font-bold disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            {complaintFormErrors.general && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-medium"
              >
                {complaintFormErrors.general}
              </div>
            )}

            <form onSubmit={handleLogComplaint} noValidate className="space-y-4 text-xs">
              {/* Property Context Selector: shown for staff OR when student has multiple active stays */}
              {((!isTenant && properties.length > 0) || (isTenant && studentStays.length > 1)) && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    {isTenant ? 'Hostel Property' : 'Property'} <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={newComplaintPropertyId}
                    onChange={(e) => {
                      setNewComplaintPropertyId(e.target.value);
                      setComplaintFormErrors((prev) => ({
                        ...prev,
                        propertyId: undefined,
                        general: undefined,
                      }));
                    }}
                    className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                      complaintFormErrors.propertyId ? 'border-red-400' : 'border-[#E2E8F0]'
                    }`}
                  >
                    {(isTenant ? studentStays : properties).map((item) => {
                      const id = 'propertyId' in item ? item.propertyId : item.id;
                      const label = 'propertyName' in item ? item.propertyName : item.name;
                      return (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                  {complaintFormErrors.propertyId && (
                    <p className="mt-1 text-[11px] font-medium text-red-600">
                      {complaintFormErrors.propertyId}
                    </p>
                  )}
                </div>
              )}

              {/* Resident Select (Staff only) */}
              {!isTenant && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Resident <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={newComplaintTenantId}
                    onChange={(e) => {
                      setNewComplaintTenantId(e.target.value);
                      setComplaintFormErrors((prev) => ({
                        ...prev,
                        tenantId: undefined,
                        general: undefined,
                      }));
                    }}
                    className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                      complaintFormErrors.tenantId ? 'border-red-400' : 'border-[#E2E8F0]'
                    }`}
                  >
                    {staffTenants.length === 0 ? (
                      <option value="">No residents found for selected property</option>
                    ) : (
                      staffTenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.profileSnapshot.fullName} ({t.profileSnapshot.email})
                        </option>
                      ))
                    )}
                  </select>
                  {complaintFormErrors.tenantId && (
                    <p className="mt-1 text-[11px] font-medium text-red-600">
                      {complaintFormErrors.tenantId}
                    </p>
                  )}
                </div>
              )}

              {/* Field 1: Issue Summary */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Issue Summary <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bathroom faucet leaking continuously"
                  value={newComplaintTitle}
                  onChange={(e) => {
                    setNewComplaintTitle(e.target.value);
                    setComplaintFormErrors((prev) => ({
                      ...prev,
                      title: undefined,
                      general: undefined,
                    }));
                  }}
                  aria-invalid={Boolean(complaintFormErrors.title)}
                  className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                    complaintFormErrors.title ? 'border-red-400' : 'border-[#E2E8F0]'
                  }`}
                />
                {complaintFormErrors.title && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    {complaintFormErrors.title}
                  </p>
                )}
              </div>

              {/* Field 2 & 3: Category & Priority */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Category</label>
                  <select
                    value={newComplaintCategory}
                    onChange={(e) => {
                      setNewComplaintCategory(e.target.value as ComplaintCategory);
                      setComplaintFormErrors((prev) => ({
                        ...prev,
                        category: undefined,
                        general: undefined,
                      }));
                    }}
                    aria-invalid={Boolean(complaintFormErrors.category)}
                    className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                      complaintFormErrors.category ? 'border-red-400' : 'border-[#E2E8F0]'
                    }`}
                  >
                    {COMPLAINT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  {complaintFormErrors.category && (
                    <p className="mt-1 text-[11px] font-medium text-red-600">
                      {complaintFormErrors.category}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Priority</label>
                  <select
                    value={newComplaintPriority}
                    onChange={(e) => {
                      setNewComplaintPriority(e.target.value as ComplaintPriority);
                      setComplaintFormErrors((prev) => ({
                        ...prev,
                        priority: undefined,
                        general: undefined,
                      }));
                    }}
                    aria-invalid={Boolean(complaintFormErrors.priority)}
                    className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                      complaintFormErrors.priority ? 'border-red-400' : 'border-[#E2E8F0]'
                    }`}
                  >
                    {COMPLAINT_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  {complaintFormErrors.priority && (
                    <p className="mt-1 text-[11px] font-medium text-red-600">
                      {complaintFormErrors.priority}
                    </p>
                  )}
                </div>
              </div>

              {/* Field 4: Detailed Description */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Detailed Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Describe when the issue started, exact location, and any safety hazards..."
                  value={newComplaintDescription}
                  onChange={(e) => {
                    setNewComplaintDescription(e.target.value);
                    setComplaintFormErrors((prev) => ({
                      ...prev,
                      description: undefined,
                      general: undefined,
                    }));
                  }}
                  aria-invalid={Boolean(complaintFormErrors.description)}
                  className={`w-full p-2.5 border rounded-xl bg-[#FAFDFB] ${
                    complaintFormErrors.description ? 'border-red-400' : 'border-[#E2E8F0]'
                  }`}
                />
                {complaintFormErrors.description && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    {complaintFormErrors.description}
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmittingComplaint}
                  onClick={closeLogComplaintModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmittingComplaint}
                >
                  {isSubmittingComplaint ? 'Submitting...' : 'Submit Complaint'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: NEW MAINTENANCE TASK */}
      {showNewTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Create Maintenance Work Order</h3>
              <button
                onClick={() => setShowNewTaskModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMaintenanceTask} className="space-y-4 text-xs">
              {/* Property Select */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Property <span className="text-red-500">*</span>
                </label>
                <select
                  value={newTaskPropertyId}
                  onChange={(e) => setNewTaskPropertyId(e.target.value)}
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

              {/* Title */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Task Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Geyser coil replacement on 2nd Floor"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              {/* Priority */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">Priority</label>
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as MaintenancePriority)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Description */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Scope of Work / Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Specify parts needed, technician details, and room access instructions..."
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              {/* Estimated Cost & Scheduled Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Estimated Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 1500"
                    value={newTaskCostRupees}
                    onChange={(e) => setNewTaskCostRupees(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Scheduled Date</label>
                  <input
                    type="date"
                    value={newTaskScheduledDate}
                    onChange={(e) => setNewTaskScheduledDate(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
              </div>

              {/* Assigned Staff Name */}
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Assigned Staff / Vendor
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Kumar (Electrician)"
                  value={newTaskAssigneeName}
                  onChange={(e) => setNewTaskAssigneeName(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowNewTaskModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isCreatingTask}
                >
                  {isCreatingTask ? 'Creating...' : 'Create Work Order'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: UPDATE MAINTENANCE TASK STATUS */}
      {showUpdateTaskModal && selectedTaskForUpdate && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Update Task Status</h3>
              <button
                onClick={() => setShowUpdateTaskModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateMaintenanceTask} className="space-y-4 text-xs">
              <div>
                <span className="text-[11px] font-bold text-[#64748B] uppercase block">
                  Task
                </span>
                <span className="font-bold text-sm text-[#102A43] block mt-0.5">
                  {selectedTaskForUpdate.title}
                </span>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">New Status</label>
                <select
                  value={updateTaskStatus}
                  onChange={(e) => setUpdateTaskStatus(e.target.value as MaintenanceStatus)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                >
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {updateTaskStatus === 'completed' && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Actual Expense Incurred (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 1200"
                    value={updateTaskCostRupees}
                    onChange={(e) => setUpdateTaskCostRupees(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
              )}

              {updateTaskStatus === 'cancelled' && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Cancellation Reason <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Explain why this maintenance task is cancelled..."
                    value={updateTaskCancellationReason}
                    onChange={(e) => setUpdateTaskCancellationReason(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                    required
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowUpdateTaskModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUpdatingTask}
                >
                  {isUpdatingTask ? 'Updating...' : 'Save Status'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OperationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-[#64748B]">
          Loading hostel operations...
        </div>
      }
    >
      <OperationsContent />
    </Suspense>
  );
}
