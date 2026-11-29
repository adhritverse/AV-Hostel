import React from 'react';
import Link from 'next/link';

interface SuperAdminCommandHeaderProps {
  lastUpdated: Date;
  refreshing: boolean;
  onRefresh: () => void;
}

export function SuperAdminCommandHeader({
  lastUpdated,
  refreshing,
  onRefresh,
}: SuperAdminCommandHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8F0] pb-4">
      <div>
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
            Super Admin Global Command Center
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0]">
            Platform-Wide Scope
          </span>
          <span className="text-xs text-[#64748B]">
            Updated: {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        </div>
        <p className="text-xs text-[#64748B] mt-0.5">
          Platform-wide operational telemetry, administrative triage queues, and performance metrics.
        </p>
      </div>

      <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-[#E2E8F0] text-[#102A43] hover:bg-[#F8FAFC] hover:border-slate-300 transition-colors shadow-2xs disabled:opacity-60"
          title="Refresh authoritative database metrics"
        >
          <svg
            className={`w-3.5 h-3.5 text-[#2563EB] ${refreshing ? 'animate-spin' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
        <Link
          href="/workspace/platform-managers"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
        >
          <span>Platform Managers</span>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
