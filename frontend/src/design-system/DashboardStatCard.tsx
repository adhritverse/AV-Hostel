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
        return 'bg-[#F0FDF4] text-[#16A34A] border-[#DCFCE7]';
      case 'amber':
        return 'bg-[#FFFBEB] text-[#D97706] border-[#FEF3C7]';
      case 'rose':
        return 'bg-[#FEF2F2] text-[#DC2626] border-[#FEE2E2]';
      case 'blue':
        return 'bg-[#EFF6FF] text-[#2563EB] border-[#DBEAFE]';
      case 'slate':
      default:
        return 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]';
    }
  };

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.03)] p-5 flex flex-col justify-between transition-all hover:border-slate-300 ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] truncate">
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

        <div className="mt-2.5 flex items-baseline justify-between gap-2">
          <div className="text-2xl sm:text-3xl font-bold tracking-tight text-[#102A43]">
            {value}
          </div>
          {subValue && (
            <div className="text-xs font-medium text-[#64748B] truncate">{subValue}</div>
          )}
        </div>
      </div>

      {(footerLabel || footerValue !== undefined) && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-[#64748B]">{footerLabel}</span>
          <span className={`font-semibold ${footerHighlight || 'text-[#172B4D]'}`}>
            {footerValue}
          </span>
        </div>
      )}
    </div>
  );
};
