import React from 'react';

interface DashboardEmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function DashboardEmptyState({
  title,
  description,
  icon,
  action,
}: DashboardEmptyStateProps) {
  return (
    <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center shadow-[0_1px_3px_rgb(0,0,0,0.02)]">
      {icon ? (
        <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 text-[#64748B] flex items-center justify-center mx-auto mb-3">
          {icon}
        </div>
      ) : (
        <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 text-[#64748B] flex items-center justify-center mx-auto mb-3">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
          </svg>
        </div>
      )}
      <h3 className="text-xs font-bold text-[#102A43] uppercase tracking-wider">{title}</h3>
      <p className="text-xs text-[#64748B] mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
