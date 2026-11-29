'use client';

import React from 'react';

interface PropertyManagerStatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export const PropertyManagerStatusBadge: React.FC<PropertyManagerStatusBadgeProps> = ({
  status,
  label,
  size = 'sm',
  className = '',
}) => {
  const norm = (status || '').toLowerCase().replace(/[\s-]/g, '_');
  const displayLabel = label || status.replace(/_/g, ' ');

  let style = 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]';
  let dotColor = 'bg-[#94A3B8]';

  if (
    [
      'active',
      'occupied',
      'checked_in',
      'present',
      'resolved',
      'completed',
      'paid',
      'verified',
      'published',
      'approved',
    ].includes(norm)
  ) {
    style = 'bg-[#F0FDF4] text-[#16A34A] border-[#DCFCE7]';
    dotColor = 'bg-[#16A34A]';
  } else if (
    [
      'pending',
      'open',
      'in_progress',
      'under_review',
      'expected',
      'draft',
      'submitted',
      'partially_paid',
    ].includes(norm)
  ) {
    style = 'bg-[#FFFBEB] text-[#D97706] border-[#FEF3C7]';
    dotColor = 'bg-[#D97706]';
  } else if (
    [
      'available',
      'vacant',
      'on_leave',
      'leave',
      'info',
      'regular_wash',
      'scheduled',
    ].includes(norm)
  ) {
    style = 'bg-[#EFF6FF] text-[#2563EB] border-[#DBEAFE]';
    dotColor = 'bg-[#2563EB]';
  } else if (
    [
      'inactive',
      'absent',
      'overdue',
      'rejected',
      'cancelled',
      'terminated',
      'ended',
      'checked_out',
      'failed',
      'urgent',
    ].includes(norm)
  ) {
    style = 'bg-[#FEF2F2] text-[#DC2626] border-[#FEE2E2]';
    dotColor = 'bg-[#DC2626]';
  }

  const sizeClasses =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px]'
      : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold border capitalize transition-colors ${style} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor} shrink-0`} />
      <span className="truncate">{displayLabel}</span>
    </span>
  );
};
