import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'brand' | 'navy' | 'neutral' | 'outline' | 'lime' | 'forest' | 'success' | 'warning' | 'danger';
  size?: 'sm' | 'md';
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'brand',
  size = 'md',
  dot = false,
}) => {
  const sizeClasses = {
    sm: 'text-[11px] px-2.5 py-0.5',
    md: 'text-xs px-3 py-1',
  };

  // Brand tokens
  const variantClasses = {
    brand: 'bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0] font-semibold',
    navy: 'bg-[#102A43] text-white font-medium',
    neutral: 'bg-[#F8FAFC] text-[#172B4D] border border-[#E2E8F0] font-medium',
    outline: 'border border-[#E2E8F0] text-[#172B4D] bg-white font-medium',
    // Status semantics:
    lime: 'bg-[#EFF6FF] text-[#2563EB] border border-[#E2E8F0] font-semibold',
    forest: 'bg-[#102A43] text-white font-medium',
    success: 'bg-[#F0FDF4] text-[#16A34A] border border-[#DCFCE7] font-medium',
    warning: 'bg-[#FFFBEB] text-[#D97706] border border-[#FEF3C7] font-medium',
    danger: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FEE2E2] font-medium',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full uppercase tracking-wider ${sizeClasses[size]} ${variantClasses[variant]}`}
    >
      {dot && (
        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0" />
      )}
      {children}
    </span>
  );
};
