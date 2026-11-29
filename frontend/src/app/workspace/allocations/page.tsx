'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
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
import { Property, Bed } from '../../../types/property';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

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

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Allocate Bed Modal
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);
  const [availableBeds, setAvailableBeds] = useState<Bed[]>([]);
  const [loadingBeds, setLoadingBeds] = useState(false);

  // Form State for Create Allocation
  const [formTenantId, setFormTenantId] = useState(preselectedTenantId);
  const [formPropertyId, setFormPropertyId] = useState(preselectedPropertyId);
  const [formBedId, setFormBedId] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Transfer Bed Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferAlloc, setTransferAlloc] = useState<SanitizedAllocation | null>(null);
  const [transferBedId, setTransferBedId] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);

  // End Allocation Modal
  const [showEndModal, setShowEndModal] = useState(false);
  const [endAlloc, setEndAlloc] = useState<SanitizedAllocation | null>(null);
  const [endCheckOutAt, setEndCheckOutAt] = useState('');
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
      const res = await allocationApi.listAllocations(
        token,
        {
          status: queryStatus,
          limit: 50,
        },
        activeRoleKey || undefined
      );

      setAllocations(res.allocations);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bed allocations.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, statusFilter]);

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

  // Load properties & tenants for create modal
  useEffect(() => {
    if (!canManage) return;
    async function loadFormPrerequisites() {
      try {
        const token = await getToken();
        if (!token || !activeRoleKey) return;

        const [props, tenantsRes] = await Promise.all([
          propertyApi.listProperties(token, undefined, activeRoleKey),
          tenantApi.listTenants(token, { limit: 100 }, activeRoleKey),
        ]);

        setProperties(props);
        setTenants(tenantsRes.tenants);

        if (!formPropertyId && props.length > 0) {
          setFormPropertyId(props[0].id);
        }
        if (!formTenantId && tenantsRes.tenants.length > 0) {
          setFormTenantId(tenantsRes.tenants[0].id);
        }
      } catch (err) {
        console.error('Failed to load allocation prerequisites:', err);
      }
    }
    loadFormPrerequisites();
  }, [canManage, getToken, activeRoleKey, formPropertyId, formTenantId]);

  // If preselected params passed, auto open modal
  useEffect(() => {
    if (preselectedTenantId && preselectedPropertyId && canManage) {
      queueMicrotask(() => {
        setShowAllocateModal(true);
      });
    }
  }, [preselectedTenantId, preselectedPropertyId, canManage]);

  // Load beds when property selected in Allocate Modal
  useEffect(() => {
    if (!formPropertyId || !canManage) return;
    async function loadBeds() {
      setLoadingBeds(true);
      try {
        const token = await getToken();
        if (token && activeRoleKey) {
          const beds = await inventoryApi.listBeds(token, formPropertyId, { status: 'available' }, activeRoleKey);
          setAvailableBeds(beds);
          if (beds.length > 0) {
            setFormBedId(beds[0].id);
          } else {
            setFormBedId('');
          }
        }
      } catch (err) {
        console.error('Failed to load beds for property:', err);
      } finally {
        setLoadingBeds(false);
      }
    }
    loadBeds();
  }, [formPropertyId, canManage, getToken, activeRoleKey]);

  // Load available beds for transfer modal
  const openTransferModal = async (alloc: SanitizedAllocation) => {
    setTransferAlloc(alloc);
    setShowTransferModal(true);
    try {
      const token = await getToken();
      if (token && activeRoleKey) {
        const beds = await inventoryApi.listBeds(token, alloc.propertyId, { status: 'available' }, activeRoleKey);
        setAvailableBeds(beds);
        if (beds.length > 0) {
          setTransferBedId(beds[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load beds for transfer:', err);
    }
  };

  // Handle Create Allocation
  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTenantId || !formBedId) {
      setError('Please select both a resident tenant and an available bed.');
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
      setSuccessMessage('Bed allocated to resident successfully.');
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
      setSuccessMessage('Resident bed transferred successfully.');
      setShowTransferModal(false);
      setTransferAlloc(null);
      fetchAllocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transfer bed allocation.');
    } finally {
      setIsTransferring(false);
    }
  };

  // Handle End Allocation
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
      setSuccessMessage('Allocation ended and bed released back to available inventory.');
      setShowEndModal(false);
      setEndAlloc(null);
      fetchAllocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to end allocation.');
    } finally {
      setIsEnding(false);
    }
  };

  const statusBadge = (status: AllocationStatus) => {
    switch (status) {
      case 'active':
        return <Badge variant="lime" dot>Active Stay</Badge>;
      case 'transferred':
        return <Badge variant="neutral">Transferred</Badge>;
      case 'completed':
        return <Badge variant="neutral">Checked Out</Badge>;
      case 'cancelled':
      default:
        return <Badge variant="outline">Cancelled</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              {canManage ? 'Inventory Occupancy' : 'Room & Bed Stay'}
            </span>
            <span className="text-xs text-[#64748B]">({total} records)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
            {canManage ? 'Bed Allocations & Occupancy' : 'My Room & Bed Allocation'}
          </h1>
          <p className="text-xs sm:text-sm text-[#172B4D] mt-1 max-w-2xl">
            {canManage
              ? 'Assign verified tenants to available beds, manage room transfers, and record check-outs with automatic inventory release.'
              : 'Details of your assigned room, bed number, move-in check-in dates, and active stay.'}
          </p>
        </div>

        {canManage && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowAllocateModal(true)}
            arrowIcon
          >
            Allocate Bed
          </Button>
        )}
      </div>

      {/* Success / Error Alerts */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:underline">
            ✕
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <Card variant="base" padding="md" rounded="cardSm">
        <div className="flex flex-wrap gap-1 bg-[#F0F5F2] p-1 rounded-xl">
          {(['all', 'active', 'transferred', 'completed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#172B4D] hover:text-[#102A43]'
              }`}
            >
              {tab === 'all' ? 'All Allocations' : tab}
            </button>
          ))}
        </div>
      </Card>

      {/* Allocations Listing */}
      {isLoading ? (
        <div className="p-12 text-center text-[#64748B] text-sm animate-pulse">
          Loading allocation records...
        </div>
      ) : allocations.length === 0 ? (
        <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto text-xl">
            🛏️
          </div>
          <h3 className="font-bold text-base text-[#102A43]">No Bed Allocations Found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            {canManage
              ? 'There are no allocations recorded in this filter view. Click "Allocate Bed" to assign a resident to an available bed.'
              : 'You do not currently have an active bed allocation.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {allocations.map((a) => (
            <Card
              key={a.id}
              variant="base"
              padding="md"
              rounded="card"
              className="flex flex-col justify-between space-y-4 hover:border-[#2563EB] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-base text-[#102A43]">
                      {a.tenant?.fullName || 'Resident Tenant'}
                    </h3>
                    <p className="text-xs text-[#64748B] truncate">
                      {a.tenant?.email || `Tenant: ${a.tenantId.substring(0, 8)}...`}
                    </p>
                  </div>
                  {statusBadge(a.status)}
                </div>

                <div className="space-y-1.5 text-xs text-[#172B4D] bg-[#FAFDFB] p-3 rounded-xl border border-[#EFF6FF]">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Allocated Bed:</span>
                    <span className="font-bold text-[#2563EB]">
                      {a.bed?.bedCode ? `Bed ${a.bed.bedCode}` : `Bed ${a.bedId.substring(0, 8)}...`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Start Date:</span>
                    <span className="font-medium text-[#102A43]">{formatDate(a.startDate)}</span>
                  </div>
                  {a.endDate && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">End Date:</span>
                      <span className="font-medium text-[#102A43]">{formatDate(a.endDate)}</span>
                    </div>
                  )}
                  {a.checkInAt && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Check-in:</span>
                      <span className="text-[#64748B]">{formatDate(a.checkInAt)}</span>
                    </div>
                  )}
                  {a.checkOutAt && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Check-out:</span>
                      <span className="text-[#64748B]">{formatDate(a.checkOutAt)}</span>
                    </div>
                  )}
                </div>

                {a.notes && (
                  <p className="text-[11px] text-[#64748B] italic px-1 line-clamp-2">
                    &quot;{a.notes}&quot;
                  </p>
                )}
              </div>

              {canManage && a.status === 'active' && (
                <div className="pt-2 border-t border-[#EFF6FF] flex items-center justify-end gap-2">
                  <button
                    onClick={() => openTransferModal(a)}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] hover:bg-[#E2E8F0] transition"
                  >
                    Transfer Bed
                  </button>
                  <button
                    onClick={() => {
                      setEndAlloc(a);
                      setShowEndModal(true);
                    }}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
                  >
                    Check Out
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Allocate Bed Modal */}
      {showAllocateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-lg font-bold text-[#102A43]">Allocate Bed to Resident</h2>
              <button
                onClick={() => setShowAllocateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAllocation} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Resident Tenant *
                </label>
                <select
                  value={formTenantId}
                  onChange={(e) => setFormTenantId(e.target.value)}
                  required
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Select Resident...</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.profileSnapshot.fullName} ({t.profileSnapshot.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Property *
                </label>
                <select
                  value={formPropertyId}
                  onChange={(e) => setFormPropertyId(e.target.value)}
                  required
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Available Bed *
                </label>
                {loadingBeds ? (
                  <p className="text-xs text-[#64748B] animate-pulse">Loading available beds...</p>
                ) : availableBeds.length === 0 ? (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded-lg">
                    No available beds in this property. Make sure inventory is created and not fully occupied.
                  </p>
                ) : (
                  <select
                    value={formBedId}
                    onChange={(e) => setFormBedId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  >
                    {availableBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        Bed {b.bedCode} • Room {b.roomId?.substring(0, 6) || ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Allocation Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                    Expected End Date
                  </label>
                  <input
                    type="date"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Allocation Notes
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional room preferences or intake notes..."
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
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
                  disabled={isSubmitting || !formBedId}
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">Transfer Resident Bed</h2>
              <button
                onClick={() => setShowTransferModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTransferAllocation} className="space-y-4">
              <p className="text-xs text-[#172B4D]">
                Transferring <span className="font-bold text-[#102A43]">{transferAlloc.tenant?.fullName || 'Resident'}</span> to a new bed. The current bed will be released.
              </p>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Select New Available Bed *
                </label>
                {availableBeds.length === 0 ? (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded-lg">
                    No other available beds in this property.
                  </p>
                ) : (
                  <select
                    value={transferBedId}
                    onChange={(e) => setTransferBedId(e.target.value)}
                    required
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                  >
                    {availableBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        Bed {b.bedCode} (Room {b.roomId?.substring(0, 6)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Effective Transfer Date *
                </label>
                <input
                  type="date"
                  required
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Reason / Notes
                </label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="e.g. Moved to quieter room"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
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
                  disabled={isTransferring || !transferBedId}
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#102A43]">End Allocation & Check Out</h2>
              <button
                onClick={() => setShowEndModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEndAllocation} className="space-y-4">
              <p className="text-xs text-[#172B4D]">
                Checking out <span className="font-bold text-[#102A43]">{endAlloc.tenant?.fullName || 'Resident'}</span> from Bed <span className="font-mono text-[#2563EB]">{endAlloc.bed?.bedCode || endAlloc.bedId.substring(0, 6)}</span>. This releases the bed back into available inventory.
              </p>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Check-out Date *
                </label>
                <input
                  type="date"
                  required
                  value={endCheckOutAt}
                  onChange={(e) => setEndCheckOutAt(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-1">
                  Check-out Notes
                </label>
                <textarea
                  rows={2}
                  value={endNotes}
                  onChange={(e) => setEndNotes(e.target.value)}
                  placeholder="e.g. Keys returned, room inspected cleanly"
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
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
                  className="!bg-red-50 !text-red-700 !border-red-200 hover:!bg-red-100"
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
    <Suspense fallback={<div className="p-8 text-center text-sm text-[#172B4D]">Loading allocations...</div>}>
      <AllocationsContent />
    </Suspense>
  );
}
