'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { attendanceApi } from '../../../lib/attendance-api';
import { propertyApi } from '../../../lib/property-api';
import { tenantApi } from '../../../lib/tenant-api';
import {
  SanitizedAttendance,
  AttendanceStatus,
  MarkAttendancePayload,
  BulkMarkAttendancePayload,
  BulkMarkAttendanceRecord,
} from '../../../types/attendance';
import { Property } from '../../../types/property';
import { SanitizedTenant } from '../../../types/tenant';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { ROLE_KEYS } from '../../../types/auth';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
  PropertyManagerPropertySelector,
} from '../../../components/property-manager';

function AttendanceContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const isTenant = activeRoleKey === ROLE_KEYS.STUDENT_TENANT;
  const canMarkAttendance = can('tenant.allocation.manage') || !isTenant;

  const todayStr = new Date().toISOString().split('T')[0];

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [records, setRecords] = useState<SanitizedAttendance[]>([]);
  const [recordTotal, setRecordTotal] = useState(0);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);

  // Filters
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Modal: Mark Individual Attendance
  const [showMarkModal, setShowMarkModal] = useState(false);
  const [markPropertyId, setMarkPropertyId] = useState('');
  const [markTenantId, setMarkTenantId] = useState('');
  const [markStatus, setMarkStatus] = useState<'present' | 'absent' | 'on_leave'>('present');
  const [markRemarks, setMarkRemarks] = useState('');
  const [isMarking, setIsMarking] = useState(false);

  // Modal: Bulk Roll Call
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkPropertyId, setBulkPropertyId] = useState('');
  const [bulkDate, setBulkDate] = useState(todayStr);
  const [bulkRows, setBulkRows] = useState<BulkMarkAttendanceRecord[]>([]);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  // Load properties
  const fetchProperties = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const props = await propertyApi.listProperties(token, undefined, activeRoleKey || undefined);
      setProperties(props);
      if (props.length > 0 && !markPropertyId) {
        setMarkPropertyId(props[0].id);
        setBulkPropertyId(props[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, [getToken, activeRoleKey, markPropertyId]);

  // Load tenants
  const fetchTenants = useCallback(async () => {
    if (isTenant) return;
    try {
      const token = await getToken();
      if (!token) return;
      const res = await tenantApi.listTenants(token, { limit: 100 }, activeRoleKey || undefined);
      setTenants(res.tenants);
      if (res.tenants.length > 0 && !markTenantId) {
        setMarkTenantId(res.tenants[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, [getToken, activeRoleKey, isTenant, markTenantId]);

  // Load attendance records
  const loadAttendance = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await attendanceApi.listAttendance(
        token,
        {
          propertyId: selectedPropertyId !== 'all' ? selectedPropertyId : undefined,
          date: selectedDate || undefined,
          status: statusFilter !== 'all' ? (statusFilter as 'present' | 'absent' | 'on_leave') : undefined,
          page,
          limit: 15,
        },
        activeRoleKey || undefined
      );

      setRecords(res.records);
      setRecordTotal(res.pagination.total);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load attendance records.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, selectedPropertyId, selectedDate, statusFilter, page]);

  useEffect(() => {
    queueMicrotask(() => {
      fetchProperties();
      fetchTenants();
      loadAttendance();
    });
  }, [fetchProperties, fetchTenants, loadAttendance]);

  // Setup Bulk Roll Call Sheet
  const openBulkRollCall = () => {
    const propertyTenants = bulkPropertyId
      ? tenants.filter((t) => t.propertyId === bulkPropertyId || !t.propertyId)
      : tenants;

    const initialRows: BulkMarkAttendanceRecord[] = propertyTenants.map((t) => ({
      tenantId: t.id,
      status: 'present',
      remarks: '',
    }));

    setBulkRows(initialRows);
    setShowBulkModal(true);
  };

  // Submit Bulk Roll Call
  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bulkRows.length === 0 || !bulkPropertyId) {
      setError('At least one tenant record is required for roll call.');
      return;
    }

    setIsBulkSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: BulkMarkAttendancePayload = {
        propertyId: bulkPropertyId,
        date: bulkDate,
        records: bulkRows,
      };

      const res = await attendanceApi.bulkMarkAttendance(token, payload, activeRoleKey || undefined);
      setSuccessMessage(res.message || 'Roll call attendance recorded successfully.');
      setShowBulkModal(false);
      await loadAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record bulk attendance.';
      setError(msg);
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  // Submit Individual Attendance
  const handleMarkIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markPropertyId || !markTenantId) {
      setError('Property and tenant are required.');
      return;
    }

    setIsMarking(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not authenticated');

      const payload: MarkAttendancePayload = {
        propertyId: markPropertyId,
        tenantId: markTenantId,
        date: selectedDate || todayStr,
        status: markStatus,
      };

      if (markRemarks.trim()) {
        payload.remarks = markRemarks.trim();
      }

      await attendanceApi.markAttendance(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Attendance record saved.');
      setShowMarkModal(false);
      setMarkRemarks('');
      await loadAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to mark attendance.';
      setError(msg);
    } finally {
      setIsMarking(false);
    }
  };

  // Badge Helper
  const getAttendanceStatusBadge = (status: AttendanceStatus) => {
    switch (status) {
      case 'present':
        return <Badge variant="forest">Present</Badge>;
      case 'absent':
        return <Badge variant="outline">Absent</Badge>;
      case 'on_leave':
      case 'leave':
        return <Badge variant="lime">On Leave</Badge>;
      case 'late':
        return <Badge variant="neutral">Late</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Daily Roll Call & Attendance"
        subtitle={
          isTenant
            ? 'View your night attendance record and leave status history.'
            : 'Record nightly attendance roll calls, track leaves, and monitor hostel curfew safety.'
        }
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Attendance' },
        ]}
        badge={
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
            {recordTotal} Records
          </span>
        }
        actions={
          canMarkAttendance && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMarkModal(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >
                + Individual Mark
              </button>
              <button
                type="button"
                onClick={openBulkRollCall}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
                <span>Bulk Roll Call Sheet</span>
              </button>
            </div>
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

      {/* Filter Bar */}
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

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[#172B4D]">Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setPage(1);
              }}
              className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-medium border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#FAFDFB]"
          >
            <option value="all">All Attendance Statuses</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="on_leave">On Leave</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64748B]">
          Showing {records.length} of {recordTotal} records
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
        {isLoading && records.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            Loading attendance records...
          </div>
        ) : records.length === 0 ? (
          <div className="text-center py-12 text-[#64748B] text-sm">
            No attendance records found for the selected date.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#172B4D] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Resident</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF6FF]">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold text-sm text-[#102A43] block">
                        {r.tenant?.fullName || 'Resident'}
                      </span>
                      {r.tenant?.phone && (
                        <span className="text-[11px] text-[#64748B]">
                          {r.tenant.phone}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs text-[#102A43]">
                        {r.property?.name || 'Property'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">
                      {r.date}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getAttendanceStatusBadge(r.status)}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className="text-xs text-[#64748B]">
                        {r.remarks || '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {recordTotal > 15 && (
          <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="text-xs text-[#64748B]">
              Page {page} of {Math.ceil(recordTotal / 15)}
            </span>
            <button
              disabled={page * 15 >= recordTotal}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 text-xs font-semibold rounded-lg border border-[#E2E8F0] disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* MODAL 1: MARK INDIVIDUAL ATTENDANCE */}
      {showMarkModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">Mark Resident Attendance</h3>
              <button
                onClick={() => setShowMarkModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleMarkIndividual} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#102A43] mb-1">
                  Property <span className="text-red-500">*</span>
                </label>
                <select
                  value={markPropertyId}
                  onChange={(e) => setMarkPropertyId(e.target.value)}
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
                  Resident Tenant <span className="text-red-500">*</span>
                </label>
                <select
                  value={markTenantId}
                  onChange={(e) => setMarkTenantId(e.target.value)}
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

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Status</label>
                <select
                  value={markStatus}
                  onChange={(e) => setMarkStatus(e.target.value as 'present' | 'absent' | 'on_leave')}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                >
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="on_leave">On Leave</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#102A43] mb-1">Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Late return approved by warden"
                  value={markRemarks}
                  onChange={(e) => setMarkRemarks(e.target.value)}
                  className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowMarkModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isMarking}
                >
                  {isMarking ? 'Saving...' : 'Save Attendance'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: BULK ROLL CALL SHEET */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Daily Roll Call Sheet</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Mark attendance for all residents in one submission.
                </p>
              </div>
              <button
                onClick={() => setShowBulkModal(false)}
                className="text-[#64748B] hover:text-[#102A43] font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#102A43] mb-1">Property</label>
                  <select
                    value={bulkPropertyId}
                    onChange={(e) => {
                      setBulkPropertyId(e.target.value);
                      const propTenants = tenants.filter(
                        (t) => t.propertyId === e.target.value || !t.propertyId
                      );
                      setBulkRows(
                        propTenants.map((t) => ({
                          tenantId: t.id,
                          status: 'present',
                          remarks: '',
                        }))
                      );
                    }}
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
                  <label className="block font-bold text-[#102A43] mb-1">Roll Call Date</label>
                  <input
                    type="date"
                    value={bulkDate}
                    onChange={(e) => setBulkDate(e.target.value)}
                    className="w-full p-2.5 border border-[#E2E8F0] rounded-xl bg-[#FAFDFB]"
                    required
                  />
                </div>
              </div>

              {/* Residents Roll Call Table */}
              <div className="border border-[#E2E8F0] rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFDFB] border-b border-[#E2E8F0] font-bold text-[#172B4D]">
                    <tr>
                      <th className="p-2.5">Resident</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FF]">
                    {bulkRows.map((row, idx) => {
                      const tenant = tenants.find((t) => t.id === row.tenantId);
                      return (
                        <tr key={row.tenantId}>
                          <td className="p-2.5">
                            <span className="font-bold text-[#102A43] block">
                              {tenant?.profileSnapshot?.fullName || row.tenantId}
                            </span>
                            <span className="text-[10px] text-[#64748B]">
                              {tenant?.profileSnapshot?.phone || tenant?.profileSnapshot?.email || 'Resident'}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <select
                              value={row.status}
                              onChange={(e) => {
                                const newRows = [...bulkRows];
                                newRows[idx].status = e.target.value as 'present' | 'absent' | 'on_leave';
                                setBulkRows(newRows);
                              }}
                              className="border border-[#E2E8F0] rounded p-1 text-xs bg-white"
                            >
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="on_leave">On Leave</option>
                            </select>
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              placeholder="Notes..."
                              value={row.remarks || ''}
                              onChange={(e) => {
                                const newRows = [...bulkRows];
                                newRows[idx].remarks = e.target.value;
                                setBulkRows(newRows);
                              }}
                              className="border border-[#E2E8F0] rounded p-1 text-xs w-full bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowBulkModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isBulkSubmitting}
                >
                  {isBulkSubmitting ? 'Recording...' : `Record for ${bulkRows.length} Residents`}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-[#64748B]">
          Loading roll call records...
        </div>
      }
    >
      <AttendanceContent />
    </Suspense>
  );
}
