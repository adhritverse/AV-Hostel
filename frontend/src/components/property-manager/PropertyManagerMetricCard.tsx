'use client';

import React from 'react';

export interface PropertyManagerMetricCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  badge?: {
    text: string;
    variant?: 'emerald' | 'amber' | 'rose' | 'blue' | 'slate';
  };
  footerLabel?: string;
  footerValue?: string | number;
  footerHighlight?: string;
  icon?: React.ReactNode;
  isLoading?: boolean;
  className?: string;
}

export const PropertyManagerMetricCard: React.FC<PropertyManagerMetricCardProps> = ({
  label,
  value,
  subValue,
  badge,
  footerLabel,
  footerValue,
  footerHighlight,
  icon,
  isLoading = false,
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

  if (isLoading) {
    return (
      <div
        className={`bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 animate-pulse space-y-3 ${className}`}
      >
        <div className="flex items-center justify-between">
          <div className="h-3 w-20 bg-slate-100 rounded" />
          <div className="h-4 w-12 bg-slate-100 rounded" />
        </div>
        <div className="h-8 w-24 bg-slate-100 rounded" />
        <div className="h-3 w-32 bg-slate-100 rounded pt-2" />
      </div>
    );
  }

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 flex flex-col justify-between transition-all hover:border-slate-300 ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] truncate">
            {label}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {badge && (
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getBadgeClass(
                  badge.variant
                )}`}
              >
                {badge.text}
              </span>
            )}
            {icon && <div className="text-slate-400">{icon}</div>}
          </div>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#102A43]">
            {value}
          </span>
          {subValue && (
            <span className="text-xs font-medium text-[#64748B] truncate">
              {subValue}
            </span>
          )}
        </div>
      </div>

      {(footerLabel || footerValue !== undefined) && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
          <span>{footerLabel}</span>
          <span className={`font-semibold ${footerHighlight || 'text-[#102A43]'}`}>
            {footerValue}
          </span>
        </div>
      )}
    </div>
  );
};
