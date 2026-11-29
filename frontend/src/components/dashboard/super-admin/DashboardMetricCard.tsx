import React from 'react';
import Link from 'next/link';

interface Submetric {
  label: string;
  value: string | number;
  color?: string;
}

interface DashboardMetricCardProps {
  title: string;
  value: string | number | null | undefined;
  status?: 'available' | 'unavailable' | 'loading';
  icon: React.ReactNode;
  iconBg?: string;
  iconColor?: string;
  submetrics?: Submetric[];
  href: string;
  valueHighlightColor?: string;
  className?: string;
}

export function DashboardMetricCard({
  title,
  value,
  status = 'available',
  icon,
  iconBg = 'bg-[#EFF6FF]',
  iconColor = 'text-[#2563EB]',
  submetrics,
  href,
  valueHighlightColor,
  className = '',
}: DashboardMetricCardProps) {
  const isUnavailable = status === 'unavailable' || value === null || value === undefined;

  return (
    <Link
      href={href}
      className={`group bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-[0_1px_3px_rgb(0,0,0,0.02)] hover:border-[#2563EB]/40 hover:shadow-[0_4px_12px_rgb(0,0,0,0.03)] transition-all flex flex-col justify-between ${className}`}
    >
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            {title}
          </span>
          <div className={`w-7 h-7 rounded-lg ${iconBg} ${iconColor} flex items-center justify-center shrink-0`}>
            {icon}
          </div>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          {isUnavailable ? (
            <span className="text-sm font-semibold text-slate-400 italic">
              Data Unavailable
            </span>
          ) : (
            <span
              className={`text-2xl font-extrabold tracking-tight transition-colors ${
                valueHighlightColor || 'text-[#102A43] group-hover:text-[#2563EB]'
              }`}
            >
              {typeof value === 'number' ? value.toLocaleString() : value}
            </span>
          )}
        </div>
      </div>

      {submetrics && submetrics.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B] flex-wrap gap-1">
          {submetrics.map((sub, idx) => (
            <React.Fragment key={sub.label}>
              {idx > 0 && <span>•</span>}
              <span className={sub.color || 'font-medium'}>
                {sub.value} {sub.label}
              </span>
            </React.Fragment>
          ))}
        </div>
      )}
    </Link>
  );
}
