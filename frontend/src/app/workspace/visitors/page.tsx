'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { visitorApi } from '../../../lib/visitor-api';
import { propertyApi } from '../../../lib/property-api';
import { tenantApi } from '../../../lib/tenant-api';
import {
  SanitizedVisitor,
  VisitorStatus,
  CreateVisitorPayload,
  UpdateVisitorPayload,
} from '../../../types/visitor';
import { Property } from '../../../types/property';
import { SanitizedTenant } from '../../../types/tenant';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';
import { formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

function VisitorsContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const isTenant = activeRoleKey === ROLE_KEYS.STUDENT_TENANT;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [visitors, setVisitors] = useState<SanitizedVisitor[]>([]);
  const [visitorTotal, setVisitorTotal] = useState(0);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);

  // Filters
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Modal: Register Visitor
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regPropertyId, setRegPropertyId] = useState('');
  const [regTenantId, setRegTenantId] = useState('');
  const [regVisitorName, setRegVisitorName] = useState('');
  const [regPurpose, setRegPurpose] = useState('');
  const [regContactNumber, setRegContactNumber] = useState('');
  const [regInAt, setRegInAt] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Modal: Update Status / Check Out
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [selectedVisitorForUpdate, setSelectedVisitorForUpdate] = useState<SanitizedVisitor | null>(null);
  const [updateStatus, setUpdateStatus] = useState<VisitorStatus>('checked_in');
  const [updateNotes, setUpdateNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Load properties
  const fetchProperties = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      if (isTenant) {
        const stay = await tenantApi.getMyStay(token);
        if (stay?.property) {
          const stayedProp = {
            id: stay.property.id,
            name: stay.property.name,
            city: stay.property.city,
          } as Property;
          setProperties([stayedProp]);
          if (!regPropertyId) {
            setRegPropertyId(stayedProp.id);
          }
          return;
        }
      }
      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props);
      if (props.length > 0 && !regPropertyId) {
        setRegPropertyId(props[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, [getToken, activeRoleKey, regPropertyId, isTenant]);

  // Load tenants (for non-tenant users registering visitors on behalf of residents)
  const fetchTenants = useCallback(async () => {
    if (isTenant) return;
    try {
      const token = await getToken();
      if (!token) return;
      const res = await tenantApi.listTenants(token, { limit: 100 }, activeRoleKey || undefined);
      setTenants(res.tenants);
      if (res.tenants.length > 0 && !regTenantId) {
        setRegTenantId(res.tenants[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, [getToken, activeRoleKey, isTenant, regTenantId]);

  // Load visitors
  const loadVisitors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await visitorApi.listVisitors(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          status: statusFilter !== 'all' ? (statusFilter as VisitorStatus) : undefined,
          page,
          limit: 10,
        },
        activeRoleKey || undefined
      );

      setVisitors(res.visitors);
      setVisitorTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load visitor records.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, statusFilter, page]);

  useEffect(() => {
    queueMicrotask(() => {
      fetchProperties();
      fetchTenants();
      loadVisitors();
    });
  }, [fetchProperties, fetchTenants, loadVisitors]);

  // Register Visitor
  const handleRegisterVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regVisitorName.trim() || !regPurpose.trim() || !regPropertyId) {
      setError('Visitor name, purpose of visit, and property are required.');
      return;
    }

    setIsRegistering(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: CreateVisitorPayload = {
        propertyId: regPropertyId,
        ...(isTenant ? {} : { tenantId: regTenantId }),
        visitorName: regVisitorName.trim(),
        purpose: regPurpose.trim(),
      };

      if (regContactNumber.trim()) {
        payload.contactNumber = regContactNumber.trim();
      }
      if (regInAt) {
        payload.inAt = new Date(regInAt).toISOString();
      }

      await visitorApi.createVisitor(token, payload, activeRoleKey || undefined);

      setSuccessMessage('Visitor pass registered successfully.');
      setShowRegisterModal(false);
      setRegVisitorName('');
      setRegPurpose('');
      setRegContactNumber('');
      setRegInAt('');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to register visitor pass.';
      setError(msg);
    } finally {
      setIsRegistering(false);
    }
  };

  // Quick Action: Check Out
  const handleCheckOut = async (visitorId: string) => {
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateVisitorPayload = {
        status: 'checked_out',
        outAt: new Date().toISOString(),
      };

      await visitorApi.updateVisitor(token, visitorId, payload, activeRoleKey || undefined);
      setSuccessMessage('Visitor checked out.');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to check out visitor.';
      setError(msg);
    }
  };

  // Quick Action: Check In
  const handleCheckIn = async (visitorId: string) => {
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateVisitorPayload = {
        status: 'checked_in',
      };

      await visitorApi.updateVisitor(token, visitorId, payload, activeRoleKey || undefined);
      setSuccessMessage('Visitor approved and checked in.');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to check in visitor.';
      setError(msg);
    }
  };

  // Quick Action: Reject (Warden/Owner/Admin)
  const handleReject = async (visitorId: string) => {
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      await visitorApi.updateVisitor(
        token,
        visitorId,
        { status: 'rejected' },
        activeRoleKey || undefined
      );
      setSuccessMessage('Visitor pass request rejected.');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reject visitor request.';
      setError(msg);
    }
  };

  // Quick Action: Cancel Request (Student)
  const handleCancelRequest = async (visitorId: string) => {
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      await visitorApi.updateVisitor(
        token,
        visitorId,
        { status: 'cancelled' },
        activeRoleKey || undefined
      );
      setSuccessMessage('Visitor pass request cancelled.');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel visitor request.';
      setError(msg);
    }
  };

  // Modal Update Status Handler
  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisitorForUpdate) return;

    setIsUpdating(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: UpdateVisitorPayload = {
        status: updateStatus,
      };

      if (updateStatus === 'checked_out') {
        payload.outAt = new Date().toISOString();
      }
      if (updateNotes.trim()) {
        payload.notes = updateNotes.trim();
      }

      await visitorApi.updateVisitor(
        token,
        selectedVisitorForUpdate.id,
        payload,
        activeRoleKey || undefined
      );

      setSuccessMessage(`Visitor record updated to '${updateStatus}'.`);
      setShowUpdateModal(false);
      setSelectedVisitorForUpdate(null);
      setUpdateNotes('');
      await loadVisitors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update visitor status.';
      setError(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  // Badge Helper
  const getVisitorStatusBadge = (status: VisitorStatus) => {
    switch (status) {
      case 'expected':
        return <Badge variant="lime">Expected</Badge>;
      case 'checked_in':
        return <Badge variant="forest">Checked In</Badge>;
      case 'checked_out':
        return <Badge variant="neutral">Checked Out</Badge>;
      case 'cancelled':
      case 'rejected':
        return <Badge variant="outline">Cancelled</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Visitor Passes & Logs"
        subtitle={
          isTenant
            ? 'Pre-register expected guests and track visitor access to your residence.'
            : 'Monitor gate security, record guest check-ins, check-outs, and verify host residents.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Visitors' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {visitorTotal} Visitor Records
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            <span>Register Visitor Pass</span>
          </button>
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
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
          >
            <option value="all">All Statuses</option>
            <option value="expected">Expected</option>
            <option value="checked_in">Checked In</option>
            <option value="checked_out">Checked Out</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64748B]">
          Showing {visitors.length} of {visitorTotal} visitor passes
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
        {isLoading && visitors.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            Loading visitor records...
          </div>
        ) : visitors.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            No visitor records found matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#172B4D] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Visitor Name</th>
                  <th className="px-4 py-3">Host Resident</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Entry Time</th>
                  <th className="px-4 py-3">Exit Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF6FF]">
                {visitors.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-sm text-[#102A43] block">
                        {v.visitorName}
                      </span>
                      {v.contactNumber && (
                        <span className="text-[11px] text-[#64748B]">
                          {v.contactNumber}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-medium text-[#102A43] block">
                        {v.tenant?.fullName || 'Resident'}
                      </span>
                      {v.property?.name && (
                        <span className="text-[11px] text-[#64748B]">
                          {v.property.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className="text-xs text-[#172B4D] line-clamp-1">
                        {v.purpose}
                      </span>
                      {v.notes && (
                        <span className="text-[10px] text-[#64748B] block truncate">
                          Note: {v.notes}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs text-[#102A43] block">
                        {formatDate(v.inAt)}
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        {new Date(v.inAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {v.outAt ? (
                        <>
                          <span className="text-xs text-[#102A43] block">
                            {formatDate(v.outAt)}
                          </span>
                          <span className="text-[10px] text-[#64748B]">
                            {new Date(v.outAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] text-[#64748B] italic">Still inside</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getVisitorStatusBadge(v.status)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right space-x-1.5">
                      {isTenant ? (
                        v.status === 'expected' ? (
                          <button
                            onClick={() => handleCancelRequest(v.id)}
                            className="text-xs font-semibold px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 transition-colors"
                          >
                            Cancel Request
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#64748B]">—</span>
                        )
                      ) : (
                        <>
                          {v.status === 'expected' && (
                            <>
                              <button
                                onClick={() => handleCheckIn(v.id)}
                                className="text-xs font-semibold px-2.5 py-1 rounded bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
                              >
                                Approve &amp; Check In
                              </button>
                              <button
                                onClick={() => handleReject(v.id)}
                                className="text-xs font-semibold px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 transition-colors"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {v.status === 'checked_in' && (
                            <button
                              onClick={() => handleCheckOut(v.id)}
                              className="text-xs font-semibold px-2.5 py-1 rounded bg-[#2563EB] text-white hover:bg-[#102A43] transition-colors"
                            >
                              Check Out
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedVisitorForUpdate(v);
                              setUpdateStatus(v.status);
                              setUpdateNotes(v.notes || '');
                              setShowUpdateModal(true);
                            }}
                            className="text-xs font-semibold px-2 py-1 rounded border border-[#E2E8F0] text-[#172B4D] hover:bg-[#F8FAFC]"
                          >
                            Edit
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {visitorTotal > 10 && (
          <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="text-xs text-[#64748B]">
              Page {page} of {Math.ceil(visitorTotal / 10)}
            </span>
            <button
              disabled={page * 10 >= visitorTotal}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* MODAL 1: REGISTER VISITOR PASS */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Register Visitor Pass</h3>
              <button
                onClick={() => setShowRegisterModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterVisitor} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Property <span className="text-red-500">*</span>
                </label>
                <select
                  value={regPropertyId}
                  onChange={(e) => setRegPropertyId(e.target.value)}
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

              {!isTenant && tenants.length > 0 && (
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Host Resident <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={regTenantId}
                    onChange={(e) => setRegTenantId(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                    required
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.profileSnapshot?.fullName || t.id} {t.profileSnapshot?.phone ? `(${t.profileSnapshot.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Visitor Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Anand Sharma (Parent / Friend)"
                  value={regVisitorName}
                  onChange={(e) => setRegVisitorName(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 9876543210"
                    value={regContactNumber}
                    onChange={(e) => setRegContactNumber(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">
                    Expected Arrival Time
                  </label>
                  <input
                    type="datetime-local"
                    value={regInAt}
                    onChange={(e) => setRegInAt(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Purpose of Visit <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Family visit / Book delivery"
                  value={regPurpose}
                  onChange={(e) => setRegPurpose(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowRegisterModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isRegistering}
                >
                  {isRegistering ? 'Generating Pass...' : 'Register Visitor'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: UPDATE VISITOR STATUS */}
      {showUpdateModal && selectedVisitorForUpdate && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Update Visitor Record</h3>
              <button
                onClick={() => setShowUpdateModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
              <div>
                <span className="text-[11px] font-bold text-[#64748B] uppercase block">
                  Visitor
                </span>
                <span className="font-bold text-sm text-[#102A43] block mt-0.5">
                  {selectedVisitorForUpdate.visitorName}
                </span>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Status</label>
                <select
                  value={updateStatus}
                  onChange={(e) => setUpdateStatus(e.target.value as VisitorStatus)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                >
                  <option value="expected">Expected</option>
                  <option value="checked_in">Checked In</option>
                  <option value="checked_out">Checked Out</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Gate Notes / Security Remarks</label>
                <textarea
                  rows={3}
                  value={updateNotes}
                  onChange={(e) => setUpdateNotes(e.target.value)}
                  placeholder="e.g. Visitor left ID card at security desk..."
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowUpdateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUpdating}
                >
                  {isUpdating ? 'Saving...' : 'Update Record'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function VisitorsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-[#64748B]">
          Loading visitor passes...
        </div>
      }
    >
      <VisitorsContent />
    </Suspense>
  );
}
