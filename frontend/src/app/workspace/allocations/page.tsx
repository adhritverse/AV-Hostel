'use client';

import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { allocationApi } from '../../../lib/allocation-api';
import { tenantApi } from '../../../lib/tenant-api';
import { propertyApi } from '../../../lib/property-api';
import { inventoryApi } from '../../../lib/inventory-api';
import {
  SanitizedAllocation,
  AllocationStatus,
  CreateAllocationPayload,
  TransferAllocationPayload,
  EndAllocationPayload,
} from '../../../types/allocation';
import { SanitizedTenant } from '../../../types/tenant';
import { Property, Bed, Room } from '../../../types/property';
import { ROLE_KEYS } from '../../../types/auth';
import { StudentMyStayView } from '../../../components/dashboard/StudentMyStayView';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerMetricCard,
  PropertyManagerFilterBar,
  PropertyManagerStatusBadge,
  PropertyManagerEmptyState,
  PropertyManagerLoadingState,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

function AllocationsContent() {
  const searchParams = useSearchParams();
  const preselectedTenantId = searchParams.get('tenantId') || '';
  const preselectedPropertyId = searchParams.get('propertyId') || '';

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { isOwner, isWarden } = usePermissions();
  const canManage = isOwner || isWarden;

  const [allocations, setAllocations] = useState<SanitizedAllocation[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [propertyFilter, setPropertyFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Allocate Bed Modal
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);
  const [loadingEligibleTenants, setLoadingEligibleTenants] = useState(false);
  const [availableBeds, setAvailableBeds] = useState<Bed[]>([]);
  const [propertyRooms, setPropertyRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('all');
  const [loadingBeds, setLoadingBeds] = useState(false);

  // Form State for Create Allocation
  const [formTenantId, setFormTenantId] = useState(preselectedTenantId);
  const [formPropertyId, setFormPropertyId] = useState(preselectedPropertyId);
  const [formBedId, setFormBedId] = useState('');
  const [formStartDate, setFormStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [formEndDate, setFormEndDate] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Transfer Bed Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferAlloc, setTransferAlloc] = useState<SanitizedAllocation | null>(null);
  const [transferBeds, setTransferBeds] = useState<Bed[]>([]);
  const [transferBedId, setTransferBedId] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [transferNotes, setTransferNotes] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);
  const [loadingTransferBeds, setLoadingTransferBeds] = useState(false);

  // End Allocation / Check-out Modal
  const [showEndModal, setShowEndModal] = useState(false);
  const [endAlloc, setEndAlloc] = useState<SanitizedAllocation | null>(null);
  const [endCheckOutAt, setEndCheckOutAt] = useState(new Date().toISOString().split('T')[0]);
  const [endNotes, setEndNotes] = useState('');
  const [isEnding, setIsEnding] = useState(false);

  // Fetch Allocations
  const fetchAllocations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const queryStatus = statusFilter !== 'all' ? (statusFilter as AllocationStatus) : undefined;
      const queryProp = propertyFilter !== 'all' ? propertyFilter : undefined;

      const res = await allocationApi.listAllocations(
        token,
        {
          status: queryStatus,
          propertyId: queryProp,
          limit: 100,
        },
        activeRoleKey || undefined
      );

      setAllocations(res.allocations || []);
      setTotal(res.pagination?.total ?? (res.allocations ? res.allocations.length : 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bed allocations.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, statusFilter, propertyFilter]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void fetchAllocations();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchAllocations]);

  // Load properties for create modal & filter
  useEffect(() => {
    if (!canManage) return;
    async function loadProperties() {
      try {
        const token = await getToken();
        if (!token || !activeRoleKey) return;

        const props = await propertyApi.listProperties(token, undefined, activeRoleKey);
        const validProps = Array.isArray(props) ? props : [];
        setProperties(validProps);

        if (!formPropertyId && validProps.length > 0) {
          setFormPropertyId(validProps[0].id);
        }
      } catch (err) {
        console.error('Failed to load properties for allocation:', err);
      }
    }
    loadProperties();
  }, [canManage, getToken, activeRoleKey, formPropertyId]);

  // Load eligible tenants (WITHOUT active allocation) scoped to selected property
  useEffect(() => {
    if (!canManage || !formPropertyId) return;
    async function loadEligibleTenants() {
      setLoadingEligibleTenants(true);
      try {
        const token = await getToken();
        if (!token || !activeRoleKey) return;

        const tenantsRes = await tenantApi.listTenants(
          token,
          {
            propertyId: formPropertyId,
            withoutActiveAllocation: true,
            limit: 100,
          },
          activeRoleKey
        );

        const validTenants = Array.isArray(tenantsRes?.tenants) ? tenantsRes.tenants : [];
        setTenants(validTenants);

        // Reset tenant selection if current selection is not among eligible tenants
        if (formTenantId && !validTenants.some((t) => t.id === formTenantId)) {
          setFormTenantId('');
        }
      } catch (err) {
        console.error('Failed to load eligible tenants:', err);
      } finally {
        setLoadingEligibleTenants(false);
      }
    }
    loadEligibleTenants();
  }, [canManage, getToken, activeRoleKey, formPropertyId, formTenantId]);

  // Intelligent allocation / transfer routing if preselected params passed
  useEffect(() => {
    if (!preselectedTenantId || !canManage) return;

    async function checkPreselectedTenant() {
      try {
        const token = await getToken();
        if (!token || !activeRoleKey) return;

        // Check if preselected tenant already has an active allocation
        const allocRes = await allocationApi.listAllocations(
          token,
          {
            tenantId: preselectedTenantId,
            status: 'active',
            limit: 1,
          },
          activeRoleKey
        );

        const existingAlloc = allocRes.allocations && allocRes.allocations.length > 0 ? allocRes.allocations[0] : null;

        if (existingAlloc) {
          // Resident already has active allocation: Route to Transfer workflow with informative guidance
          setTransferAlloc(existingAlloc);
          setTransferDate(new Date().toISOString().split('T')[0]);
          setTransferNotes('');
          setShowTransferModal(true);
          setLoadingTransferBeds(true);

          const beds = await inventoryApi.listBeds(token, existingAlloc.propertyId, { status: 'available' }, activeRoleKey);
          const validBeds = Array.isArray(beds) ? beds.filter((b) => b.id !== existingAlloc.bedId) : [];
          setTransferBeds(validBeds);
          if (validBeds.length > 0) {
            setTransferBedId(validBeds[0].id);
          } else {
            setTransferBedId('');
          }
          setLoadingTransferBeds(false);

          setSuccessMessage(
            `Resident already occupies Bed ${existingAlloc.bed?.bedCode || existingAlloc.bedId.substring(0, 8)}. Ready to transfer bed assignment.`
          );
        } else {
          // Eligible for new allocation
          setFormTenantId(preselectedTenantId);
          if (preselectedPropertyId) {
            setFormPropertyId(preselectedPropertyId);
          }
          setShowAllocateModal(true);
        }
      } catch (err) {
        console.error('Error checking preselected tenant allocation:', err);
      }
    }

    checkPreselectedTenant();
  }, [preselectedTenantId, preselectedPropertyId, canManage, getToken, activeRoleKey]);

  // Load rooms and beds when property selected in Allocate Modal
  useEffect(() => {
    if (!formPropertyId || !canManage) return;
    async function loadRoomsAndBeds() {
      setLoadingBeds(true);
      try {
        const token = await getToken();
        if (token && activeRoleKey) {
          const [rooms, beds] = await Promise.all([
            inventoryApi.listRooms(token, formPropertyId, undefined, activeRoleKey).catch(() => []),
            inventoryApi.listBeds(token, formPropertyId, { status: 'available' }, activeRoleKey).catch(() => []),
          ]);
          setPropertyRooms(Array.isArray(rooms) ? rooms : []);
          const validBeds = Array.isArray(beds) ? beds : [];
          setAvailableBeds(validBeds);
          if (validBeds.length > 0) {
            setFormBedId(validBeds[0].id);
          } else {
            setFormBedId('');
          }
        }
      } catch (err) {
        console.error('Failed to load inventory for property:', err);
      } finally {
        setLoadingBeds(false);
      }
    }
    loadRoomsAndBeds();
  }, [formPropertyId, canManage, getToken, activeRoleKey]);

  // Filtered available beds by selected room in modal
  const eligibleBeds = useMemo(() => {
    if (selectedRoomId === 'all') return availableBeds;
    return availableBeds.filter((b) => b.roomId === selectedRoomId);
  }, [availableBeds, selectedRoomId]);

  // Load available beds for transfer modal
  const openTransferModal = async (alloc: SanitizedAllocation) => {
    setTransferAlloc(alloc);
    setTransferDate(new Date().toISOString().split('T')[0]);
    setTransferNotes('');
    setShowTransferModal(true);
    setLoadingTransferBeds(true);
    try {
      const token = await getToken();
      if (token && activeRoleKey) {
        const beds = await inventoryApi.listBeds(token, alloc.propertyId, { status: 'available' }, activeRoleKey);
        const validBeds = Array.isArray(beds) ? beds.filter((b) => b.id !== alloc.bedId) : [];
        setTransferBeds(validBeds);
        if (validBeds.length > 0) {
          setTransferBedId(validBeds[0].id);
        } else {
          setTransferBedId('');
        }
      }
    } catch (err) {
      console.error('Failed to load beds for transfer:', err);
    } finally {
      setLoadingTransferBeds(false);
    }
  };

  // Handle Create Allocation
  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTenantId || !formBedId) {
      setError('Please select both an eligible tenant and an available bed.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: CreateAllocationPayload = {
        tenantId: formTenantId,
        bedId: formBedId,
        startDate: new Date(formStartDate).toISOString(),
        endDate: formEndDate ? new Date(formEndDate).toISOString() : undefined,
        checkInAt: new Date(formStartDate).toISOString(),
        notes: formNotes.trim() || undefined,
      };

      await allocationApi.createAllocation(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Bed allocated and resident check-in recorded successfully.');
      setShowAllocateModal(false);
      setFormNotes('');
      fetchAllocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to allocate bed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Transfer Bed
  const handleTransferAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferAlloc || !transferBedId) return;

    setIsTransferring(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: TransferAllocationPayload = {
        newBedId: transferBedId,
        transferDate: new Date(transferDate).toISOString(),
        notes: transferNotes.trim() || undefined,
      };

      await allocationApi.transferAllocation(token, transferAlloc.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Resident transferred to new bed successfully while preserving history.');
      setShowTransferModal(false);
      setTransferAlloc(null);
      fetchAllocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transfer bed allocation.');
    } finally {
      setIsTransferring(false);
    }
  };

  // Handle End Allocation / Check-out
  const handleEndAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endAlloc) return;

    setIsEnding(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const payload: EndAllocationPayload = {
        checkOutAt: new Date(endCheckOutAt).toISOString(),
        notes: endNotes.trim() || undefined,
      };

      await allocationApi.endAllocation(token, endAlloc.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Allocation ended, resident checked out, and bed released back to inventory.');
      setShowEndModal(false);
      setEndAlloc(null);
      fetchAllocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete check-out.');
    } finally {
      setIsEnding(false);
    }
  };

  // KPI Calculations
  const kpis = useMemo(() => {
    const totalAllocs = allocations.length;
    const activeAllocs = allocations.filter((a) => a.status === 'active').length;
    const transferredAllocs = allocations.filter((a) => a.status === 'transferred').length;
    const completedAllocs = allocations.filter((a) => a.status === 'completed').length;
    return {
      total: totalAllocs,
      active: activeAllocs,
      transferred: transferredAllocs,
      completed: completedAllocs,
    };
  }, [allocations]);

  // Filtered allocations based on search
  const filteredAllocations = useMemo(() => {
    if (!searchQuery.trim()) return allocations;
    const query = searchQuery.toLowerCase();
    return allocations.filter((a) => {
      const tenantName = a.tenant?.fullName?.toLowerCase() || '';
      const tenantEmail = a.tenant?.email?.toLowerCase() || '';
      const bedCode = a.bed?.bedCode?.toLowerCase() || '';
      const roomNum = a.bed?.roomNumber?.toLowerCase() || '';
      const propName = a.property?.name?.toLowerCase() || '';
      return (
        tenantName.includes(query) ||
        tenantEmail.includes(query) ||
        bedCode.includes(query) ||
        roomNum.includes(query) ||
        propName.includes(query)
      );
    });
  }, [allocations, searchQuery]);

  const statusBadge = (status: AllocationStatus) => {
    switch (status) {
      case 'active':
        return <Badge variant="lime" dot>Active</Badge>;
      case 'transferred':
        return <Badge variant="brand">Transferred</Badge>;
      case 'completed':
        return <Badge variant="neutral">Completed</Badge>;
      case 'cancelled':
      default:
        return <Badge variant="outline">Cancelled</Badge>;
    }
  };

  const clearAllFilters = () => {
    setStatusFilter('all');
    setPropertyFilter('all');
    setSearchQuery('');
  };

  // Student / Resident View
  if (
    activeRoleKey === ROLE_KEYS.STUDENT_TENANT ||
    (!canManage && activeRoleKey !== ROLE_KEYS.SUPER_ADMIN && activeRoleKey !== ROLE_KEYS.PLATFORM_MANAGER)
  ) {
    return <StudentMyStayView />;
  }

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Bed Allocations & Occupancy"
        subtitle={
          canManage
            ? 'Manage resident bed assignments, transfers, occupancy, and check-outs with full audit integrity.'
            : 'Details of your assigned room, bed number, move-in check-in dates, and active residency.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Allocations' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {total} Total Allocations
          </span>
        }
        actions={
          canManage && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchAllocations}
                disabled={isLoading}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowAllocateModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>Allocate Bed</span>
              </button>
            </div>
          )
        }
      />

      {/* Success / Error Alerts */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center animate-in fade-in">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex justify-between items-center animate-in fade-in">
          <span>{error}</span>
          <div className="flex items-center gap-2">
            <button onClick={fetchAllocations} className="font-semibold underline">
              Retry
            </button>
            <button onClick={() => setError(null)} className="font-bold">
              ✕
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <PropertyManagerMetricCard
          label="Total Allocations"
          value={kpis.total}
          badge={{ text: 'Inventory', variant: 'slate' }}
        />
        <PropertyManagerMetricCard
          label="Active Occupancy"
          value={kpis.active}
          badge={{ text: 'Occupied', variant: 'emerald' }}
          footerLabel="Current Residents:"
          footerValue={`${kpis.active} active`}
          footerHighlight="text-emerald-700"
        />
        <PropertyManagerMetricCard
          label="Transferred Stays"
          value={kpis.transferred}
          badge={{ text: 'Transfers', variant: 'blue' }}
        />
        <PropertyManagerMetricCard
          label="Checked Out"
          value={kpis.completed}
          badge={{ text: 'Departures', variant: 'slate' }}
        />
      </div>

      {/* Filter and Search Bar */}
      <PropertyManagerFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search tenant, bed, room..."
        filters={
          <>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['all', 'active', 'transferred', 'completed', 'cancelled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md capitalize transition-colors ${
                    statusFilter === tab
                      ? 'bg-white text-[#2563EB] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab}
                </button>
              ))}
            </div>

            {properties.length > 1 && (
              <PropertyManagerPropertySelector
                properties={properties}
                selectedPropertyId={propertyFilter}
                onChange={setPropertyFilter}
                allLabel="All Properties"
              />
            )}
          </>
        }
        actions={
          (statusFilter !== 'all' || propertyFilter !== 'all' || searchQuery) ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1"
            >
              Clear All
            </button>
          ) : undefined
        }
      />

      {/* Allocations Table / Cards View */}
      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200/80 p-12 text-center text-slate-500 text-xs animate-pulse">
          Loading allocation records and live occupancy...
        </div>
      ) : filteredAllocations.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/80 text-center py-12 px-4 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          </div>
          <h3 className="font-bold text-sm text-slate-900">No Bed Allocations Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {canManage
              ? 'There are no allocations recorded matching your active filters. Click "Allocate Bed" to assign a resident to an available bed.'
              : 'You do not currently have an active bed allocation.'}
          </p>
          {canManage && (
            <div className="pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowAllocateModal(true)}
              >
                Allocate Bed
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Resident Tenant</th>
                  <th className="py-3 px-4">Property</th>
                  <th className="py-3 px-4">Room & Bed</th>
                  <th className="py-3 px-4">Joining Date</th>
                  <th className="py-3 px-4">Expected Departure</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAllocations.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 block">{a.tenant?.fullName || 'Resident'}</span>
                      <span className="text-[11px] text-slate-500 block">{a.tenant?.email || a.tenantId.substring(0, 8)}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <span className="font-medium text-slate-900 block">{a.property?.name || 'Assigned Property'}</span>
                      <span className="text-[11px] text-slate-500">{a.property?.city}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-blue-600 font-semibold block">
                        {a.bed?.bedCode ? `Bed ${a.bed.bedCode}` : a.bedId.substring(0, 8)}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {a.bed?.roomNumber ? `Room ${a.bed.roomNumber}` : 'Room assigned'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatDate(a.startDate)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {a.endDate ? formatDate(a.endDate) : 'Open Stay'}
                    </td>
                    <td className="py-3 px-4">
                      {statusBadge(a.status)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManage && a.status === 'active' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTransferModal(a)}
                            className="px-2 py-1 text-xs font-semibold rounded-md text-blue-700 bg-blue-50 hover:bg-blue-100 transition border border-blue-200"
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEndAlloc(a);
                              setShowEndModal(true);
                            }}
                            className="px-2 py-1 text-xs font-semibold rounded-md text-rose-700 bg-rose-50 hover:bg-rose-100 transition border border-rose-200"
                          >
                            Check Out
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Archived</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards View */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredAllocations.map((a) => (
              <div
                key={a.id}
                className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      {a.tenant?.fullName || 'Resident Tenant'}
                    </h3>
                    <p className="text-xs text-slate-500">{a.tenant?.email || a.tenantId.substring(0, 8)}</p>
                  </div>
                  {statusBadge(a.status)}
                </div>

                <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200/60">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Property:</span>
                    <span className="font-medium text-slate-900">{a.property?.name || 'Assigned Property'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Room / Bed:</span>
                    <span className="font-mono text-blue-600 font-semibold">
                      {a.bed?.roomNumber ? `Room ${a.bed.roomNumber} • ` : ''}
                      {a.bed?.bedCode ? `Bed ${a.bed.bedCode}` : a.bedId.substring(0, 8)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Joining Date:</span>
                    <span className="text-slate-800">{formatDate(a.startDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Expected Departure:</span>
                    <span className="text-slate-800">{a.endDate ? formatDate(a.endDate) : 'Open Stay'}</span>
                  </div>
                </div>

                {canManage && a.status === 'active' && (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openTransferModal(a)}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200"
                    >
                      Transfer Bed
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEndAlloc(a);
                        setShowEndModal(true);
                      }}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200"
                    >
                      Check Out
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Allocate Bed Modal */}
      {showAllocateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Allocate Bed to Resident</h2>
                <p className="text-xs text-slate-500 mt-0.5">Assign eligible resident to an available bed in assigned hostel.</p>
              </div>
              <button
                onClick={() => setShowAllocateModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAllocation} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Assigned Property *
                </label>
                <select
                  value={formPropertyId}
                  onChange={(e) => {
                    setFormPropertyId(e.target.value);
                    setSelectedRoomId('all');
                  }}
                  required
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Eligible Resident (No Active Allocation) *
                </label>
                {loadingEligibleTenants ? (
                  <p className="text-xs text-slate-500 animate-pulse">Loading eligible residents...</p>
                ) : tenants.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
                    <p className="font-semibold">No eligible residents awaiting allocation.</p>
                    <p className="text-amber-700">
                      All active residents in this hostel already have assigned beds. To reassign a resident, use the{' '}
                      <strong className="underline">Transfer Bed</strong> button on their existing allocation record.
                    </p>
                  </div>
                ) : (
                  <select
                    value={formTenantId}
                    onChange={(e) => setFormTenantId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Select Resident...</option>
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.profileSnapshot.fullName} ({t.profileSnapshot.email}) {t.status === 'pending' ? '• Pending Check-in' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Room Filter (Optional Helper) */}
              {propertyRooms.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Filter by Room (Optional)
                  </label>
                  <select
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value="all">All Rooms ({propertyRooms.length} rooms)</option>
                    {propertyRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        Room {r.roomNumber} ({r.sharingType || 'Capacity'} {r.capacity} beds)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Available Bed *
                </label>
                {loadingBeds ? (
                  <p className="text-xs text-slate-500 animate-pulse">Loading available beds...</p>
                ) : eligibleBeds.length === 0 ? (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-200">
                    No available beds in this property/room. Ensure room inventory has available bed status.
                  </p>
                ) : (
                  <select
                    value={formBedId}
                    onChange={(e) => setFormBedId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500 font-mono"
                  >
                    {eligibleBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        Bed {b.bedCode}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Joining Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Expected Departure Date
                  </label>
                  <input
                    type="date"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Intake Notes
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g. Key handed over, inventory agreement acknowledged..."
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAllocateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting || !formBedId || eligibleBeds.length === 0}
                >
                  {isSubmitting ? 'Allocating...' : 'Confirm Allocation'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Bed Modal */}
      {showTransferModal && transferAlloc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Transfer Resident Bed</h2>
                <p className="text-xs text-slate-500 mt-0.5">Reassign resident while preserving stay history.</p>
              </div>
              <button
                onClick={() => setShowTransferModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTransferAllocation} className="space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg text-xs space-y-1">
                <div>Resident: <strong className="text-slate-900">{transferAlloc.tenant?.fullName}</strong></div>
                <div>Current Bed: <span className="font-mono text-blue-600 font-semibold">{transferAlloc.bed?.bedCode ? `Bed ${transferAlloc.bed.bedCode}` : transferAlloc.bedId.substring(0, 8)}</span></div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Target Available Bed *
                </label>
                {loadingTransferBeds ? (
                  <p className="text-xs text-slate-500 animate-pulse">Loading eligible beds...</p>
                ) : transferBeds.length === 0 ? (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-200">
                    No other available beds in this property for transfer.
                  </p>
                ) : (
                  <select
                    value={transferBedId}
                    onChange={(e) => setTransferBedId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500 font-mono"
                  >
                    {transferBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        Bed {b.bedCode}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Effective Transfer Date *
                </label>
                <input
                  type="date"
                  required
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Transfer Reason / Notes
                </label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="e.g. Resident requested quieter floor"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTransferModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isTransferring || !transferBedId || transferBeds.length === 0}
                >
                  {isTransferring ? 'Transferring...' : 'Transfer Bed'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* End Allocation / Check-out Modal */}
      {showEndModal && endAlloc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">End Allocation & Check Out</h2>
                <p className="text-xs text-slate-500 mt-0.5">Complete stay departure and release inventory.</p>
              </div>
              <button
                onClick={() => setShowEndModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEndAllocation} className="space-y-4">
              <p className="text-xs text-slate-600">
                Checking out <strong className="text-slate-900">{endAlloc.tenant?.fullName || 'Resident'}</strong> from Bed <span className="font-mono text-blue-600 font-semibold">{endAlloc.bed?.bedCode ? `Bed ${endAlloc.bed.bedCode}` : endAlloc.bedId.substring(0, 6)}</span>. This releases the bed back into available inventory.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Actual Check-out Date *
                </label>
                <input
                  type="date"
                  required
                  value={endCheckOutAt}
                  onChange={(e) => setEndCheckOutAt(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Inspection / Departure Notes
                </label>
                <textarea
                  rows={2}
                  value={endNotes}
                  onChange={(e) => setEndNotes(e.target.value)}
                  placeholder="e.g. Keys returned, room inspected cleanly"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEndModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="secondary"
                  className="!bg-rose-50 !text-rose-700 !border-rose-200 hover:!bg-rose-100"
                  size="sm"
                  disabled={isEnding}
                >
                  {isEnding ? 'Checking Out...' : 'Confirm Check-Out'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AllocationsWorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading allocations...</div>}>
      <AllocationsContent />
    </Suspense>
  );
}
