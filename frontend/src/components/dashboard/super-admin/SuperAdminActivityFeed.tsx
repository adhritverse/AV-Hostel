import React from 'react';
import Link from 'next/link';
import { SanitizedAuditLog } from '../../../types/audit';
import { DashboardSectionHeader } from './DashboardSectionHeader';
import { DashboardEmptyState } from './DashboardEmptyState';

interface SuperAdminActivityFeedProps {
  logs: SanitizedAuditLog[];
  loading: boolean;
}

export function SuperAdminActivityFeed({ logs, loading }: SuperAdminActivityFeedProps) {
  return (
    <div className="space-y-3">
      <DashboardSectionHeader
        title="Recent Platform Activity"
        badge="Audit Stream"
        description="Authoritative, immutable event log of platform governance, user registrations, and administrative changes."
        action={
          <Link
            href="/workspace/audit"
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            View All Audit Logs →
          </Link>
        }
      />

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_1px_3px_rgb(0,0,0,0.02)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            Loading platform activity audit stream...
          </div>
        ) : logs.length === 0 ? (
          <DashboardEmptyState
            title="No Recent Audit Logs"
            description="No recent administrative or platform events have been recorded in the current operational cycle."
          />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {logs.slice(0, 7).map((log) => {
              const occurredDate = new Date(log.occurredAt);
              return (
                <div
                  key={log.id}
                  className="p-3.5 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 border border-[#BFDBFE] mt-0.5">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-[#102A43]">{log.action}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {log.entityType}
                        </span>
                        <span className="text-[10px] text-[#64748B] font-mono">
                          ID: {log.entityId ? log.entityId.slice(0, 10) + '...' : 'System'}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 truncate">
                        Actor: <strong className="text-[#172B4D]">{log.actor?.displayName || log.actor?.email || log.actorId}</strong>{' '}
                        {log.activeRole && <span>({log.activeRole})</span>}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-mono text-[#64748B] block">
                      {occurredDate.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 block">
                      {occurredDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
