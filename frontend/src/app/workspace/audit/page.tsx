'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { usePermissions } from '../../../hooks/usePermissions';
import { auditApi } from '../../../lib/audit-api';
import {
  SanitizedAuditLog,
  AuditLogQueryOptions,
  AuditLogPaginationInfo,
} from '../../../types/audit';
import { ROLE_KEYS } from '../../../types/auth';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

function AuditContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const isAuthorized =
    can('audit.log.view') ||
    activeRoleKey === ROLE_KEYS.SUPER_ADMIN ||
    activeRoleKey === ROLE_KEYS.PLATFORM_MANAGER ||
    activeRoleKey === ROLE_KEYS.HOSTEL_OWNER;

  const [logs, setLogs] = useState<SanitizedAuditLog[]>([]);
  const [pagination, setPagination] = useState<AuditLogPaginationInfo>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Filter inputs
  const [actorIdQuery, setActorIdQuery] = useState('');
  const [actionQuery, setActionQuery] = useState('');
  const [entityTypeQuery, setEntityTypeQuery] = useState('');
  const [entityIdQuery, setEntityIdQuery] = useState('');
  const [startDateQuery, setStartDateQuery] = useState('');
  const [endDateQuery, setEndDateQuery] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detail Modal
  const [activeLog, setActiveLog] = useState<SanitizedAuditLog | null>(null);

  const fetchLogs = useCallback(
    async (page = 1) => {
      if (!isAuthorized) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);
        const token = await getToken();
        if (!token) return;

        const query: AuditLogQueryOptions = {
          page,
          limit: 20,
          actorId: actorIdQuery.trim() || undefined,
          action: actionQuery.trim() || undefined,
          entityType: entityTypeQuery.trim() || undefined,
          entityId: entityIdQuery.trim() || undefined,
          startDate: startDateQuery ? new Date(startDateQuery).toISOString() : undefined,
          endDate: endDateQuery ? new Date(endDateQuery).toISOString() : undefined,
        };

        const res = await auditApi.searchAuditLogs(token, query, activeRoleKey || undefined);
        setLogs(res.logs);
        setPagination(res.pagination);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to query audit logs.');
      } finally {
        setIsLoading(false);
      }
    },
    [getToken, activeRoleKey, isAuthorized, actorIdQuery, actionQuery, entityTypeQuery, entityIdQuery, startDateQuery, endDateQuery]
  );

  useEffect(() => {
    queueMicrotask(() => {
      fetchLogs(1);
    });
  }, [fetchLogs]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs(1);
  };

  const handleResetFilters = () => {
    setActorIdQuery('');
    setActionQuery('');
    setEntityTypeQuery('');
    setEntityIdQuery('');
    setStartDateQuery('');
    setEndDateQuery('');
  };

  if (!isAuthorized) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center space-y-4 max-w-xl mx-auto my-12">
        <div className="h-12 w-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto text-xl font-bold">
          🔒
        </div>
        <h2 className="text-xl font-bold text-[#102A43]">Audit Trail Access Restricted</h2>
        <p className="text-xs text-[#64748B]">
          System audit logs are strictly reserved for Super Administrators, Platform Managers, and authorized Property Owners. Your current role does not have audit inspection privileges.
        </p>
        <div className="pt-2">
          <Link
            href="/workspace"
            className="text-xs font-semibold px-4 py-2 rounded-xl bg-[#2563EB] text-white hover:bg-[#102A43] transition-colors"
          >
            Return to Workspace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl border border-[#E2E8F0] shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#102A43]">System Audit Logs</h1>
            <Badge variant="neutral">
              Immutable Trail
            </Badge>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Authoritative, append-only security and operational audit records with PII redaction (SRS §13.3, Table 20).
          </p>
        </div>
      </div>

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
      <form onSubmit={handleFilterSubmit} className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#64748B] mb-1">Actor ID:</label>
            <input
              type="text"
              value={actorIdQuery}
              onChange={(e) => setActorIdQuery(e.target.value)}
              placeholder="Actor User ID"
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#64748B] mb-1">Action:</label>
            <input
              type="text"
              value={actionQuery}
              onChange={(e) => setActionQuery(e.target.value)}
              placeholder="e.g. property.submit"
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#64748B] mb-1">Entity Type:</label>
            <input
              type="text"
              value={entityTypeQuery}
              onChange={(e) => setEntityTypeQuery(e.target.value)}
              placeholder="e.g. Property, Booking"
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#64748B] mb-1">Entity ID:</label>
            <input
              type="text"
              value={entityIdQuery}
              onChange={(e) => setEntityIdQuery(e.target.value)}
              placeholder="Record ID or MongoDB ID"
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#64748B] mb-1">From Date:</label>
            <input
              type="date"
              value={startDateQuery}
              onChange={(e) => setStartDateQuery(e.target.value)}
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#64748B] mb-1">To Date:</label>
            <input
              type="date"
              value={endDateQuery}
              onChange={(e) => setEndDateQuery(e.target.value)}
              className="w-full p-2 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB]"
            />
          </div>
        </div>

        <div className="flex justify-between items-center pt-1 border-t border-[#E2E8F0] text-xs">
          <span className="text-[#64748B]">
            Total Events: {pagination.total} records logged
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-gray-50 font-semibold"
            >
              Reset
            </button>
            <Button type="submit" variant="primary" size="sm">
              Search Trail
            </Button>
          </div>
        </div>
      </form>

      {/* Logs Table */}
      {isLoading ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center text-[#64748B]">
          <div className="animate-spin h-8 w-8 border-4 border-[#2563EB] border-t-transparent rounded-full mx-auto mb-4" />
          Querying audit logs...
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-[#F4F7F5] flex items-center justify-center mx-auto text-[#2563EB] font-bold text-xl">
            📋
          </div>
          <h3 className="font-bold text-base text-[#102A43]">No audit events found</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            No events match your current filter parameters within your authorized scope.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFDFB] border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="p-3.5 font-bold">Timestamp</th>
                  <th className="p-3.5 font-bold">Actor & Role</th>
                  <th className="p-3.5 font-bold">Action</th>
                  <th className="p-3.5 font-bold">Entity</th>
                  <th className="p-3.5 font-bold">Scope</th>
                  <th className="p-3.5 font-bold">IP & Network</th>
                  <th className="p-3.5 font-bold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F9FCFA] transition-colors">
                    <td className="p-3.5 whitespace-nowrap text-[#102A43] font-medium">
                      {formatDate(log.occurredAt)}
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-[#102A43]">
                        {log.actor?.displayName || log.actorId}
                      </div>
                      <div className="text-[10px] text-[#64748B] font-mono">
                        {log.activeRole}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB]">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="font-bold text-[#102A43] block">{log.entityType}</span>
                      <span className="font-mono text-[10px] text-[#64748B]">{log.entityId}</span>
                    </td>
                    <td className="p-3.5 text-[#64748B]">
                      {log.scope || 'platform_all'}
                    </td>
                    <td className="p-3.5 text-[10px] text-[#64748B] font-mono">
                      {log.ip || 'internal'}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveLog(log)}
                      >
                        Inspect Diff
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-between items-center p-4 border-t border-[#E2E8F0] text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchLogs(pagination.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchLogs(pagination.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inspect Event Modal */}
      {activeLog && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-xl border border-[#E2E8F0] max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-start border-b border-[#E2E8F0] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#2563EB]">
                    Event #{activeLog.id}
                  </span>
                  <Badge variant="forest">
                    {activeLog.action}
                  </Badge>
                </div>
                <h2 className="text-base font-bold text-[#102A43] mt-1">
                  {activeLog.entityType} ({activeLog.entityId})
                </h2>
              </div>
              <button
                onClick={() => setActiveLog(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Event Metadata */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-[#FAFDFB] rounded-xl border border-[#E2E8F0] text-[#64748B]">
              <div>
                <span className="block font-semibold text-[#102A43]">Actor</span>
                {activeLog.actor?.displayName || activeLog.actorId}
              </div>
              <div>
                <span className="block font-semibold text-[#102A43]">Active Role</span>
                <span className="font-mono">{activeLog.activeRole}</span>
              </div>
              <div>
                <span className="block font-semibold text-[#102A43]">Occurred At</span>
                {formatDate(activeLog.occurredAt)}
              </div>
              <div>
                <span className="block font-semibold text-[#102A43]">Scope</span>
                <span className="font-mono">{activeLog.scope || 'platform_all'}</span>
              </div>
              <div>
                <span className="block font-semibold text-[#102A43]">IP Address</span>
                <span className="font-mono">{activeLog.ip || 'N/A'}</span>
              </div>
              <div>
                <span className="block font-semibold text-[#102A43]">Request ID</span>
                <span className="font-mono">{activeLog.requestId || 'N/A'}</span>
              </div>
            </div>

            {activeLog.reason && (
              <div className="p-3 bg-[#EFF6FF] rounded-xl text-[#2563EB]">
                <span className="font-bold block mb-1">Reason / Notes:</span>
                <p>{activeLog.reason}</p>
              </div>
            )}

            {/* State Diffs (Before vs After) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#102A43]">State Snapshots (PII Redacted)</h4>
                <span className="text-[10px] text-[#64748B]">Sensory keys masked as [REDACTED]</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="font-semibold text-[#64748B] block">Before State:</span>
                  <pre className="p-3 bg-[#102A43] text-[#A3E635] font-mono text-[11px] rounded-xl overflow-x-auto max-h-60">
                    {activeLog.before ? JSON.stringify(activeLog.before, null, 2) : '// No previous state recorded'}
                  </pre>
                </div>

                <div className="space-y-1">
                  <span className="font-semibold text-[#64748B] block">After State:</span>
                  <pre className="p-3 bg-[#102A43] text-[#A3E635] font-mono text-[11px] rounded-xl overflow-x-auto max-h-60">
                    {activeLog.after ? JSON.stringify(activeLog.after, null, 2) : '// No updated state recorded'}
                  </pre>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[#E2E8F0]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveLog(null)}
              >
                Close Inspector
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuditPage() {
  return (
    <>
      <AuditContent />
    </>
  );
}
