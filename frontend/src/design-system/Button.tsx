import React from 'react';
import Link from 'next/link';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'hero-cta' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  href?: string;
  icon?: React.ReactNode;
  arrowIcon?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  href,
  icon,
  arrowIcon = false,
  className = '',
  ...rest
}) => {
  // Ensure touch target >= 44x44px for accessibility (SRS §7.3)
  const sizeClasses = {
    sm: 'text-xs min-h-[40px] px-3.5 py-2 gap-1.5 rounded-lg',
    md: 'text-sm min-h-[44px] px-5 py-2.5 gap-2 rounded-lg font-medium',
    lg: 'text-base min-h-[48px] px-6 py-3 gap-2.5 rounded-lg font-medium',
  };

  let variantClasses = '';
  switch (variant) {
    case 'primary':
      // Primary Blue #2563EB with active/hover states
      variantClasses =
        'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:bg-[#1E40AF]';
      break;

    case 'secondary':
      // Secondary Action: White background with subtle border
      variantClasses =
        'bg-white hover:bg-[#F8FAFC] text-[#172B4D] border border-[#E2E8F0] shadow-xs focus-visible:ring-2 focus-visible:ring-[#2563EB] active:bg-[#EFF6FF]';
      break;

    case 'outline':
      // Border #E2E8F0 on white canvas
      variantClasses =
        'bg-white hover:bg-[#F8FAFC] text-[#172B4D] border border-[#E2E8F0] shadow-xs focus-visible:ring-2 focus-visible:ring-[#2563EB] active:bg-[#EFF6FF]';
      break;

    case 'ghost':
      // Restrained ghost button
      variantClasses =
        'bg-transparent hover:bg-[#EFF6FF] text-[#64748B] hover:text-[#102A43] focus-visible:ring-2 focus-visible:ring-[#2563EB]';
      break;

    case 'hero-cta':
      // Editorial Primary CTA
      variantClasses =
        'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm border border-transparent font-semibold active:bg-[#1E40AF]';
      break;

    case 'danger':
      variantClasses =
        'bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-xs focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 active:bg-[#991B1B]';
      break;
  }

  const baseClasses = `group inline-flex items-center justify-center transition-all duration-150 select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses[size]} ${variantClasses} ${className}`;

  const content = (
    <>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
      {arrowIcon && (
        <svg
          className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="12 5 19 12 12 19" />
        </svg>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={baseClasses}>
        {content}
      </Link>
    );
  }

  return (
    <button className={baseClasses} {...rest}>
      {content}
    </button>
  );
};
