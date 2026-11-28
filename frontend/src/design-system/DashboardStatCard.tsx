'use client';

import React from 'react';

interface DashboardStatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  badge?: {
    text: string;
    variant?: 'emerald' | 'amber' | 'rose' | 'blue' | 'slate';
  };
  icon?: React.ReactNode;
  footerLabel?: string;
  footerValue?: string | number;
  footerHighlight?: string;
  className?: string;
}

export const DashboardStatCard: React.FC<DashboardStatCardProps> = ({
  label,
  value,
  subValue,
  badge,
  icon,
  footerLabel,
  footerValue,
  footerHighlight,
  className = '',
}) => {
  const getBadgeClass = (variant = 'slate') => {
    switch (variant) {
      case 'emerald':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'amber':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'rose':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'blue':
        return 'bg-blue-50 text-[#1769AA] border-blue-200';
      case 'slate':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.03)] p-5 flex flex-col justify-between transition-all hover:border-slate-300 ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
            {label}
          </span>
          {badge ? (
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getBadgeClass(
                badge.variant
              )}`}
            >
              {badge.text}
            </span>
          ) : icon ? (
            <div className="text-slate-400">{icon}</div>
          ) : null}
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {value}
          </div>
          {subValue && (
            <div className="text-xs font-medium text-slate-500 truncate">{subValue}</div>
          )}
        </div>
      </div>

      {(footerLabel || footerValue !== undefined) && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">{footerLabel}</span>
          <span className={`font-semibold ${footerHighlight || 'text-slate-800'}`}>
            {footerValue}
          </span>
        </div>
      )}
    </div>
  );
};
