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
      // Brand Blue #1769AA with active/hover states
      variantClasses =
        'bg-[#1769AA] hover:bg-[#13568C] text-white shadow-xs focus-visible:ring-2 focus-visible:ring-[#1769AA] focus-visible:ring-offset-2 active:bg-[#0E426D]';
      break;

    case 'secondary':
      // Secondary Action: Light Blue #EAF3FB or Blue Tint #F5F9FD
      variantClasses =
        'bg-[#EAF3FB] hover:bg-[#D8E3EF] text-[#0B1F3A] border border-[#D8E3EF] shadow-xs focus-visible:ring-2 focus-visible:ring-[#1769AA] active:bg-[#CBDDF2]';
      break;

    case 'outline':
      // Border #D8E3EF on white canvas
      variantClasses =
        'bg-white hover:bg-[#F5F9FD] text-[#0B1F3A] border border-[#D8E3EF] shadow-xs focus-visible:ring-2 focus-visible:ring-[#1769AA] active:bg-[#EAF3FB]';
      break;

    case 'ghost':
      // Restrained ghost button
      variantClasses =
        'bg-transparent hover:bg-[#EAF3FB] text-[#20344D] hover:text-[#0B1F3A] focus-visible:ring-2 focus-visible:ring-[#1769AA]';
      break;

    case 'hero-cta':
      // Editorial Primary CTA
      variantClasses =
        'bg-[#1769AA] hover:bg-[#13568C] text-white shadow-sm border border-transparent font-semibold active:bg-[#0E426D]';
      break;

    case 'danger':
      variantClasses =
        'bg-red-600 hover:bg-red-700 text-white shadow-xs focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 active:bg-red-800';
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
